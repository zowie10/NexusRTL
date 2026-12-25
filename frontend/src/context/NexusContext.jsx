import { createContext, useContext, useReducer, useCallback, useRef, useState, useEffect } from 'react';
import { readSessions, writeSessions, newSession, resolveActiveSession, sessionWithUsageName } from '../data/designSessions.js';
import { loadProjectHistory } from '../data/projectHistory.js';
import { ActionTypes, nexusReducer, resolveDesignModelConfig } from './nexusReducer.js';
import { generationId, saveBundle } from '../data/sessionStorage';
import { createSessionRuntimeStore } from './sessionRuntime.js';
import { consumeRTLStream } from './rtlStream.js';
import { loadProviders, persistProviders, upsertProvider, selectProvider, deleteProvider } from '../data/providers.js';
import { getWorkspacePrefs } from '../lib/workspacePrefs.js';
import {
  fetchServerCapabilities,
  buildServerDefaultProvider,
  fetchCloudSessions,
  syncCloudSessions,
  deleteCloudSessions,
  mergeLocalAndCloudSessions,
  SERVER_DEFAULT_PROVIDER_ID,
} from '../data/cloudSessions.js';
import { notifyTaskFinished } from '../data/notifications.js';
import {
  frontendToBackendIR,
  backendToFrontendIR,
  backendDefectsToFrontend,
} from '../data/irConverter';

// ============ 初始状态 ============

function resolveDefaultApiUrl() {
  const saved = localStorage.getItem('api_url');
  const isLocalHost = typeof window !== 'undefined' && ['localhost', '127.0.0.1', '::1'].includes(window.location.hostname);
  if (saved) {
    if (!isLocalHost && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?(\/|$)/i.test(saved)) {
      return '/api';
    }
    return saved;
  }
  if (typeof window !== 'undefined') {
    if (isLocalHost && ['5173', '5174', '5175', '3000'].includes(window.location.port)) {
      return 'http://localhost:8080/api';
    }
    return '/api';
  }
  return 'http://localhost:8080/api';
}

const initialState = {
  // 鉴权
  isAuthenticated: false,
  apiUrl: resolveDefaultApiUrl(),

  // BYOK 模式 — LLM API 配置
  providers: [], activeProviderId: null,
  llmApiUrl: '', llmApiKey: '', llmModelName: '', llmApiProtocol: 'chat_completions',

  // 流水线阶段 (1-4)
  currentStage: 1,

  // 自然语言输入
  nlInput: '',

  // 会话消息历史
  messages: [
    {
      id: 'msg-0',
      role: 'system',
      content: '欢迎使用 NexusRTL — 结构化硬件自动化设计平台。请输入您的硬件设计需求，AI 将引导您完成从自然语言到 RTL 代码的全流程。',
      timestamp: Date.now(),
    },
  ],

  // 四维度 IR 数据（初始为空，由 API 返回填充）
  interfaceDefs: [],
  backendIR: null,
  lastIRFix: null,
  irFixHistory: [],
  irRedoStack: [],
  irRevision: 0,
  checkedRevision: null,
  checkStatus: 'unchecked',
  timingFSM: [],
  controlDataFlow: [],
  constraints: [],
  notes: '',
  exceptionLogic: '',

  // 缺陷报告（初始为空）
  defects: [],

  // RTL 生成代码
  rtlCode: '',
  hasGeneratedRTL: false,
  // 仿真
  tbCode: '',
  simOutput: '',
  simRunning: false,
  waveformUrl: '',
  waveformData: null,

  // 按钮锁定（由 fatal 缺陷控制）
  generateLocked: true,

  // 用户对话输入
  chatInput: '',

  // 加载状态
  isProcessing: false,

  // 撤销快照
  irSnapshotBeforeFix: null,
  showUndoBar: false,
  // 跳转到 IR 编辑器
  focusDefectId: null,
  // 右侧标签页
  activeTab: 'ir',
  // 修改高亮
  highlightedCells: {},
  // 设置弹窗
  showSettings: false,
  // 演示模式
  isDemoMode: false,
  // 降级弹窗（Phase 2 超时）
  degradeDialog: null,  // { interfaceDefs, constraints, text } 或 null
  // 方式 B 保留的端口（换模型后继续生成用）
  pendingPhase2: null,  // { interfaceDefs, constraints, text } 或 null
};

// ============ Action 类型 ============


// ============ Context ============

const NexusContext = createContext(null);

export function NexusProvider({ children }) {
  const [state, rawDispatch] = useReducer(nexusReducer, initialState, base => ({ ...base, ...loadProviders() }));
  const [sessionId, setSessionId] = useState(null);
  const [sessions, setSessions] = useState([]);
  const [sessionReady, setSessionReady] = useState(false);
  const [sessionError, setSessionError] = useState('');
  const [serverCapabilities, setServerCapabilities] = useState(null);
  const cloudSyncEnabledRef = useRef(false);
  const cloudSyncTimerRef = useRef(null);
  const persistWithCloudSync = useCallback(async (rows, activeId) => {
    await writeSessions(rows, activeId);
    if (cloudSyncEnabledRef.current) {
      if (cloudSyncTimerRef.current) clearTimeout(cloudSyncTimerRef.current);
      cloudSyncTimerRef.current = setTimeout(() => {
        syncCloudSessions(initialState.apiUrl, rows, activeId);
      }, 350);
    }
  }, []);
  const [store] = useState(() => createSessionRuntimeStore({
    baseState: initialState, globalConfig: { ...loadProviders(), apiUrl: initialState.apiUrl },
    persist: persistWithCloudSync, saveBundle,
    onChange: ({ rows, activeId, state: visible }) => {
      setSessions(rows); setSessionId(activeId);
      if (visible) rawDispatch({ type: 'RESTORE_SESSION', payload: visible });
    },
    onError: setSessionError,
    onTaskComplete: ({ status, summary }) => {
      notifyTaskFinished({
        title: status === 'error' ? 'NexusRTL 任务异常' : 'NexusRTL 任务已完成',
        body: summary,
        status,
      });
    },
  }));
  const runtime = sessionId ? store.get({ sessionId }) : null;
  const fallbackRef = useRef(state);
  const stateRef = runtime?.stateRef || fallbackRef;
  const saveDestination = runtime?.saveDestination || { current: null };
  const isSessionCurrent = runtime?.isCurrent || (() => false);
  const isSessionVisible = useCallback(() => Boolean(runtime) && store.activeId === runtime.sessionId, [runtime, store]);
  const dispatch = runtime?.dispatch || (() => {});
  const sessionFetch = runtime?.fetch || (() => Promise.reject(new Error('会话尚未就绪')));
  const initialization = useRef(null);
  useEffect(() => {
    let mounted = true;
    if (!initialization.current) initialization.current = (async () => {
      const [stored, caps] = await Promise.all([
        readSessions(),
        fetchServerCapabilities(initialState.apiUrl),
      ]);
      let rows = stored.rows;
      let preferredActiveId = stored.activeSessionId || null;
      if (caps?.redisEnabled) {
        cloudSyncEnabledRef.current = true;
        const cloud = await fetchCloudSessions(initialState.apiUrl);
        if (cloud.enabled && cloud.sessions.length) {
          rows = mergeLocalAndCloudSessions(rows, cloud.sessions);
          if (!preferredActiveId || !rows.some(r => r.sessionId === preferredActiveId)) {
            preferredActiveId = cloud.activeSessionId || rows[0]?.sessionId || null;
          }
        }
      }
      if (!rows.length) rows = loadProjectHistory().projects.map(project => newSession({ ...project, directoryHandle: undefined }));
      const resolved = resolveActiveSession(rows, preferredActiveId);
      rows = resolved.rows.map(sessionWithUsageName);
      const selected = resolved.selected;
      await writeSessions(rows, selected.sessionId);
      return { rows, selected, caps };
    })();
    (async () => {
      try {
        const { rows, selected, caps } = await initialization.current;

        if (!mounted) return;
        if (caps) {
          setServerCapabilities(caps);
          if (caps.serverLlm?.configured) {
            const existingProviders = store.globalConfig.providers || [];
            if (!existingProviders.length) {
              const serverProvider = buildServerDefaultProvider(caps.serverLlm);
              if (serverProvider) {
                const payload = {
                  providers: [serverProvider],
                  activeProviderId: serverProvider.id,
                  llmApiUrl: serverProvider.apiUrl,
                  llmApiKey: serverProvider.apiKey,
                  llmModelName: serverProvider.selectedModel,
                  llmApiProtocol: serverProvider.apiProtocol,
                  isAuthenticated: true,
                };
                store.setGlobalConfig(payload);
                rawDispatch({ type: 'SET_PROVIDERS', payload });
              }
            } else {
              const renamed = existingProviders.map(p =>
                p.id === 'server-default' && ['DeepSeek default', 'DeepSeek 云端默认', '云端默认模型'].includes(p.name)
                  ? { ...p, name: caps.serverLlm.providerName || '试用' }
                  : p,
              );
              if (renamed.some((p, idx) => p !== existingProviders[idx])) {
                const payload = { ...store.globalConfig, providers: renamed };
                store.setGlobalConfig(payload);
                rawDispatch({ type: 'SET_PROVIDERS', payload });
              }
            }
          }
        }
        store.initialize(rows, selected);
      } catch { if (mounted) setSessionError('无法读取本地会话，当前内容尚未持久保存。请检查浏览器存储权限后重试。'); }
      finally { if (mounted) setSessionReady(true); }
    })();
    return () => { mounted = false; };
  }, []);
  const switchSession = useCallback(async (target, options) => {
    store.activate(target, options);
    try { await store.flush(); return true; } catch { return false; }
  }, [store]);
  const updateSessions = useCallback(async rows => {
    store.updateRows(rows);
    try { await store.flush(); return true; } catch { return false; }
  }, [store]);
  const purgeSessions = useCallback(async sessionIds => {
    try {
      await store.purgeRows(sessionIds);
      await store.flush();
      if (cloudSyncEnabledRef.current) {
        deleteCloudSessions(stateRef.current.apiUrl || initialState.apiUrl, sessionIds);
      }
      return true;
    } catch { return false; }
  }, [store, stateRef]);
  const beginRequest = useCallback(() => runtime?.begin() || false, [runtime]);
  const endRequest = useCallback(token => runtime?.end(token), [runtime]);
  const isIRAlreadyGenerated = useCallback(s => Boolean((s?.interfaceDefs || []).length > 0 || s?.backendIR || (s?.currentStage || 1) >= 2 || s?.rtlCode), []);

  // ── 辅助：全局计数器保证消息 ID 永不重复 ──
  const msgCounter = useRef(0);
  const addMessage = useCallback((role, content, metadata = {}) => {
    const id = `msg-${Date.now()}-${++msgCounter.current}`;
    dispatch({ type: ActionTypes.ADD_MESSAGE, payload: { id, role, content, timestamp: Date.now(), ...metadata } });
    return id;
  }, [dispatch]);
  const updateMessage = useCallback((id, revision, payload) => dispatch({ type: 'UPDATE_MESSAGE', id, revision, payload }), [dispatch]);
  const beginDesignRequest = useCallback((lockModel = false) => {
    if (!beginRequest()) return false;
    const token = runtime?.requestSeq;
    if (!stateRef.current.isDemoMode) {
      try {
        const config = resolveDesignModelConfig(stateRef.current);
        if (lockModel) dispatch({ type: 'LOCK_DESIGN_MODEL', payload: { providerId: config.providerId, model: config.llmModelName } });
      } catch (error) {
        addMessage('system', error.message, { status: 'error' });
        endRequest(token);
        return false;
      }
    }
    return token ?? true;
  }, [runtime, beginRequest, dispatch, addMessage, endRequest]);
  let designModelConfig = null;
  let designModelError = '';
  try { designModelConfig = resolveDesignModelConfig(state); } catch (error) { designModelError = error.message; }

  // ── 辅助：获取认证头（附带会话 ID 供云端试用额度按单次完整流程计费） ──
  const getAuthHeaders = useCallback(() => {
    const headers = { 'Content-Type': 'application/json' };
    if (sessionId) headers['X-Nexus-Session-Id'] = sessionId;
    return headers;
  }, [sessionId]);

  // ===== 鉴权 Actions =====
  const applyProviders = useCallback(config => {
    const cleanedProviders = (config.providers || []).filter(p => p.id !== SERVER_DEFAULT_PROVIDER_ID);
    const cleanedConfig = cleanedProviders.length > 0
      ? { ...config, providers: cleanedProviders }
      : config;
    const payload = persistProviders(cleanedConfig);
    store.setGlobalConfig(payload);
    if (!store.activeId) rawDispatch({ type: 'SET_PROVIDERS', payload });
    return payload;
  }, [store]);
  const saveProvider = useCallback(profile => applyProviders(upsertProvider(store.globalConfig, profile)), [applyProviders, store]);
  const selectProviderModel = useCallback((providerId, model) => applyProviders(selectProvider(store.globalConfig, providerId, model)), [applyProviders, store]);
  const removeProvider = useCallback(providerId => applyProviders(deleteProvider(store.globalConfig, providerId)), [applyProviders, store]);
  const authenticate = useCallback((llmApiUrl, apiKey, modelName, apiUrl, apiProtocol = 'chat_completions') => {
    if (apiUrl) { localStorage.setItem('api_url', apiUrl); store.setGlobalConfig({ apiUrl }); }
    const existing = store.globalConfig.providers.find(provider => provider.apiUrl === llmApiUrl && provider.apiProtocol === apiProtocol);
    saveProvider({ ...existing, name: existing?.name || '自定义', apiUrl: llmApiUrl, apiKey, apiProtocol, models: [...new Set([...(existing?.models || []), modelName])], selectedModel: modelName });
  }, [dispatch, saveProvider]);

  // ===== 流水线 Actions =====
  const clearLLMConfig = useCallback(() => applyProviders({ providers: [], activeProviderId: null }), [applyProviders]);

  const setStage = useCallback((stage) => {
    dispatch({ type: ActionTypes.SET_STAGE, payload: stage });
  }, [dispatch]);

  // ===== 对话 Actions =====
  const setChatInput = useCallback((val) => {
    dispatch({ type: ActionTypes.SET_CHAT_INPUT, payload: val });
  }, [dispatch]);

  // ===== 1. 提交自然语言 → IR (调用后端 API) =====
  const submitNL = useCallback(async (text) => {
    const cleanText = String(text || '').trim();
    if (!cleanText || isIRAlreadyGenerated(stateRef.current)) return;

    // 本地快速识别明显乱码/无意义输入（不消耗模型额度，直接气泡提示重新输入）
    const hasExplicitHardwareTerm = /(?:verilog|systemverilog|rtl|fpga|asic|fsm|uart|spi|i2c|fifo|ram|rom|alu|pwm|crc|axi|apb|ahb|mux|clk|rst|clock|reset|adder|counter|multiplier|divider|shifter|register|pipeline|arbiter|decoder|encoder|comparator|state\s*machine|状态机|计数器|加法器|减法器|乘法器|除法器|寄存器|移位|分频|串口|定时器|仲裁|译码|编码|比较器|流水线|控制器|接口|位宽|信号|时钟|复位|组合逻辑|时序逻辑|硬件|模块|电路|端口|总线|\d+\s*(?:bit|位|mhz|khz|ghz))/i.test(cleanText);
    const strippedNoise = cleanText.replace(/[\s\p{P}\p{S}]/gu, '');
    const uniqueChars = new Set(Array.from(strippedNoise.toLowerCase())).size;
    const isObviousGibberish = !hasExplicitHardwareTerm && (
      strippedNoise.length < 4
      || /^\d+$/.test(strippedNoise)
      || /^[a-zA-Z]+$/.test(strippedNoise) && uniqueChars <= 3
      || (strippedNoise.length >= 4 && uniqueChars <= 2)
      || /(.)\1{3,}/u.test(strippedNoise)
      || /^(?:你好|您好|在吗|测试|test|hello|hi|哈哈+|呵呵+|哦+|嗯+|啊+|额+|123+|000+)$/i.test(strippedNoise)
    );

    if (isObviousGibberish) {
      addMessage('user', cleanText);
      dispatch({ type: ActionTypes.SET_CHAT_INPUT, payload: '' });
      addMessage('assistant', '这不是有效的硬件设计需求，请正确输入具体的数字电路、接口或模块规格（例如：“设计一个带异步复位的 8 位计数器，支持使能和清零”或“实现一个 8 位有符号加法器”）。');
      return;
    }

    const token = beginDesignRequest(true);
    if (!token) return;
    const liveState = stateRef.current;
    const revision = liveState.irRevision;
    const isRequestCurrent = () => isSessionCurrent() && (!runtime?.isTokenCurrent || runtime.isTokenCurrent(token));

    // 添加用户消息并更新当前 NL 输入，确保侧边栏按最新 NL 命名
    dispatch({ type: ActionTypes.SET_NL_INPUT, payload: cleanText });
    addMessage('user', cleanText);
    dispatch({ type: ActionTypes.SET_CHAT_INPUT, payload: '' });
    dispatch({ type: ActionTypes.SET_PROCESSING, payload: true });

    // 演示模式：直接用预设数据
    if (liveState.isDemoMode) {
      await new Promise(r => setTimeout(r, 2000));
      const fallbackIR = {
        interfaceDefs: [
          { id:'if-1',signalName:'clk',bitWidth:'1',direction:'input',cdc:'—' },
          { id:'if-2',signalName:'rst_n',bitWidth:'1',direction:'input',cdc:'—' },
          { id:'if-3',signalName:'enable',bitWidth:'1',direction:'input',cdc:'—' },
          { id:'if-4',signalName:'pause',bitWidth:'1',direction:'input',cdc:'—' },
          { id:'if-5',signalName:'count',bitWidth:'8',direction:'output',cdc:'—' },
        ], timingFSM: [], controlDataFlow: [],
        constraints: [{ id:'con-1',overflowHandling:'wrap',resetValue:'count=0',edgeCase:'最大值255后回绕' }],
        notes: '⚠️ 用户未指定最大值，假设满量程255回绕', exceptionLogic: '',
      };
      if (!isRequestCurrent() || stateRef.current.irRevision !== revision) { endRequest(token); return; }
      dispatch({ type: ActionTypes.SET_IR_DATA, payload: fallbackIR });
      dispatch({ type: ActionTypes.SET_STAGE, payload: 2 });
      addMessage('assistant', '✅ [演示] IR 模型已生成。请点击"执行静态检查"继续。');
      endRequest(token);
      return;
    }

    // 对不含明确硬件关键词的模糊输入，先做轻量意图校验，非硬件需求则直接气泡提示重输
    if (!hasExplicitHardwareTerm) {
      try {
        const intentRes = await sessionFetch(`${liveState.apiUrl}/check-intent`, {
          method: 'POST',
          headers: getAuthHeaders(),
          body: JSON.stringify({
            api_url: liveState.llmApiUrl,
            api_key: liveState.llmApiKey,
            model_name: liveState.llmModelName,
            api_protocol: liveState.llmApiProtocol,
            message: cleanText,
          }),
        });
        const intentData = await intentRes.json().catch(() => ({}));
        if (!isRequestCurrent() || stateRef.current.irRevision !== revision) { endRequest(token); return; }
        if (intentData && intentData.is_hardware === false) {
          addMessage('assistant', '这不是有效的硬件设计需求，请正确输入具体的数字电路、接口或模块规格（例如：“设计一个 8 位加法器”或“实现带异步复位的 UART 发送模块”）。');
          dispatch({ type: ActionTypes.SET_PROCESSING, payload: false });
          endRequest(token);
          return;
        }
      } catch {
        // 意图校验网络异常时不阻断正常流程，继续尝试提取
      }
    }

    addMessage('system', '已识别硬件需求，准备提取 IR…', { kind: 'progress', operation: 'ir', requestText: cleanText, revision, status: 'complete' });
    if (!isRequestCurrent() || stateRef.current.irRevision !== revision) { endRequest(token); return; }
    const eventId = addMessage('system', '正在提取硬件 IR…', { kind: 'progress', operation: 'ir', requestText: cleanText, revision, status: 'pending' });

    try {
      const body = JSON.stringify({
        api_url: liveState.llmApiUrl,
        api_key: liveState.llmApiKey,
        model_name: liveState.llmModelName, api_protocol: liveState.llmApiProtocol,
        message: cleanText,
      });

      const res = await sessionFetch(`${liveState.apiUrl}/nl-to-ir`, {
        method: 'POST',
        headers: getAuthHeaders(),
        body,
      });

      const data = await res.json();
      if (!isRequestCurrent() || stateRef.current.irRevision !== revision) return;
      const generated = data.ir && ['success', 'partial'].includes(data.status);
      const interfaces = data.ir?.interface_def?.length || 0;
      const states = data.ir?.timing_fsm?.fsm_states?.length || 0;
      updateMessage(eventId, revision, { status: generated ? 'complete' : 'error', content: generated
        ? `${data.status === 'partial' ? 'IR 部分生成' : 'IR 已生成'} · ${interfaces} 个接口 · ${data.status === 'partial' ? '时序待补全' : states ? `${states} 个状态` : '无需状态机'} · ${data.ir.module_name || '未命名模块'}`
        : data.code === 'upstream_busy' ? '模型服务繁忙，暂未生成 IR，可稍后重试或切换服务商。' : `IR 提取失败: ${data.error_detail || data.message?.content || '请重试。'}` });

      if (data.status === 'success' && data.ir) {
        // 转换后端 IR → 前端格式
        const frontendIR = backendToFrontendIR(data.ir);
        dispatch({ type: ActionTypes.SET_IR_DATA, payload: frontendIR });
        dispatch({ type: ActionTypes.SET_STAGE, payload: 2 });

      } else if (data.status === 'partial' && data.ir) {
        // Phase 2 超时 → 已保留 Phase 1 端口，弹窗让用户选降级方式
        const frontendIR = backendToFrontendIR(data.ir);
        dispatch({ type: ActionTypes.SET_IR_DATA, payload: frontendIR });
        dispatch({ type: ActionTypes.SET_STAGE, payload: 2 });
        // 打开项目内自定义弹窗（方式A 拆分 / 方式B 换模型）
        dispatch({
          type: ActionTypes.SET_DEGRADE_DIALOG,
          payload: {
            interfaceDefs: frontendIR.interfaceDefs || [],
            constraints: frontendIR.constraints || [],
            text: cleanText,
          },
        });
        addMessage('system',
          `⚠️ 已提取出 ${frontendIR.interfaceDefs?.length || 0} 个接口信号，但时序/数据流推导超时。` +
          `请在弹出的对话框中选择降级方式继续。`
        );
      } else {
        updateMessage(eventId, revision, { status: 'error', content: data.code === 'upstream_busy' ? '模型服务繁忙，暂未生成 IR，可稍后重试或切换服务商。' : `IR 提取失败: ${data.error_detail || data.message?.content || '请重试。'}` });
      }
    } catch (err) {
      if (!isRequestCurrent()) return;
      if (err?.name === 'AbortError') {
        updateMessage(eventId, revision, { status: 'cancelled', content: '已暂停提取硬件 IR，可点击继续。' });
      } else {
        updateMessage(eventId, revision, { status: 'error', content: `网络错误: ${err.message}。请检查 API 地址后重试。` });
      }
    } finally {
      if (isRequestCurrent()) {
        dispatch({ type: ActionTypes.SET_PROCESSING, payload: false, token });
      }
    }
  }, [runtime, isIRAlreadyGenerated, addMessage, getAuthHeaders, beginDesignRequest, endRequest, updateMessage, dispatch, sessionFetch, isSessionCurrent]);

  // ===== 2. 执行静态检查 (调用后端 API) =====
  const runStaticCheck = useCallback(async () => {
    if (!beginRequest()) return;
    const liveState = stateRef.current;

    // 演示模式
    if (liveState.isDemoMode) {
      dispatch({ type: ActionTypes.SET_PROCESSING, payload: true });
      await new Promise(r => setTimeout(r, 1500));
      const demoDefects = [
        { id:'def-d1',type:'warning',title:'位宽未指定: 计数输出信号',description:'信号 count 的位宽未在需求中明确说明',ignored:false,resolved:false,options:['位宽设为 8 位','位宽设为 16 位'] },
        { id:'def-d2',type:'warning',title:'未指定计数最大值',description:'用户未说明计数到多少回绕',ignored:false,resolved:false,options:['最大值 255 满量程回绕','自定义最大值'] },
      ];
      const demoRev = stateRef.current.irRevision;
      dispatch({ type: 'SET_CHECK_RESULT', payload: { defects: demoDefects, passed: true, revision: demoRev } });
      dispatch({ type: ActionTypes.SET_STAGE, payload: 3 });
      dispatch({ type: ActionTypes.SET_PROCESSING, payload: false });
      const id = addMessage('system', '[演示] 静态检查通过，有 2 个警告。', { kind: 'check', revision: demoRev, defects: demoDefects, status: 'complete', passed: true });
      dispatch({ type: 'SET_CHECK_RESULT', eventId: id, payload: { defects: demoDefects, passed: true, revision: demoRev } });
      return;
    }

    // 快照当前实时 IR（使用 stateRef.current 避免闭包拿到过期 revision）
    const revision = liveState.irRevision;
    addMessage('user', '请开始静态检查', { uiAction: 'check' });
    const eventId = addMessage('system', '正在检查当前 IR…', { kind: 'check', revision, status: 'pending' });
    const apiUrl = liveState.apiUrl;
    const irSnapshot = liveState;

    dispatch({ type: 'SET_CHECK_PENDING' });
    dispatch({ type: ActionTypes.SET_PROCESSING, payload: true });

    let resultMsg, resultDefects, passed, requestError = false, aborted = false;
    try {
      const backendIR = frontendToBackendIR(irSnapshot);
      const res = await sessionFetch(`${apiUrl}/static-check`, {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({ ir: backendIR }),
      });
      const data = await res.json();

      if (!res.ok) {
        resultMsg = '❌ 后端校验失败 (' + res.status + ')';
        resultDefects = [];
        passed = false;
        requestError = true;
      } else {
        resultDefects = backendDefectsToFrontend([...(data.fatals||[]), ...(data.warnings||[])]);
        passed = data.passed === true;
        const fatals = (data.fatals || []).length;
        const warnings = (data.warnings || []).length;
        resultMsg = fatals ? `检查发现 ${fatals} 个致命错误 · ${warnings} 个警告，请修复后复检。`
          : passed ? warnings ? `检查通过但 ${warnings} 个警告。` : '当前 IR 通过，可生成 RTL。'
            : `检查未通过 · ${warnings} 个警告，请复核当前 IR。`;
      }
    } catch (err) {
      if (err?.name === 'AbortError') {
        aborted = true;
        resultMsg = '已暂停静态检查，可点击继续。';
      } else {
        requestError = true;
        resultMsg = '❌ 无法连接后端，请重试静态检查。';
      }
      resultDefects = [];
      passed = false;
    }

    // 一次性 dispatch 所有结果，避免中间态渲染
    dispatch(aborted || requestError ? { type: 'SET_CHECK_ERROR', revision } : { type: 'SET_CHECK_RESULT', eventId, payload: { defects: resultDefects, passed, revision } });
    updateMessage(eventId, revision, { content: resultMsg, defects: resultDefects, status: aborted ? 'cancelled' : requestError ? 'error' : 'complete', passed });
    endRequest();
  }, [state, addMessage, getAuthHeaders, beginRequest, endRequest, updateMessage, dispatch, sessionFetch]);

  // ===== 自动修复 IR (AI 根据缺陷修正) =====
  const autoFixIR = useCallback(async () => {
    if (state.defects.length === 0 || !beginDesignRequest()) return;
    const fatalOrWarnings = state.defects.filter(d => !d.ignored);
    if (fatalOrWarnings.length === 0) { endRequest(); return; }
    const revision = state.irRevision;

    dispatch({ type: ActionTypes.SET_PROCESSING, payload: true });
    const eventId = addMessage('system', '正在自动修复 IR…', { kind: 'progress', operation: 'fix', revision, status: 'pending' });

    try {
      const backendIR = frontendToBackendIR(state);
      const backendDefects = fatalOrWarnings.map(d => ({
        type: d.type, title: d.title, description: d.description,
        clarification_needed: d.clarificationQuestion || '',
        suggestions: d.options || [],
      }));

      const res = await sessionFetch(`${state.apiUrl}/auto-fix`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          api_url: state.llmApiUrl, api_key: state.llmApiKey,
          model_name: state.llmModelName, api_protocol: state.llmApiProtocol, ir: backendIR, defects: backendDefects,
        }),
      });
      const data = await res.json();

      if (data.status === 'success' && data.fixed_ir) {
        const frontendIR = backendToFrontendIR(data.fixed_ir);
        // 用 APPLY_IR_FIX 以触发修改字段橙色高亮
        if ((!isSessionCurrent() || stateRef.current.irRevision !== revision)) return;
        dispatch({ type: ActionTypes.APPLY_IR_FIX, payload: frontendIR, revision, eventId });
      } else {
        updateMessage(eventId, revision, { status: 'error', content: '自动修复失败: ' + (data.error_detail || data.message?.content || '') });
      }
    } catch (err) {
      if (err?.name === 'AbortError') {
        updateMessage(eventId, revision, { status: 'cancelled', content: '已暂停自动修复 IR，可点击继续。' });
      } else {
        updateMessage(eventId, revision, { status: 'error', content: '自动修复网络错误: ' + (err.message || '').slice(0, 100) });
      }
    } finally { endRequest(); }
  }, [state, addMessage, beginDesignRequest, endRequest, updateMessage, dispatch, sessionFetch, isSessionCurrent]);

  // 撤销自动修复（支持按单条 revision 精准撤回，自动联动撤回关联修改；生成 RTL 后禁止撤回）
  const undoFix = useCallback((targetRevision) => {
    const live = stateRef.current;
    if (live?.hasGeneratedRTL || live?.rtlCode) return;
    if (typeof targetRevision === 'number') {
      const hasTarget = (live?.irFixHistory || []).some(e => !e.undone && e.revision === targetRevision);
      if (!hasTarget) return;
      dispatch({ type: ActionTypes.UNDO_IR_FIX, targetRevision });
      return;
    }
    const hasActiveHistory = (live?.irFixHistory || []).some(e => !e.undone);
    if (!hasActiveHistory && !live?.irSnapshotBeforeFix) return;
    dispatch({ type: ActionTypes.RESTORE_IR_SNAPSHOT });
  }, [stateRef, dispatch]);

  // 一键撤回本轮全部修复（回到修复前状态；生成 RTL 后禁止撤回）
  const undoAllFixes = useCallback(() => {
    const live = stateRef.current;
    if (live?.hasGeneratedRTL || live?.rtlCode) return;
    const hasActiveHistory = (live?.irFixHistory || []).some(e => !e.undone);
    if (!hasActiveHistory && !live?.irSnapshotBeforeFix) return;
    dispatch({ type: ActionTypes.UNDO_ALL_IR_FIXES });
  }, [stateRef, dispatch]);

  // 恢复撤回（Redo；生成 RTL 后禁止）
  const redoFix = useCallback(() => {
    const live = stateRef.current;
    if (live?.hasGeneratedRTL || live?.rtlCode) return;
    if (!(live?.irRedoStack || []).length) return;
    dispatch({ type: ActionTypes.REDO_IR_FIX });
  }, [stateRef, dispatch]);

  // 跳转到 IR 编辑器
  const focusDefect = useCallback((defectId) => {
    dispatch({ type: 'SET_ACTIVE_TAB', payload: 'ir' });  // 切到 IR 标签页
    dispatch({ type: 'SET_FOCUS_DEFECT', payload: `${defectId}-${Date.now()}` });
  }, [dispatch]);

  // ===== 3. 生成 RTL (SSE 流式) =====
  const generateRTL = useCallback(async (overrideLanguage = null) => {
    const live = stateRef.current;
    if (live.generateLocked || !beginDesignRequest()) return;
    const revision = live.irRevision;
    const rtlLanguage = (overrideLanguage === 'verilog' || overrideLanguage === 'systemverilog')
      ? overrideLanguage
      : (live.workspaceUI?.rtlLanguage || 'verilog');
    if (overrideLanguage) {
      dispatch({ type: 'SET_WORKSPACE_UI', payload: { rtlLanguage } });
    }
    const switchingAltLang = Boolean(overrideLanguage && live.rtlCode);
    addMessage('user', switchingAltLang
      ? `保留原版并另生成 ${rtlLanguage === 'systemverilog' ? 'SystemVerilog' : 'Verilog'} RTL 代码`
      : `请生成 ${rtlLanguage === 'systemverilog' ? 'SystemVerilog' : 'Verilog'} RTL 代码`,
      { uiAction: 'generate-rtl', rtlLanguage });
    const eventId = addMessage('assistant', `正在生成 ${rtlLanguage === 'systemverilog' ? 'SystemVerilog' : 'Verilog'} RTL…`, { kind: 'rtl', rtlLanguage, revision, status: 'streaming', code: '', saveId: generationId(), saveDestination: saveDestination.current, saveIR: frontendToBackendIR(live) });

    // 用户明确选择后才接受剩余警告，保留报告供后续检查。

    // 演示模式
    if (live.isDemoMode) {
      dispatch({ type: ActionTypes.SET_PROCESSING, payload: true });
      dispatch({ type: ActionTypes.SET_RTL_CODE, revision, payload: '' });
      const demoCode = `module counter_8bit (\n  input  wire       clk,\n  input  wire       rst_n,\n  input  wire       enable,\n  input  wire       pause,\n  output reg  [7:0] count\n);\n\n  always @(posedge clk or negedge rst_n) begin\n    if (!rst_n) count <= 8'h00;\n    else if (enable && !pause) count <= count + 8'h01;\n  end\nendmodule`;
      for (let i = 0; i < demoCode.length; i += 5) {
        dispatch({ type: ActionTypes.APPEND_RTL_CODE, revision, payload: demoCode.slice(i, i + 5) });
        await new Promise(r => setTimeout(r, 20));
      }
      dispatch({ type: ActionTypes.SET_HAS_GENERATED_RTL, revision, payload: true });
      dispatch({ type: ActionTypes.SET_STAGE, revision, payload: 4 });
      dispatch({ type: ActionTypes.SET_PROCESSING, payload: false });
      updateMessage(eventId, revision, { status: 'complete', content: '[演示] RTL 代码已生成', code: demoCode });
      return;
    }

    dispatch({ type: ActionTypes.SET_PROCESSING, payload: true });
    dispatch({ type: ActionTypes.SET_RTL_CODE, revision, payload: '' }); // 仅重置当前流式缓冲，历史 RTL 消息完整保留
    if (switchingAltLang && live.tbCode) {
      dispatch({ type: 'SET_TB_CODE', revision, payload: '' });
    }
    dispatch({ type: ActionTypes.SET_STAGE, revision, payload: 4 });

    try {
      const backendIR = frontendToBackendIR(live);

      const res = await sessionFetch(`${live.apiUrl}/generate-rtl`, {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({
          api_url: live.llmApiUrl,
          api_key: live.llmApiKey,
          model_name: live.llmModelName, api_protocol: live.llmApiProtocol,
          ir: backendIR,
          rtl_language: rtlLanguage,
          stream: true,
        }),
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        const defects = backendDefectsToFrontend(errData.defects || []);
        if (defects.some(d => d.type === 'fatal')) dispatch({ type: 'SET_CHECK_RESULT', payload: { defects, passed: false, revision } });
        updateMessage(eventId, revision, { status: 'error', content: `RTL 生成失败: ${errData.error_detail || res.statusText}` });
        return;
      }

      let streamFailed = false;
      await consumeRTLStream(res, chunk => {
        if (chunk.content) {
          dispatch({ type: ActionTypes.APPEND_RTL_CODE, revision, payload: chunk.content });
          updateMessage(eventId, revision, { code: stateRef.current.rtlCode });
        }
        if (chunk.error) streamFailed = true;
        if (chunk.done && !streamFailed && chunk.rtl_code) {
          dispatch({ type: ActionTypes.SET_RTL_CODE, revision, payload: chunk.rtl_code });
          dispatch({ type: ActionTypes.SET_HAS_GENERATED_RTL, revision, payload: true });
          const lint = chunk.rtl_lint || null;
          const lintText = lint?.auto_repaired
            ? 'RTL 代码已生成（已完成预检并自动纠错）'
            : lint?.passed
              ? 'RTL 代码已生成（已通过语法与接口预检）'
              : 'RTL 代码已生成';
          updateMessage(eventId, revision, { status: 'complete', content: lintText, code: chunk.rtl_code, rtlLint: lint });
        }
        if (chunk.error) updateMessage(eventId, revision, { status: 'error', content: `生成出错: ${chunk.error}` });
      });
    } catch (err) {
      if (err?.name === 'AbortError') {
        updateMessage(eventId, revision, { status: 'cancelled', content: '已暂停生成 RTL，可点击继续。' });
      } else {
        updateMessage(eventId, revision, { status: 'error', content: `网络错误: ${err.message}` });
      }
    } finally {
      if (stateRef.current.messages.find(m => m.id === eventId)?.status === 'streaming') updateMessage(eventId, revision, { status: 'error', content: '代码流提前结束，请重试。' });
      endRequest();
    }
  }, [state, addMessage, getAuthHeaders, beginDesignRequest, endRequest, updateMessage, dispatch, sessionFetch, isSessionCurrent]);

  // ===== 直出 RTL（跳过 IR 建模和静态检查） =====
  const generateDirectRTL = useCallback(async (text) => {
    const cleanText = String(text || '').trim();
    if (!cleanText || isIRAlreadyGenerated(stateRef.current)) return;
    const token = beginDesignRequest(true);
    if (!token) return;
    const liveState = stateRef.current;
    const revision = liveState.irRevision;
    const rtlLanguage = liveState.workspaceUI?.rtlLanguage || 'verilog';
    const isRequestCurrent = () => isSessionCurrent() && (!runtime?.isTokenCurrent || runtime.isTokenCurrent(token));
    dispatch({ type: ActionTypes.SET_NL_INPUT, payload: cleanText });
    addMessage('user', cleanText);
    dispatch({ type: ActionTypes.SET_PROCESSING, payload: true });
    dispatch({ type: ActionTypes.SET_RTL_CODE, revision, payload: '' });
    const eventId = addMessage('assistant', '正在直接生成 RTL…', { kind: 'rtl', revision, status: 'pending', direct: true, rtlLanguage, saveId: generationId(), saveDestination: saveDestination.current, saveIR: null });
    try {
      const res = await sessionFetch(`${liveState.apiUrl}/generate-direct-rtl`, {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({
          api_url: liveState.llmApiUrl,
          api_key: liveState.llmApiKey,
          model_name: liveState.llmModelName, api_protocol: liveState.llmApiProtocol,
          message: cleanText,
          rtl_language: rtlLanguage,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!isRequestCurrent() || stateRef.current.irRevision !== revision) return;
      if (res.ok && data.status === 'success' && data.rtl_code) {
        dispatch({ type: ActionTypes.SET_RTL_CODE, revision, payload: data.rtl_code });
        dispatch({ type: ActionTypes.SET_HAS_GENERATED_RTL, revision, payload: true });
        dispatch({ type: ActionTypes.SET_STAGE, revision, payload: 4 });
        updateMessage(eventId, revision, { status: 'complete', content: '直接 RTL 已生成', code: data.rtl_code });
      } else {
        updateMessage(eventId, revision, { status: 'error', content: `直接 RTL 生成失败: ${data.error_detail || data.message?.content || res.statusText || '未知错误'}` });
      }
    } catch (error) {
      if (!isRequestCurrent()) return;
      if (error?.name === 'AbortError') {
        updateMessage(eventId, revision, { status: 'cancelled', content: '已暂停直接生成 RTL，可点击继续。' });
      } else {
        updateMessage(eventId, revision, { status: 'error', content: `网络错误: ${error.message}` });
      }
    } finally {
      endRequest(token);
    }
  }, [runtime, isIRAlreadyGenerated, addMessage, getAuthHeaders, beginDesignRequest, endRequest, updateMessage, dispatch, sessionFetch, isSessionCurrent]);

  // ===== 缺陷 Actions =====
  const resolveDefect = useCallback((id) => {
    dispatch({ type: ActionTypes.RESOLVE_DEFECT, payload: id });
    addMessage('system', `已记录缺陷 "${id}" 的处理，请重新执行静态检查确认。`);
  }, [addMessage, dispatch]);

  const ignoreDefect = useCallback((id) => {
    dispatch({ type: ActionTypes.IGNORE_DEFECT, payload: id });
  }, [dispatch]);

  // ===== IR 编辑 Actions =====
  const updateInterface = useCallback((id, fields) => {
    // 直接通过 reducer 更新（需要添加 action）
    // 但之前没这个 action，我用一个通用方式
    dispatch({ type: 'UPDATE_INTERFACE', payload: { id, fields } });
  }, [dispatch]);

  const updateTimingFSM = useCallback((id, fields) => {
    dispatch({ type: 'UPDATE_TIMING_FSM', payload: { id, fields } });
  }, [dispatch]);

  const updateControlData = useCallback((id, fields) => {
    dispatch({ type: 'UPDATE_CONTROL_DATA', payload: { id, fields } });
  }, [dispatch]);

  const updateConstraint = useCallback((id, fields) => {
    dispatch({ type: 'UPDATE_CONSTRAINT', payload: { id, fields } });
  }, [dispatch]);

  const setNotes = useCallback((val) => {
    dispatch({ type: 'SET_NOTES', payload: val });
  }, [dispatch]);

  const setExceptionLogic = useCallback((val) => {
    dispatch({ type: 'SET_EXCEPTION_LOGIC', payload: val });
  }, [dispatch]);

  // ===== RTL Actions =====
  const setRtlCode = useCallback((code) => {
    dispatch({ type: ActionTypes.SET_RTL_CODE, revision: state.irRevision, payload: code });
  }, [state.irRevision, dispatch]);

  // ===== 拆分模式（降级方式 A）=====
  const runSplitMode = useCallback(async () => {
    const dialog = state.degradeDialog;
    if (!dialog || !beginDesignRequest()) return;
    dispatch({ type: ActionTypes.SET_DEGRADE_DIALOG, payload: null });
    const revision = state.irRevision;
    dispatch({ type: ActionTypes.SET_PROCESSING, payload: true });
    addMessage('system', '⏳ 正在拆分模式分步推导 FSM 与数据流...');
    try {
      const backend = frontendToBackendIR({
        ...state,
        interfaceDefs: dialog.interfaceDefs,
        constraints: dialog.constraints,
      });
      const splitRes = await sessionFetch(`${state.apiUrl}/nl-to-ir-split`, {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({
          api_url: state.llmApiUrl,
          api_key: state.llmApiKey,
          model_name: state.llmModelName, api_protocol: state.llmApiProtocol,
          message: dialog.text,
          module_name: backend.module_name,
          notes: backend.notes,
          timing_fsm: backend.timing_fsm,
          interface_def: backend.interface_def || [],
          constraints: backend.constraints || {},
        }),
      });
      const splitData = await splitRes.json();
      if ((!isSessionCurrent() || stateRef.current.irRevision !== revision)) { endRequest(); return; }
      if (splitData.status === 'success' && splitData.ir) {
        const splitIR = backendToFrontendIR(splitData.ir);
        dispatch({ type: ActionTypes.SET_IR_DATA, payload: splitIR });
        addMessage('assistant', splitData.message?.content || '✅ 拆分模式完成，IR 已更新。');
      } else {
        addMessage('system', `❌ 拆分模式失败: ${splitData.error_detail || splitData.message?.content || '未知错误'}`);
      }
    } catch (err) {
      if (err?.name === 'AbortError') {
        addMessage('system', '已暂停拆分模式，可稍后重新发起。');
      } else {
        addMessage('system', `❌ 拆分模式请求失败: ${err.message}`);
      }
    }
    dispatch({ type: ActionTypes.SET_PROCESSING, payload: false });
  }, [state, addMessage, getAuthHeaders, dispatch, beginDesignRequest, endRequest, sessionFetch, isSessionCurrent]);

  // 方式 B：保存保留端口，打开设置换模型（换完后点"继续生成"）
  const chooseSwitchModel = useCallback(() => {
    const dialog = state.degradeDialog;
    dispatch({ type: ActionTypes.SET_DEGRADE_DIALOG, payload: null });
    if (dialog) {
      dispatch({ type: ActionTypes.SET_PENDING_PHASE2, payload: dialog });
    }
    dispatch({ type: 'OPEN_SETTINGS' });
  }, [state.degradeDialog, dispatch]);

  // 继续生成：用保留端口 + 当前（新）模型只跑 Phase 2
  const continuePhase2 = useCallback(async () => {
    const pending = state.pendingPhase2;
    if (!pending || !beginDesignRequest()) return;
    const revision = state.irRevision;
    dispatch({ type: ActionTypes.SET_PENDING_PHASE2, payload: null });
    dispatch({ type: ActionTypes.SET_PROCESSING, payload: true });
    addMessage('system', `正在用硬件流程锁定模型基于保留的 ${pending.interfaceDefs?.length || 0} 个接口信号继续推导…`);
    try {
      const backend = frontendToBackendIR({
        ...state,
        interfaceDefs: pending.interfaceDefs,
        constraints: pending.constraints || [],
      });
      const res = await sessionFetch(`${state.apiUrl}/nl-to-ir-phase2`, {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({
          api_url: state.llmApiUrl,
          api_key: state.llmApiKey,
          model_name: state.llmModelName, api_protocol: state.llmApiProtocol,
          message: pending.text,
          module_name: backend.module_name,
          notes: backend.notes,
          timing_fsm: backend.timing_fsm,
          interface_def: backend.interface_def || [],
          constraints: backend.constraints || {},
        }),
      });
      const data = await res.json();
      if ((!isSessionCurrent() || stateRef.current.irRevision !== revision)) { endRequest(); return; }
      if (data.status === 'success' && data.ir) {
        const frontendIR = backendToFrontendIR(data.ir);
        dispatch({ type: ActionTypes.SET_IR_DATA, payload: frontendIR });
        dispatch({ type: ActionTypes.SET_STAGE, payload: 2 });
        addMessage('assistant', data.message?.content || '✅ 继续生成完成，IR 已更新。');
      } else {
        addMessage('system', `❌ 继续生成失败: ${data.error_detail || data.message?.content || '未知错误'}`);
      }
    } catch (err) {
      if (err?.name === 'AbortError') {
        addMessage('system', '已暂停继续生成，可重新点击继续。');
      } else {
        addMessage('system', `❌ 继续生成请求失败: ${err.message}`);
      }
    }
    dispatch({ type: ActionTypes.SET_PROCESSING, payload: false });
  }, [state, addMessage, getAuthHeaders, dispatch, beginDesignRequest, endRequest, sessionFetch, isSessionCurrent]);

  const executeSim = useCallback(async ({ overrideRtl, overrideTb, autoTriggered = false } = {}) => {
    const activeTb = overrideTb ?? stateRef.current.tbCode;
    const activeRtl = overrideRtl ?? stateRef.current.rtlCode;
    if (!activeTb || !beginDesignRequest()) return;
    const live = stateRef.current;
    const revision = live.irRevision;
    const latestMsg = live.messages.filter(message => (message.kind === 'tb' || message.kind === 'rtl') && message.revision === revision && message.status === 'complete' && message.rtlLanguage).at(-1);
    const simPrefs = getWorkspacePrefs();
    const baseRtlLanguage = latestMsg?.rtlLanguage || live.workspaceUI?.rtlLanguage || 'verilog';
    const rtlLanguage = simPrefs.simStandard === 'sv2012'
      ? 'systemverilog'
      : simPrefs.simStandard === 'v2005'
        ? 'verilog'
        : baseRtlLanguage;
    const preferredSimulator = simPrefs.preferredSimulator || 'auto';
    const langLabel = rtlLanguage === 'systemverilog' ? 'SystemVerilog' : 'Verilog-2001';
    dispatch({ type: 'SET_SIM_RUNNING', payload: true });
    if (!autoTriggered) {
      addMessage('user', `请运行仿真（${langLabel}）`, { uiAction: 'run-sim', rtlLanguage });
    }
    const eventId = addMessage('assistant', autoTriggered ? `正在重跑自愈验证仿真（${langLabel}）…` : `正在运行仿真（${langLabel}）…`, {
      kind: 'sim',
      revision,
      rtlLanguage,
      status: 'pending',
    });
    dispatch({ type: 'SET_SIM_OUTPUT', revision, payload: '' });
    dispatch({ type: 'SET_WAVEFORM', revision, payload: '' });
    dispatch({ type: 'SET_WAVEFORM_DATA', revision, payload: null });
    try {
      const backendIR = frontendToBackendIR(stateRef.current);
      const res = await sessionFetch(`${stateRef.current.apiUrl}/run-simulation`, {
        method: 'POST', headers: getAuthHeaders(),
        body: JSON.stringify({ api_url: stateRef.current.llmApiUrl, api_key: stateRef.current.llmApiKey, model_name: stateRef.current.llmModelName, api_protocol: stateRef.current.llmApiProtocol, ir: backendIR, rtl_code: activeRtl, tb_code: activeTb, rtl_language: rtlLanguage, preferred_simulator: preferredSimulator }),
      });
      const data = await res.json();
      const curRev = stateRef.current.irRevision;
      const simOut = data.sim_output || data.error_detail || '';
      dispatch({ type: 'SET_SIM_OUTPUT', revision: curRev, payload: simOut });
      if (data.waveform) dispatch({ type: 'SET_WAVEFORM', revision: curRev, payload: data.waveform });
      if (data.waveform_data) dispatch({ type: 'SET_WAVEFORM_DATA', revision: curRev, payload: data.waveform_data });
      if (data.status === 'success') {
        const isPassed = data.verification_status === 'passed';
        updateMessage(eventId, revision, {
          status: 'complete',
          warning: !isPassed,
          verificationStatus: data.verification_status || 'unverified',
          simOutput: simOut,
          waveformUrl: data.waveform || '',
          waveformData: data.waveform_data || null,
          content: isPassed
            ? 'Testbench 自检通过（覆盖当前 Testbench 检查项）。'
            : '仿真运行完成，但没有有效的自检通过标记，功能尚未验证。',
        });
      } else {
        updateMessage(eventId, revision, {
          status: 'error',
          verificationStatus: data.verification_status || 'failed',
          simOutput: simOut,
          waveformUrl: data.waveform || '',
          waveformData: data.waveform_data || null,
          content: '仿真失败: ' + (data.error_detail || ''),
        });
      }
    } catch (e) {
      if (e?.name === 'AbortError') {
        updateMessage(eventId, revision, { status: 'cancelled', content: '已暂停仿真运行。' });
      } else {
        updateMessage(eventId, revision, { status: 'error', content: '仿真出错: ' + e.message });
      }
    }
    dispatch({ type: 'SET_SIM_RUNNING', payload: false });
    endRequest();
  }, [addMessage, beginDesignRequest, dispatch, endRequest, getAuthHeaders, sessionFetch, stateRef, updateMessage]);

  const repairSim = useCallback(async () => {
    const live = stateRef.current;
    if ((!live.rtlCode && !live.tbCode) || !beginDesignRequest()) return;
    const revision = live.irRevision;
    const latestMsg = live.messages.filter(message => (message.kind === 'tb' || message.kind === 'rtl') && message.revision === revision && message.status === 'complete' && message.rtlLanguage).at(-1);
    const simPrefs = getWorkspacePrefs();
    const baseRtlLanguage = latestMsg?.rtlLanguage || live.workspaceUI?.rtlLanguage || 'verilog';
    const rtlLanguage = simPrefs.simStandard === 'sv2012'
      ? 'systemverilog'
      : simPrefs.simStandard === 'v2005'
        ? 'verilog'
        : baseRtlLanguage;
    const latestSimMsg = live.messages.filter(m => m.kind === 'sim' && m.revision === revision).at(-1);
    const simOutput = latestSimMsg?.simOutput || live.simOutput || '';
    const verificationStatus = latestSimMsg?.verificationStatus || 'failed';

    dispatch({ type: 'SET_SIM_RUNNING', payload: true });
    addMessage('user', '请根据仿真报错自动修复代码并重跑验证', { uiAction: 'repair-sim', rtlLanguage });
    const healId = addMessage('assistant', '正在诊断仿真日志并闭环自愈 RTL / Testbench…', {
      kind: 'tb',
      revision,
      rtlLanguage,
      status: 'pending',
    });

    let healedRtl = null;
    let healedTb = null;
    try {
      const backendIR = frontendToBackendIR(stateRef.current);
      const res = await sessionFetch(`${stateRef.current.apiUrl}/repair-sim`, {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({
          api_url: stateRef.current.llmApiUrl,
          api_key: stateRef.current.llmApiKey,
          model_name: stateRef.current.llmModelName,
          api_protocol: stateRef.current.llmApiProtocol,
          ir: backendIR,
          rtl_code: live.rtlCode || '',
          tb_code: live.tbCode || '',
          rtl_language: rtlLanguage,
          sim_output: simOutput,
          verification_status: verificationStatus,
        }),
      });
      const data = await res.json();
      if (data.status === 'success') {
        healedRtl = data.rtl_code || live.rtlCode;
        healedTb = data.tb_code || live.tbCode;
        if (data.rtl_changed && healedRtl) {
          dispatch({ type: 'SET_RTL_CODE', revision, payload: healedRtl });
        }
        if (healedTb) {
          dispatch({ type: 'SET_TB_CODE', revision, payload: healedTb });
        }
        const targetLabel = data.rtl_changed && data.tb_changed
          ? 'RTL + Testbench'
          : data.rtl_changed
            ? 'RTL'
            : 'Testbench';
        updateMessage(healId, revision, {
          status: 'complete',
          content: `AI 仿真自愈完成（已更新 ${targetLabel}）：${data.summary || '已修复异常'}`,
          code: data.rtl_changed && !data.tb_changed ? healedRtl : healedTb,
          rtlLint: data.rtl_lint || null,
        });
      } else {
        updateMessage(healId, revision, { status: 'error', content: 'AI 仿真自愈失败: ' + (data.error_detail || '未知错误') });
      }
    } catch (e) {
      if (e?.name === 'AbortError') {
        updateMessage(healId, revision, { status: 'cancelled', content: '已暂停 AI 仿真自愈。' });
      } else {
        updateMessage(healId, revision, { status: 'error', content: 'AI 仿真自愈出错: ' + e.message });
      }
    } finally {
      dispatch({ type: 'SET_SIM_RUNNING', payload: false });
      endRequest();
    }

    if (healedRtl && healedTb) {
      await executeSim({ overrideRtl: healedRtl, overrideTb: healedTb, autoTriggered: true });
    }
  }, [addMessage, beginDesignRequest, dispatch, endRequest, executeSim, getAuthHeaders, sessionFetch, stateRef, updateMessage]);

  const value = {
    state, sessionId, sessions, sessionReady, sessionError, switchSession, updateSessions, purgeSessions, isSessionCurrent, isSessionVisible, sessionFetch,
    designModelConfig, designModelError, designModelLocked: Boolean(state.workspaceUI?.designModel),
    setWorkspaceUI: payload => dispatch({ type: 'SET_WORKSPACE_UI', payload }),
    setSaveDestination: destination => runtime?.setSaveDestination(destination),
    // 鉴权
    authenticate,
    clearLLMConfig,
    providers: state.providers,
    activeProviderId: state.activeProviderId,
    saveProvider,
    selectProviderModel,
    removeProvider,
    // 流水线
    setStage,
    pipelineStages: [
      { step: 1, label: '自然语言输入', icon: 'MessageSquare', desc: '描述设计意图' },
      { step: 2, label: '结构化 IR 建模', icon: 'Layers', desc: '四维度建模' },
      { step: 3, label: '一致性静态检查', icon: 'ShieldCheck', desc: '缺陷检测' },
      { step: 4, label: 'RTL 代码生成', icon: 'Code2', desc: '输出 Verilog' },
    ],
    // 对话
    addMessage,
    setChatInput,
    submitNL,
    // IR 编辑
    setModuleName: value => dispatch({ type: 'SET_MODULE_NAME', payload: value }),
    setFSMDetails: value => dispatch({ type: 'SET_FSM_DETAILS', payload: value }),
    updateInterface,
    updateTimingFSM,
    updateControlData,
    updateConstraint,
    setNotes,
    setExceptionLogic,
    // 缺陷
    resolveDefect,
    ignoreDefect,
    // RTL
    setRtlCode,
    generateRTL,
    generateDirectRTL,
    // 仿真验证（支持指定针对 Verilog 或 SystemVerilog 的 RTL 生成对应 Testbench）
    generateTB: async (overrideLanguage = null) => {
      const live = stateRef.current;
      if (!live.rtlCode || !beginDesignRequest()) return;
      const revision = live.irRevision;
      const completedRtls = live.messages.filter(message => message.kind === 'rtl' && message.revision === revision && message.status === 'complete' && message.code);
      const explicitLang = (overrideLanguage === 'verilog' || overrideLanguage === 'systemverilog') ? overrideLanguage : null;
      const matchedRtlMsg = explicitLang
        ? completedRtls.filter(m => (m.rtlLanguage || 'verilog') === explicitLang).at(-1)
        : completedRtls.at(-1);
      const rtlLanguage = explicitLang || matchedRtlMsg?.rtlLanguage || live.workspaceUI?.rtlLanguage || 'verilog';
      const targetRtlCode = matchedRtlMsg?.code || live.rtlCode;
      if (explicitLang) {
        dispatch({ type: 'SET_WORKSPACE_UI', payload: { rtlLanguage } });
        if (matchedRtlMsg?.code && matchedRtlMsg.code !== live.rtlCode) {
          dispatch({ type: ActionTypes.SET_RTL_CODE, revision, payload: matchedRtlMsg.code });
        }
      }
      const langLabel = rtlLanguage === 'systemverilog' ? 'SystemVerilog' : 'Verilog';
      addMessage('user', `请生成 ${langLabel} Testbench`, { uiAction: 'generate-tb', rtlLanguage });
      const eventId = addMessage('assistant', `正在生成 ${langLabel} Testbench…`, { kind: 'tb', rtlLanguage, revision, status: 'pending', saveId: generationId(), saveDestination: runtime.savedDestinations.get(matchedRtlMsg?.id) || saveDestination.current, saveIR: matchedRtlMsg?.saveIR, saveRTL: targetRtlCode });
      dispatch({ type: 'SET_SIM_RUNNING', payload: true });
      try {
        const backendIR = frontendToBackendIR(live);
        const res = await sessionFetch(`${live.apiUrl}/generate-tb`, {
          method: 'POST', headers: getAuthHeaders(),
          body: JSON.stringify({ api_url: live.llmApiUrl, api_key: live.llmApiKey, model_name: live.llmModelName, api_protocol: live.llmApiProtocol, ir: backendIR, rtl_code: targetRtlCode, rtl_language: rtlLanguage }),
        });
        const data = await res.json();
        if (data.status === 'success') {
          dispatch({ type: 'SET_TB_CODE', revision, payload: data.tb_code || '' });
          updateMessage(eventId, revision, { status: data.tb_code ? 'complete' : 'error', content: data.tb_code ? `${langLabel} Testbench 已生成` : 'Testbench 返回为空，请重试。', code: data.tb_code || '' });
        } else {
          updateMessage(eventId, revision, { status: 'error', content: 'Testbench 生成失败: ' + (data.error_detail || '') });
        }
      } catch (e) {
        if (e?.name === 'AbortError') {
          updateMessage(eventId, revision, { status: 'cancelled', content: '已暂停生成 Testbench，可点击继续。' });
        } else {
          updateMessage(eventId, revision, { status: 'error', content: '生成出错: ' + e.message });
        }
      }
      dispatch({ type: 'SET_SIM_RUNNING', payload: false });
      endRequest();
    },
    runSim: () => executeSim(),
    repairSim,
    runStaticCheck,
    pauseTask: () => {
      if (runtime?.abort) return runtime.abort();
      if (!runtime) return false;
      for (const controller of [...(runtime.controllers?.current || [])]) {
        try { controller.abort(); } catch { /* ignore */ }
      }
      runtime.controllers?.current?.clear();
      if (runtime.requestLock) runtime.requestLock.current = false;
      dispatch({ type: 'SET_SIM_RUNNING', payload: false });
      dispatch({ type: 'SET_PROCESSING', payload: false });
      return true;
    },
    autoFixIR,
    undoFix,
    undoAllFixes,
    redoFix,
    getLiveState: () => stateRef.current,
    undoResolve: (id) => dispatch({ type: ActionTypes.UNDO_RESOLVE, payload: id }),
    focusDefect,
    updateMessage,
    applyIRFix: (frontendIR, defectId, revision, eventId, meta = null) => dispatch({ type: ActionTypes.APPLY_IR_FIX, payload: frontendIR, defectId, revision, eventId, meta }),
    beginRepair: () => { if (!beginDesignRequest()) return false; dispatch({ type: 'SET_PROCESSING', payload: true }); return true; },
    endRepair: endRequest,
    isRevisionCurrent: revision => isSessionCurrent() && stateRef.current.irRevision === revision,
    activeTab: state.activeTab,
    setActiveTab: (tab) => dispatch({ type: 'SET_ACTIVE_TAB', payload: tab }),
    showSettings: state.showSettings,
    openSettings: () => dispatch({ type: 'OPEN_SETTINGS' }),
    closeSettings: () => dispatch({ type: 'CLOSE_SETTINGS' }),
    isDemoMode: state.isDemoMode,
    serverCapabilities,
    // 降级弹窗
    degradeDialog: state.degradeDialog,
    closeDegradeDialog: () => dispatch({ type: ActionTypes.SET_DEGRADE_DIALOG, payload: null }),
    runSplitMode,
    chooseSwitchModel,
    // 方式 B 继续生成
    pendingPhase2: state.pendingPhase2,
    continuePhase2,
    startDemo: () => dispatch({ type: 'START_DEMO' }),
    _dispatch: dispatch,
    dispatch,
  };

  return <NexusContext.Provider value={value}>{children}</NexusContext.Provider>;
}

export function useNexus() {
  const ctx = useContext(NexusContext);
  if (!ctx) throw new Error('useNexus 必须在 NexusProvider 内部使用');
  return ctx;
}

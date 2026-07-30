import { createContext, useContext, useReducer, useCallback } from 'react';
import {
  frontendToBackendIR,
  backendToFrontendIR,
  backendDefectsToFrontend,
} from '../data/irConverter';

// ============ 初始状态 ============

const initialState = {
  // 鉴权
  isAuthenticated: false,
  apiUrl: localStorage.getItem('api_url') || 'http://localhost:8080/api',

  // BYOK 模式 — LLM API 配置
  llmApiUrl: localStorage.getItem('llm_api_url') || 'https://api.deepseek.com/v1',
  llmApiKey: localStorage.getItem('llm_api_key') || '',
  llmModelName: localStorage.getItem('llm_model_name') || 'deepseek-chat',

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
};

// ============ Action 类型 ============

const ActionTypes = {
  // 鉴权
  SET_AUTH: 'SET_AUTH',
  SET_LLM_CONFIG: 'SET_LLM_CONFIG',

  // 流水线
  SET_STAGE: 'SET_STAGE',

  // 对话
  SET_NL_INPUT: 'SET_NL_INPUT',
  ADD_MESSAGE: 'ADD_MESSAGE',
  SET_CHAT_INPUT: 'SET_CHAT_INPUT',

  // IR 完整替换 (从 API 返回)
  SET_IR_DATA: 'SET_IR_DATA',

  // IR 修复应用（带高亮）
  APPLY_IR_FIX: 'APPLY_IR_FIX',

  // 缺陷
  SET_DEFECTS: 'SET_DEFECTS',
  RESOLVE_DEFECT: 'RESOLVE_DEFECT',
  IGNORE_DEFECT: 'IGNORE_DEFECT',

  // RTL
  SET_RTL_CODE: 'SET_RTL_CODE',
  APPEND_RTL_CODE: 'APPEND_RTL_CODE',
  SET_HAS_GENERATED_RTL: 'SET_HAS_GENERATED_RTL',

  // 锁定
  SET_GENERATE_LOCKED: 'SET_GENERATE_LOCKED',

  // 处理状态
  SET_PROCESSING: 'SET_PROCESSING',

  // 撤销
  SAVE_IR_SNAPSHOT: 'SAVE_IR_SNAPSHOT',
  RESTORE_IR_SNAPSHOT: 'RESTORE_IR_SNAPSHOT',
  UNDO_RESOLVE: 'UNDO_RESOLVE',
};

// ============ Reducer ============

// ============ Reducer ============

/** 比较新旧 IR，返回变更的行+字段映射 { rowId: { field: [old, new] } } */
function _computeFieldDiff(oldState, newIR) {
  const diff = {};

  function compareRows(oldRows, newRows, fields) {
    (newRows || []).forEach(ni => {
      const oi = (oldRows || []).find(o => o.id === ni.id);
      if (!oi) { diff[ni.id] = { _new: ['', '新增'] }; return; }
      fields.forEach(k => {
        const oldV = String(oi[k] ?? '');
        const newV = String(ni[k] ?? '');
        if (oldV !== newV) {
          diff[ni.id] = diff[ni.id] || {};
          diff[ni.id][k] = [oldV, newV];
        }
      });
    });
  }

  const old = oldState;
  compareRows(old.interfaceDefs, newIR.interfaceDefs, ['signalName','bitWidth','direction','cdc']);
  compareRows(old.timingFSM, newIR.timingFSM, ['pipelineStages','stateTransition','condition']);
  compareRows(old.controlDataFlow, newIR.controlDataFlow, ['triggerSource','logicExpr','dataPath']);
  compareRows(old.constraints, newIR.constraints, ['overflowHandling','resetValue','edgeCase']);

  return diff;
}

function nexusReducer(state, action) {
  switch (action.type) {
    // 鉴权
    case ActionTypes.SET_AUTH:
      return {
        ...state,
        isAuthenticated: action.payload,
        showSettings: false,
        isDemoMode: false,
        // 退出演示模式时清空演示数据
        messages: state.isDemoMode ? [{ id:'msg-0',role:'system',content:'欢迎使用 NexusRTL — 结构化硬件自动化设计平台。请输入您的硬件设计需求，AI 将引导您完成从自然语言到 RTL 代码的全流程。',timestamp:Date.now() }] : state.messages,
        interfaceDefs: state.isDemoMode ? [] : state.interfaceDefs,
        timingFSM: state.isDemoMode ? [] : state.timingFSM,
        controlDataFlow: state.isDemoMode ? [] : state.controlDataFlow,
        constraints: state.isDemoMode ? [] : state.constraints,
        defects: state.isDemoMode ? [] : state.defects,
        rtlCode: state.isDemoMode ? '' : state.rtlCode,
        hasGeneratedRTL: state.isDemoMode ? false : state.hasGeneratedRTL,
        currentStage: state.isDemoMode ? 1 : state.currentStage,
      };

    case ActionTypes.SET_LLM_CONFIG:
      return {
        ...state,
        apiUrl: action.payload.apiUrl || state.apiUrl,
        llmApiUrl: action.payload.llmApiUrl || state.llmApiUrl,
        llmApiKey: action.payload.llmApiKey || state.llmApiKey,
        llmModelName: action.payload.llmModelName || state.llmModelName,
      };

    // 流水线
    case ActionTypes.SET_STAGE:
      return { ...state, currentStage: action.payload };

    // 对话
    case ActionTypes.SET_NL_INPUT:
      return { ...state, nlInput: action.payload };

    case ActionTypes.ADD_MESSAGE:
      return { ...state, messages: [...state.messages, action.payload] };

    case ActionTypes.SET_CHAT_INPUT:
      return { ...state, chatInput: action.payload };

    // IR 完整替换
    case ActionTypes.SET_IR_DATA:
      return {
        ...state,
        interfaceDefs: action.payload.interfaceDefs,
        timingFSM: action.payload.timingFSM,
        controlDataFlow: action.payload.controlDataFlow,
        constraints: action.payload.constraints,
        notes: action.payload.notes,
        exceptionLogic: action.payload.exceptionLogic,
      };

    case ActionTypes.APPLY_IR_FIX: {
      // 自动保存快照供撤销（含缺陷）
      const snapshot = {
        interfaceDefs: state.interfaceDefs,
        timingFSM: state.timingFSM,
        controlDataFlow: state.controlDataFlow,
        constraints: state.constraints,
        notes: state.notes,
        exceptionLogic: state.exceptionLogic,
        defects: state.defects,
      };
      const diff = _computeFieldDiff(state, action.payload);
      return {
        ...state,
        interfaceDefs: action.payload.interfaceDefs,
        timingFSM: action.payload.timingFSM,
        controlDataFlow: action.payload.controlDataFlow,
        constraints: action.payload.constraints,
        notes: action.payload.notes,
        exceptionLogic: action.payload.exceptionLogic,
        highlightedCells: diff,
        irSnapshotBeforeFix: snapshot,
        showUndoBar: true,
      };
    }

    // IR 逐字段编辑
    case 'UPDATE_INTERFACE':
      return { ...state, interfaceDefs: state.interfaceDefs.map(item =>
        item.id === action.payload.id ? { ...item, ...action.payload.fields } : item
      )};
    case 'UPDATE_TIMING_FSM':
      return { ...state, timingFSM: state.timingFSM.map(item =>
        item.id === action.payload.id ? { ...item, ...action.payload.fields } : item
      )};
    case 'UPDATE_CONTROL_DATA':
      return { ...state, controlDataFlow: state.controlDataFlow.map(item =>
        item.id === action.payload.id ? { ...item, ...action.payload.fields } : item
      )};
    case 'UPDATE_CONSTRAINT':
      return { ...state, constraints: state.constraints.map(item =>
        item.id === action.payload.id ? { ...item, ...action.payload.fields } : item
      )};
    case 'SET_NOTES':
      return { ...state, notes: action.payload };
    case 'SET_EXCEPTION_LOGIC':
      return { ...state, exceptionLogic: action.payload };

    // 缺陷
    case ActionTypes.SET_DEFECTS: {
      const defects = action.payload;
      const hasFatal = defects.some(d => d.type === 'fatal' && !d.ignored && !d.resolved);
      return { ...state, defects, generateLocked: hasFatal };
    }

    case ActionTypes.RESOLVE_DEFECT: {
      const updated = state.defects.map(d =>
        d.id === action.payload ? { ...d, resolved: true } : d
      );
      const hasFatal = updated.some(d => d.type === 'fatal' && !d.ignored && !d.resolved);
      return { ...state, defects: updated, generateLocked: hasFatal };
    }

    case ActionTypes.IGNORE_DEFECT: {
      const updated = state.defects.map(d =>
        d.id === action.payload && d.type === 'warning' ? { ...d, ignored: !d.ignored } : d
      );
      return { ...state, defects: updated };
    }

    // RTL
    case ActionTypes.SET_RTL_CODE:
      return { ...state, rtlCode: action.payload };

    case ActionTypes.APPEND_RTL_CODE:
      return { ...state, rtlCode: state.rtlCode + action.payload };

    case ActionTypes.SET_HAS_GENERATED_RTL:
      return { ...state, hasGeneratedRTL: action.payload };

    case 'SET_TB_CODE':
      return { ...state, tbCode: action.payload };
    case 'SET_SIM_OUTPUT':
      return { ...state, simOutput: action.payload };
    case 'SET_SIM_RUNNING':
      return { ...state, simRunning: action.payload };
    case 'SET_WAVEFORM':
      return { ...state, waveformUrl: action.payload };

    // 锁定
    case ActionTypes.SET_GENERATE_LOCKED:
      return { ...state, generateLocked: action.payload };

    // 处理状态
    case ActionTypes.SET_PROCESSING:
      return { ...state, isProcessing: action.payload };

    // 撤销快照
    case ActionTypes.SAVE_IR_SNAPSHOT:
      return { ...state, irSnapshotBeforeFix: action.payload, showUndoBar: true };
    case ActionTypes.RESTORE_IR_SNAPSHOT:
      if (!state.irSnapshotBeforeFix) return state;
      const restoredDefects = state.irSnapshotBeforeFix.defects || state.defects;
      const hasFatal = restoredDefects.some(d => d.type === 'fatal' && !d.ignored && !d.resolved);
      return {
        ...state,
        interfaceDefs: state.irSnapshotBeforeFix.interfaceDefs,
        timingFSM: state.irSnapshotBeforeFix.timingFSM,
        controlDataFlow: state.irSnapshotBeforeFix.controlDataFlow,
        constraints: state.irSnapshotBeforeFix.constraints,
        notes: state.irSnapshotBeforeFix.notes,
        exceptionLogic: state.irSnapshotBeforeFix.exceptionLogic,
        defects: restoredDefects,
        generateLocked: hasFatal,
        irSnapshotBeforeFix: null,
        showUndoBar: false,
      };

    case ActionTypes.UNDO_RESOLVE: {
      const updated = state.defects.map(d =>
        d.id === action.payload ? { ...d, resolved: false } : d
      );
      const hasFatal = updated.some(d => d.type === 'fatal' && !d.ignored && !d.resolved);
      // 同时恢复 IR 快照
      const restore = state.irSnapshotBeforeFix || {};
      return {
        ...state,
        defects: updated,
        generateLocked: hasFatal,
        interfaceDefs: restore.interfaceDefs || state.interfaceDefs,
        timingFSM: restore.timingFSM || state.timingFSM,
        controlDataFlow: restore.controlDataFlow || state.controlDataFlow,
        constraints: restore.constraints || state.constraints,
        notes: restore.notes ?? state.notes,
        exceptionLogic: restore.exceptionLogic ?? state.exceptionLogic,
        irSnapshotBeforeFix: null,
        showUndoBar: false,
      };
    }

    case 'SET_FOCUS_DEFECT':
      return { ...state, focusDefectId: action.payload };

    case 'SET_ACTIVE_TAB':
      return { ...state, activeTab: action.payload };

    case 'OPEN_SETTINGS':
      return { ...state, showSettings: true };
    case 'CLOSE_SETTINGS':
      return { ...state, showSettings: false };
    case 'START_DEMO':
      return { ...state, isDemoMode: true, isAuthenticated: true, showSettings: false };
    case 'HIDE_UNDO_BAR':
      return { ...state, showUndoBar: false, irSnapshotBeforeFix: null };

    default:
      return state;
  }
}

// ============ Context ============

const NexusContext = createContext(null);

export function NexusProvider({ children }) {
  const [state, dispatch] = useReducer(nexusReducer, initialState);

  // ── 辅助：全局计数器保证消息 ID 永不重复 ──
  let msgCounter = 0;
  const addMessage = useCallback((role, content) => {
    msgCounter += 1;
    dispatch({
      type: ActionTypes.ADD_MESSAGE,
      payload: { id: `msg-${Date.now()}-${msgCounter}-${Math.random().toString(36).slice(2,6)}`, role, content, timestamp: Date.now() },
    });
  }, []);

  // ── 辅助：获取认证头 ──
  const getAuthHeaders = useCallback(() => {
    const headers = { 'Content-Type': 'application/json' };
    return headers;
  }, []);

  // ===== 鉴权 Actions =====
  const authenticate = useCallback((llmApiUrl, apiKey, modelName, apiUrl) => {
    if (apiUrl) {
      localStorage.setItem('api_url', apiUrl);
    }
    localStorage.setItem('llm_api_url', llmApiUrl);
    localStorage.setItem('llm_api_key', apiKey);
    localStorage.setItem('llm_model_name', modelName);
    dispatch({
      type: ActionTypes.SET_LLM_CONFIG,
      payload: { apiUrl, llmApiUrl, llmApiKey: apiKey, llmModelName: modelName },
    });
    dispatch({ type: ActionTypes.SET_AUTH, payload: true });
  }, []);

  // ===== 流水线 Actions =====
  const setStage = useCallback((stage) => {
    dispatch({ type: ActionTypes.SET_STAGE, payload: stage });
  }, []);

  // ===== 对话 Actions =====
  const setChatInput = useCallback((val) => {
    dispatch({ type: ActionTypes.SET_CHAT_INPUT, payload: val });
  }, []);

  // ===== 1. 提交自然语言 → IR (调用后端 API) =====
  const submitNL = useCallback(async (text) => {
    if (!text.trim() || state.isProcessing) return;

    // 添加用户消息
    addMessage('user', text);
    dispatch({ type: ActionTypes.SET_CHAT_INPUT, payload: '' });
    dispatch({ type: ActionTypes.SET_PROCESSING, payload: true });

    // 演示模式：直接用预设数据
    if (state.isDemoMode) {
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
      dispatch({ type: ActionTypes.SET_IR_DATA, payload: fallbackIR });
      dispatch({ type: ActionTypes.SET_STAGE, payload: 2 });
      addMessage('assistant', '✅ [演示] IR 模型已生成。请点击"执行静态检查"继续。');
      dispatch({ type: ActionTypes.SET_PROCESSING, payload: false });
      return;
    }

    // 前置意图检查：调 LLM 判断（5秒超时，失败默认放行）
    addMessage('system', '🔍 正在判断您的输入是否为硬件设计需求...');
    try {
      const controller = new AbortController();
      setTimeout(() => controller.abort(), 5000);
      const checkRes = await fetch(`${state.apiUrl}/check-intent`, {
        method: 'POST', headers: getAuthHeaders(), signal: controller.signal,
        body: JSON.stringify({ api_url: state.llmApiUrl, api_key: state.llmApiKey, model_name: state.llmModelName, message: text }),
      });
      const checkData = await checkRes.json().catch(() => ({ is_hardware: true }));
      if (!checkData.is_hardware) {
        dispatch({ type: ActionTypes.SET_PROCESSING, payload: false });
        const confirmed = window.confirm('⚠️ AI 判断您输入的可能不是硬件设计需求。\n\n如果继续，可能生成错误的代码或报错。\n\n是否仍然继续？');
        if (!confirmed) { addMessage('system', '已取消。请重新输入明确的硬件描述。'); return; }
        addMessage('system', '⚠️ 用户确认继续，AI 可能产生不准确的结果。');
        dispatch({ type: ActionTypes.SET_PROCESSING, payload: true });
      } else {
        addMessage('system', '✅ 已识别为硬件设计需求，正在提取 IR...');
      }
    } catch (e) {
      addMessage('system', '✅ 意图检查跳过，正在提取 IR...');
    }

    addMessage('system', '⏳ 正在调用 AI 模型提取硬件 IR，请稍候...');

    try {
      const body = JSON.stringify({
        api_url: state.llmApiUrl,
        api_key: state.llmApiKey,
        model_name: state.llmModelName,
        message: text,
      });

      const res = await fetch(`${state.apiUrl}/nl-to-ir`, {
        method: 'POST',
        headers: getAuthHeaders(),
        body,
      });

      const data = await res.json();

      if (data.status === 'success' && data.ir) {
        // 转换后端 IR → 前端格式
        const frontendIR = backendToFrontendIR(data.ir);
        dispatch({ type: ActionTypes.SET_IR_DATA, payload: frontendIR });
        dispatch({ type: ActionTypes.SET_STAGE, payload: 2 });
        addMessage('assistant', data.message?.content || '✅ IR 模型已生成，请在右侧面板检查和编辑，确认无误后执行静态检查。');
      } else {
        addMessage('system', `❌ IR 提取失败: ${data.error_detail || data.message?.content || '未知错误'}`);
      }
    } catch (err) {
      addMessage('system', `❌ 网络错误: ${err.message}。请检查 API 地址是否可访问。`);
    } finally {
      dispatch({ type: ActionTypes.SET_PROCESSING, payload: false });
    }
  }, [state.apiUrl, state.llmApiKey, state.llmModelName, state.isProcessing, addMessage, getAuthHeaders]);

  // ===== 2. 执行静态检查 (调用后端 API) =====
  const runStaticCheck = useCallback(async () => {
    if (state.isProcessing) return;

    // 演示模式
    if (state.isDemoMode) {
      dispatch({ type: ActionTypes.SET_PROCESSING, payload: true });
      await new Promise(r => setTimeout(r, 1500));
      const demoDefects = [
        { id:'def-d1',type:'warning',title:'位宽未指定: 计数输出信号',description:'信号 count 的位宽未在需求中明确说明',ignored:false,resolved:false,options:['位宽设为 8 位','位宽设为 16 位'] },
        { id:'def-d2',type:'warning',title:'未指定计数最大值',description:'用户未说明计数到多少回绕',ignored:false,resolved:false,options:['最大值 255 满量程回绕','自定义最大值'] },
      ];
      dispatch({ type: ActionTypes.SET_DEFECTS, payload: demoDefects });
      dispatch({ type: ActionTypes.SET_STAGE, payload: 3 });
      dispatch({ type: ActionTypes.SET_PROCESSING, payload: false });
      addMessage('system', '🔍 [演示] 静态检查发现 2 个警告。请查看下方缺陷卡片。');
      return;
    }

    // 快照当前 IR
    const apiUrl = state.apiUrl;
    const irSnapshot = {
      interfaceDefs: state.interfaceDefs,
      timingFSM: state.timingFSM,
      controlDataFlow: state.controlDataFlow,
      constraints: state.constraints,
      notes: state.notes,
      exceptionLogic: state.exceptionLogic,
      nlInput: state.nlInput,
    };

    dispatch({ type: ActionTypes.SET_PROCESSING, payload: true });

    let resultMsg, resultDefects, passed;
    try {
      const backendIR = frontendToBackendIR(irSnapshot);
      const res = await fetch(`${apiUrl}/static-check`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ir: backendIR }),
      });
      const data = await res.json();

      if (!res.ok) {
        resultMsg = '❌ 后端校验失败 (' + res.status + ')';
        resultDefects = [];
        passed = false;
      } else {
        resultDefects = backendDefectsToFrontend([...(data.fatals||[]), ...(data.warnings||[])]);
        passed = data.passed !== false;
        resultMsg = data.message?.content
          || (passed && resultDefects.length === 0 ? '✅ 静态检查全部通过！可以生成 RTL。'
            : passed ? '⚠️ 检查通过但有 ' + (data.warnings||[]).length + ' 个警告。'
            : '❌ ' + (data.fatals||[]).length + ' 个致命错误，' + (data.warnings||[]).length + ' 个警告。');
      }
    } catch (err) {
      resultMsg = '❌ 无法连接后端，请确认 python main.py 已启动。';
      resultDefects = [];
      passed = false;
    }

    // 一次性 dispatch 所有结果，避免中间态渲染
    dispatch({ type: ActionTypes.SET_DEFECTS, payload: resultDefects });
    dispatch({ type: ActionTypes.SET_STAGE, payload: 3 });
    dispatch({ type: ActionTypes.SET_PROCESSING, payload: false });
    addMessage('system', resultMsg);
  }, [state.isProcessing, state.apiUrl, state.interfaceDefs, state.timingFSM, state.controlDataFlow, state.constraints, state.notes, state.exceptionLogic, state.nlInput, addMessage]);

  // ===== 自动修复 IR (AI 根据缺陷修正) =====
  const autoFixIR = useCallback(async () => {
    if (state.isProcessing || state.defects.length === 0) return;
    const fatalOrWarnings = state.defects.filter(d => !d.ignored);
    if (fatalOrWarnings.length === 0) return;

    // 保存快照供撤销
    dispatch({ type: ActionTypes.SAVE_IR_SNAPSHOT, payload: {
      interfaceDefs: state.interfaceDefs,
      timingFSM: state.timingFSM,
      controlDataFlow: state.controlDataFlow,
      constraints: state.constraints,
      notes: state.notes,
      exceptionLogic: state.exceptionLogic,
      defects: state.defects,
    }});

    dispatch({ type: ActionTypes.SET_PROCESSING, payload: true });
    addMessage('system', '🤖 正在调用 AI 自动修复 IR...');

    try {
      const backendIR = frontendToBackendIR(state);
      const backendDefects = fatalOrWarnings.map(d => ({
        type: d.type, title: d.title, description: d.description,
        clarification_needed: d.clarificationQuestion || '',
        suggestions: d.options || [],
      }));

      const res = await fetch(`${state.apiUrl}/auto-fix`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          api_url: state.llmApiUrl, api_key: state.llmApiKey,
          model_name: state.llmModelName, ir: backendIR, defects: backendDefects,
        }),
      });
      const data = await res.json();

      if (data.status === 'success' && data.fixed_ir) {
        const frontendIR = backendToFrontendIR(data.fixed_ir);
        dispatch({ type: ActionTypes.SET_IR_DATA, payload: frontendIR });
        // 将缺陷标记为已修复，不清空
        const resolvedDefects = (state.defects || []).map(d =>
          fatalOrWarnings.some(fw => fw.id === d.id) ? { ...d, resolved: true } : d
        );
        dispatch({ type: ActionTypes.SET_DEFECTS, payload: resolvedDefects });

        // 生成修改摘要
        const oldIR = { interfaceDefs: state.interfaceDefs, timingFSM: state.timingFSM, controlDataFlow: state.controlDataFlow, constraints: state.constraints };
        const diffs = [];
        (frontendIR.interfaceDefs || []).forEach(ni => {
          const oi = (oldIR.interfaceDefs || []).find(o => o.id === ni.id);
          if (oi && oi.bitWidth !== ni.bitWidth) diffs.push(`${oi.signalName} 位宽: ${oi.bitWidth} → ${ni.bitWidth}`);
          else if (!oi) diffs.push(`新增信号 ${ni.signalName}`);
        });
        (frontendIR.constraints || []).forEach((ni, i) => {
          const oi = (oldIR.constraints || [])[i];
          if (oi && oi.resetValue !== ni.resetValue) diffs.push(`复位值: ${oi.resetValue} → ${ni.resetValue}`);
          if (oi && oi.edgeCase !== ni.edgeCase) diffs.push(`边界: ${oi.edgeCase} → ${ni.edgeCase}`);
        });
        const diffText = diffs.length > 0
          ? `✅ IR 已自动修复。修改内容：\n${diffs.map(d => `  • ${d}`).join('\n')}`
          : '✅ IR 已自动修复，但未检测到明显变更。';

        addMessage('assistant', diffText + '\n请检查修改无误后重新执行静态检查。');
      } else {
        addMessage('system', '❌ 自动修复失败: ' + (data.error_detail || data.message?.content || ''));
      }
    } catch (err) {
      addMessage('system', '❌ 自动修复网络错误: ' + (err.message || '').slice(0, 100));
    }
    dispatch({ type: ActionTypes.SET_PROCESSING, payload: false });
  }, [state.isProcessing, state.apiUrl, state.llmApiUrl, state.llmApiKey, state.llmModelName, state.defects, addMessage]);

  // 撤销自动修复
  const undoFix = useCallback(() => {
    dispatch({ type: ActionTypes.RESTORE_IR_SNAPSHOT });
    addMessage('system', '↩️ 已撤销，IR 和缺陷已恢复到修复前。');
  }, [addMessage]);

  // 跳转到 IR 编辑器
  const focusDefect = useCallback((defectId) => {
    dispatch({ type: 'SET_ACTIVE_TAB', payload: 'ir' });  // 切到 IR 标签页
    dispatch({ type: 'SET_FOCUS_DEFECT', payload: `${defectId}-${Date.now()}` });
  }, []);

  // ===== 3. 生成 RTL (SSE 流式) =====
  const generateRTL = useCallback(async () => {
    if (state.isProcessing || state.generateLocked) return;

    // 自动忽略所有未处理的警告
    const activeWarnings = (state.defects || []).filter(d => d.type === 'warning' && !d.ignored && !d.resolved);
    if (activeWarnings.length > 0) {
      const updated = state.defects.map(d =>
        activeWarnings.some(w => w.id === d.id) ? { ...d, ignored: true } : d
      );
      dispatch({ type: ActionTypes.SET_DEFECTS, payload: updated });
      addMessage('system', `⏭️ 已自动忽略 ${activeWarnings.length} 个警告，正在生成 RTL...`);
    }

    // 演示模式
    if (state.isDemoMode) {
      dispatch({ type: ActionTypes.SET_PROCESSING, payload: true });
      dispatch({ type: ActionTypes.SET_RTL_CODE, payload: '' });
      const demoCode = `module counter_8bit (\n  input  wire       clk,\n  input  wire       rst_n,\n  input  wire       enable,\n  input  wire       pause,\n  output reg  [7:0] count\n);\n\n  always_ff @(posedge clk or negedge rst_n) begin\n    if (!rst_n) count <= 8'h00;\n    else if (enable && !pause) count <= count + 8'h01;\n  end\nendmodule`;
      for (let i = 0; i < demoCode.length; i += 5) {
        dispatch({ type: ActionTypes.APPEND_RTL_CODE, payload: demoCode.slice(i, i + 5) });
        await new Promise(r => setTimeout(r, 20));
      }
      dispatch({ type: ActionTypes.SET_HAS_GENERATED_RTL, payload: true });
      dispatch({ type: ActionTypes.SET_STAGE, payload: 4 });
      dispatch({ type: ActionTypes.SET_PROCESSING, payload: false });
      addMessage('assistant', '🎉 [演示] RTL 代码已生成！请查看右侧代码预览。');
      return;
    }

    dispatch({ type: ActionTypes.SET_PROCESSING, payload: true });
    dispatch({ type: ActionTypes.SET_RTL_CODE, payload: '' }); // 清空旧代码
    dispatch({ type: ActionTypes.SET_STAGE, payload: 4 });
    addMessage('system', '⚡ 正在生成 RTL 代码...');

    try {
      const backendIR = frontendToBackendIR(state);

      const res = await fetch(`${state.apiUrl}/generate-rtl`, {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({
          api_url: state.llmApiUrl,
          api_key: state.llmApiKey,
          model_name: state.llmModelName,
          ir: backendIR,
          stream: true,
        }),
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        addMessage('system', `❌ RTL 生成失败: ${errData.error_detail || res.statusText}`);
        dispatch({ type: ActionTypes.SET_PROCESSING, payload: false });
        return;
      }

      // 读取 SSE 流
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });

        // 按行解析 SSE
        const lines = buffer.split('\n');
        buffer = lines.pop() || ''; // 保留未完成的行

        for (const line of lines) {
          if (line.startsWith('data: ')) {
            const jsonStr = line.slice(6);
            try {
              const chunk = JSON.parse(jsonStr);
              if (chunk.content) {
                dispatch({ type: ActionTypes.APPEND_RTL_CODE, payload: chunk.content });
              }
              if (chunk.done) {
                if (chunk.rtl_code) {
                  // 用完整代码替换流式拼接的结果
                  dispatch({ type: ActionTypes.SET_RTL_CODE, payload: chunk.rtl_code });
                }
                dispatch({ type: ActionTypes.SET_HAS_GENERATED_RTL, payload: true });
                addMessage('assistant', `🎉 RTL 代码已成功生成！模块: ${chunk.module_name || 'unknown'}，共 ${chunk.total_chars || '?'} 字符。请在右侧 "RTL 代码预览" 标签页查看。`);
              }
              if (chunk.error) {
                addMessage('system', `❌ 生成出错: ${chunk.error}`);
              }
            } catch (parseErr) {
              // 忽略无法解析的行
            }
          }
        }
      }
    } catch (err) {
      addMessage('system', `❌ 网络错误: ${err.message}`);
    } finally {
      dispatch({ type: ActionTypes.SET_PROCESSING, payload: false });
    }
  }, [state, addMessage, getAuthHeaders]);

  // ===== 缺陷 Actions =====
  const resolveDefect = useCallback((id) => {
    dispatch({ type: ActionTypes.RESOLVE_DEFECT, payload: id });
    addMessage('system', `✅ 缺陷 "${id}" 已澄清处理。`);
  }, [addMessage]);

  const ignoreDefect = useCallback((id) => {
    dispatch({ type: ActionTypes.IGNORE_DEFECT, payload: id });
  }, []);

  // ===== IR 编辑 Actions =====
  const updateInterface = useCallback((id, fields) => {
    // 直接通过 reducer 更新（需要添加 action）
    // 但之前没这个 action，我用一个通用方式
    dispatch({ type: 'UPDATE_INTERFACE', payload: { id, fields } });
  }, []);

  const updateTimingFSM = useCallback((id, fields) => {
    dispatch({ type: 'UPDATE_TIMING_FSM', payload: { id, fields } });
  }, []);

  const updateControlData = useCallback((id, fields) => {
    dispatch({ type: 'UPDATE_CONTROL_DATA', payload: { id, fields } });
  }, []);

  const updateConstraint = useCallback((id, fields) => {
    dispatch({ type: 'UPDATE_CONSTRAINT', payload: { id, fields } });
  }, []);

  const setNotes = useCallback((val) => {
    dispatch({ type: 'SET_NOTES', payload: val });
  }, []);

  const setExceptionLogic = useCallback((val) => {
    dispatch({ type: 'SET_EXCEPTION_LOGIC', payload: val });
  }, []);

  // ===== RTL Actions =====
  const setRtlCode = useCallback((code) => {
    dispatch({ type: ActionTypes.SET_RTL_CODE, payload: code });
  }, []);

  const value = {
    state,
    // 鉴权
    authenticate,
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
    // 仿真验证
    generateTB: async () => {
      if (!state.rtlCode || state.simRunning) return;
      dispatch({ type: 'SET_SIM_RUNNING', payload: true });
      addMessage('system', '🤖 正在生成 Testbench...');
      try {
        const backendIR = frontendToBackendIR(state);
        const res = await fetch(`${state.apiUrl}/generate-tb`, {
          method: 'POST', headers: getAuthHeaders(),
          body: JSON.stringify({ api_url: state.llmApiUrl, api_key: state.llmApiKey, model_name: state.llmModelName, ir: backendIR, rtl_code: state.rtlCode }),
        });
        const data = await res.json();
        if (data.status === 'success') {
          dispatch({ type: 'SET_TB_CODE', payload: data.tb_code || '' });
          addMessage('system', '✅ Testbench 已生成，点击"运行仿真"验证。');
        } else {
          addMessage('system', '❌ Testbench 生成失败: ' + (data.error_detail || ''));
        }
      } catch (e) { addMessage('system', '❌ 生成出错: ' + e.message); }
      dispatch({ type: 'SET_SIM_RUNNING', payload: false });
    },
    runSim: async () => {
      if (!state.tbCode || state.simRunning) return;
      dispatch({ type: 'SET_SIM_RUNNING', payload: true });
      addMessage('system', '⚡ 正在运行仿真...');
      try {
        const backendIR = frontendToBackendIR(state);
        const res = await fetch(`${state.apiUrl}/run-simulation`, {
          method: 'POST', headers: getAuthHeaders(),
          body: JSON.stringify({ api_url: state.llmApiUrl, api_key: state.llmApiKey, model_name: state.llmModelName, ir: backendIR, rtl_code: state.rtlCode, tb_code: state.tbCode }),
        });
        const data = await res.json();
        if (data.status === 'success') {
          dispatch({ type: 'SET_SIM_OUTPUT', payload: data.sim_output || '' });
          if (data.waveform) dispatch({ type: 'SET_WAVEFORM', payload: data.waveform });
          addMessage('system', '✅ 仿真完成！');
        } else {
          addMessage('system', '❌ 仿真失败: ' + (data.error_detail || ''));
        }
      } catch (e) { addMessage('system', '❌ 仿真出错: ' + e.message); }
      dispatch({ type: 'SET_SIM_RUNNING', payload: false });
    },
    runStaticCheck,
    autoFixIR,
    undoFix,
    undoResolve: (id) => dispatch({ type: ActionTypes.UNDO_RESOLVE, payload: id }),
    focusDefect,
    applyIRFix: (frontendIR) => dispatch({ type: ActionTypes.APPLY_IR_FIX, payload: frontendIR }),
    activeTab: state.activeTab,
    setActiveTab: (tab) => dispatch({ type: 'SET_ACTIVE_TAB', payload: tab }),
    showSettings: state.showSettings,
    openSettings: () => dispatch({ type: 'OPEN_SETTINGS' }),
    closeSettings: () => dispatch({ type: 'CLOSE_SETTINGS' }),
    isDemoMode: state.isDemoMode,
    startDemo: () => dispatch({ type: 'START_DEMO' }),
    _dispatch: dispatch,
  };

  return <NexusContext.Provider value={value}>{children}</NexusContext.Provider>;
}

export function useNexus() {
  const ctx = useContext(NexusContext);
  if (!ctx) throw new Error('useNexus 必须在 NexusProvider 内部使用');
  return ctx;
}

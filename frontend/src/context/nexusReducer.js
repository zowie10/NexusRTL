import { frontendToBackendIR, backendToFrontendIR } from '../data/irConverter.js';
import { buildIRChanges } from '../data/irChanges.js';
import { buildFixHistoryEntry, planLinkedUndo, revertEntriesOnIR } from '../data/irUndo.js';

const IR_MUTATIONS = new Set([
  'SET_IR_DATA', 'APPLY_IR_FIX', 'UPDATE_INTERFACE', 'UPDATE_TIMING_FSM',
  'UPDATE_CONTROL_DATA', 'UPDATE_CONSTRAINT', 'SET_NOTES', 'SET_EXCEPTION_LOGIC',
  'RESTORE_IR_SNAPSHOT', 'UNDO_IR_FIX', 'UNDO_ALL_IR_FIXES', 'REDO_IR_FIX', 'UNDO_RESOLVE', 'RESET_ALL', 'SET_MODULE_NAME', 'SET_FSM_DETAILS',
]);

export function resolveDesignModelConfig(state) {
  const selection = state.workspaceUI?.designModel || { providerId: state.activeProviderId, model: state.llmModelName };
  let provider = state.providers?.find(item => item.id === selection.providerId);
  let model = selection.model;
  // If session originally started with virtual 'server-default' and user later configured a BYOK provider,
  // seamlessly fall back to the active BYOK provider instead of failing.
  if (!provider && selection.providerId === 'server-default' && state.providers?.length) {
    provider = state.providers.find(item => item.id === state.activeProviderId) || state.providers[0];
    if (provider && !provider.models.includes(model)) {
      model = provider.selectedModel || provider.models[0] || '';
    }
  }
  if (!provider) throw new Error('硬件流程锁定的供应商不存在，请恢复该供应商或新建会话。');
  if (!provider.models.includes(model)) throw new Error(`硬件流程锁定的模型 ${model || '（未选择）'} 已移除，请恢复该模型或新建会话。`);
  if (!provider.apiUrl || !provider.apiKey) throw new Error('硬件流程供应商的 API 地址或密钥未配置，请在供应商管理中补全。');
  return { providerId: provider.id, llmApiUrl: provider.apiUrl, llmApiKey: provider.apiKey, llmModelName: model, llmApiProtocol: provider.apiProtocol || 'chat_completions' };
}

export const HARDWARE_MODEL_ENDPOINTS = new Set(['check-intent', 'nl-to-ir', 'nl-to-ir-split', 'nl-to-ir-phase2', 'auto-fix', 'analyze-fix', 'generate-rtl', 'generate-direct-rtl', 'generate-tb', 'run-simulation', 'repair-sim']);

export function hardwareRequestOptions(state, url, options) {
  if (!HARDWARE_MODEL_ENDPOINTS.has(String(url).split('?')[0].split('/').pop())) return options;
  const config = resolveDesignModelConfig(state);
  return { ...options, body: JSON.stringify({ ...JSON.parse(options.body), api_url: config.llmApiUrl, api_key: config.llmApiKey, model_name: config.llmModelName, api_protocol: config.llmApiProtocol }) };
}

/** Only an explicit successful check of the current revision unlocks generation. */
export function nexusReducer(state, action) {
  if (action.type === 'RESTORE_SESSION') return action.payload;
  if (action.type === 'LOCK_DESIGN_MODEL') {
    if (state.workspaceUI?.designModel) return state;
    return { ...state, workspaceUI: { ...state.workspaceUI, designModel: { providerId: action.payload.providerId, model: action.payload.model } } };
  }
  if (action.type === 'SET_WORKSPACE_UI') {
    const settings = { ...action.payload };
    delete settings.designModel;
    return { ...state, workspaceUI: { ...state.workspaceUI, ...settings } };
  }
  if (action.revision !== undefined && action.revision !== state.irRevision) return state;
  if (action.type === 'SET_CHECK_PENDING') {
    return { ...state, checkPending: true, currentStage: 3 };
  }
  if (action.type === 'SET_CHECK_ERROR') return { ...state, checkPending: false };
  if (action.type === 'SET_CHECK_RESULT') {
    const { revision, defects = [], passed } = action.payload;
    if (revision !== state.irRevision) return state;
    const valid = passed === true && !defects.some(d => d.type === 'fatal');
    return { ...state, defects, checkPending: false, checkEventId: action.eventId || state.checkEventId,
      checkStatus: valid ? 'passed' : 'failed', checkedRevision: valid ? revision : null, generateLocked: !valid,
      lastIRFix: state.lastIRFix?.revision === revision ? { ...state.lastIRFix, verified: valid } : state.lastIRFix,
      messages: (state.messages || []).map(m => m.kind === 'fix' && m.revision === revision ? { ...m, report: { ...m.report, verified: valid } } : m),
      showUndoBar: valid ? false : state.showUndoBar,
      irSnapshotBeforeFix: state.irSnapshotBeforeFix };
  }
  if (action.type === 'APPLY_IR_FIX' && !buildIRChanges(frontendToBackendIR(state), frontendToBackendIR(action.payload)).length) {
    const report = { changes: [], revision: state.irRevision, defectId: action.defectId || null };
    return { ...state, lastIRFix: report, messages: [...(state.messages || []).filter(m => m.id !== action.eventId), { id: action.eventId || `fix-${Date.now()}`, kind: 'fix', role: 'assistant', revision: state.irRevision, status: 'complete', report, content: 'AI 返回的 IR 没有实际变化' }] };
  }
  const next = reduceNexusState(state, action);
  const changed = IR_MUTATIONS.has(action.type) || ((action.type === 'SET_AUTH' || (action.type === 'SET_PROVIDERS' && action.payload.isAuthenticated)) && state.isDemoMode);
  if (changed && next !== state) {
    const preserveUndo = action.type === 'APPLY_IR_FIX' || action.type === 'UNDO_IR_FIX' || action.type === 'UNDO_ALL_IR_FIXES' || action.type === 'REDO_IR_FIX' || action.type === 'RESTORE_IR_SNAPSHOT';
    return { ...next, irRevision: (state.irRevision || 0) + 1, checkedRevision: null,
      checkStatus: 'unchecked', generateLocked: true, currentStage: Math.min(next.currentStage, 2),
      rtlCode: '', hasGeneratedRTL: false, tbCode: '', simOutput: '', waveformUrl: '', waveformData: null, checkPending: false,
      showUndoBar: action.type === 'APPLY_IR_FIX' || (preserveUndo && Boolean(next.irSnapshotBeforeFix)),
      irSnapshotBeforeFix: preserveUndo ? next.irSnapshotBeforeFix : null,
      messages: (next.messages || []).map(m => m.status === 'pending' || m.status === 'streaming' ? { ...m, status: 'stale', content: 'IR 已变更，此请求结果不再应用。' } : m) };
  }
  return { ...next, generateLocked: next.checkStatus !== 'passed' || next.checkedRevision !== next.irRevision
    || next.defects.some(d => d.type === 'fatal') };
}

export const ActionTypes = {
  // 鉴权
  SET_AUTH: 'SET_AUTH',
  CLEAR_LLM_CONFIG: 'CLEAR_LLM_CONFIG',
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
  UNIGNORE_DEFECT: 'UNIGNORE_DEFECT',

  // RTL
  SET_RTL_CODE: 'SET_RTL_CODE',
  APPEND_RTL_CODE: 'APPEND_RTL_CODE',
  SET_HAS_GENERATED_RTL: 'SET_HAS_GENERATED_RTL',

  // 锁定
  SET_GENERATE_LOCKED: 'SET_GENERATE_LOCKED',

  // 处理状态
  SET_PROCESSING: 'SET_PROCESSING',

  // 重置
  RESET_ALL: 'RESET_ALL',

  // 撤销 / 恢复撤回
  SAVE_IR_SNAPSHOT: 'SAVE_IR_SNAPSHOT',
  RESTORE_IR_SNAPSHOT: 'RESTORE_IR_SNAPSHOT',
  UNDO_IR_FIX: 'UNDO_IR_FIX',
  UNDO_ALL_IR_FIXES: 'UNDO_ALL_IR_FIXES',
  REDO_IR_FIX: 'REDO_IR_FIX',
  UNDO_RESOLVE: 'UNDO_RESOLVE',

  // 降级弹窗
  SET_DEGRADE_DIALOG: 'SET_DEGRADE_DIALOG',
  // 方式 B 保留端口
  SET_PENDING_PHASE2: 'SET_PENDING_PHASE2',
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
  compareRows(old.interfaceDefs, newIR.interfaceDefs, ['signalName','bitWidth','direction','cdc','signed']);
  compareRows(old.timingFSM, newIR.timingFSM, ['pipelineStages','stateTransition','condition']);
  compareRows(old.controlDataFlow, newIR.controlDataFlow, ['signalName','triggerCondition','logicExpr','name','expression','description']);
  compareRows(old.constraints, newIR.constraints, ['overflowHandling','resetValue','edgeCase']);

  // 比较 notes 和 exceptionLogic（字符串字段，用固定 key 标记）
  const oldNotes = String(old.notes ?? '');
  const newNotes = String(newIR.notes ?? '');
  console.log('[diff] old.notes:', JSON.stringify(oldNotes).slice(0, 200));
  console.log('[diff] new.notes:', JSON.stringify(newNotes).slice(0, 200));
  if (oldNotes !== newNotes) {
    diff['__notes__'] = { notes: [oldNotes, newNotes] };
  }
  if (String(old.exceptionLogic ?? '') !== String(newIR.exceptionLogic ?? '')) {
    diff['__exception__'] = { exceptionLogic: [String(old.exceptionLogic ?? ''), String(newIR.exceptionLogic ?? '')] };
  }

  return diff;
}

function reduceNexusState(state, action) {
  switch (action.type) {
    // 鉴权
    case 'SET_PROVIDERS':
      return { ...(state.isDemoMode && action.payload.isAuthenticated ? reduceNexusState(state, { type: 'SET_AUTH', payload: true }) : state), ...action.payload, showSettings: state.showSettings };
    case ActionTypes.CLEAR_LLM_CONFIG:
      return { ...state, providers: [], activeProviderId: null, isAuthenticated: false, llmApiKey: '', llmApiUrl: '', llmModelName: '', llmApiProtocol: 'chat_completions' };
    case ActionTypes.SET_AUTH:
      return {
        ...state,
        isAuthenticated: action.payload,
        showSettings: false,
        isDemoMode: false,
        backendIR: state.isDemoMode ? null : state.backendIR,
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
        llmApiProtocol: action.payload.llmApiProtocol || state.llmApiProtocol || 'chat_completions',
      };

    // 流水线
    case ActionTypes.SET_STAGE:
      return { ...state, currentStage: action.payload };

    // 对话
    case ActionTypes.SET_NL_INPUT:
      return { ...state, nlInput: action.payload };

    case ActionTypes.ADD_MESSAGE:
      return { ...state, messages: [...(state.messages || []), action.payload] };
    case 'UPDATE_MESSAGE':
      return { ...state, messages: (state.messages || []).map(m => m.id === action.id ? { ...m, ...action.payload } : m) };

    case ActionTypes.SET_CHAT_INPUT:
      return { ...state, chatInput: action.payload };

    // IR 完整替换
    case ActionTypes.SET_IR_DATA:
      return {
        ...state,
        backendIR: action.payload.backendIR || null,
        moduleName: action.payload.moduleName || action.payload.backendIR?.module_name || 'unnamed_module',
        fsmDetails: action.payload.fsmDetails || action.payload.backendIR?.timing_fsm || null,
        lastIRFix: null,
        irFixHistory: [],
        irRedoStack: [],
        interfaceDefs: action.payload.interfaceDefs,
        timingFSM: action.payload.timingFSM,
        controlDataFlow: action.payload.controlDataFlow || [
          ...(action.payload.triggerSources || []),
          ...(action.payload.dataPathLogic || []),
        ],
        constraints: action.payload.constraints,
        notes: action.payload.notes,
        exceptionLogic: action.payload.exceptionLogic,
      };

    case ActionTypes.APPLY_IR_FIX: {
      // 自动保存快照供撤销（含缺陷）
      const snapshot = {
        backendIR: state.backendIR,
        moduleName: state.moduleName,
        fsmDetails: state.fsmDetails,
        interfaceDefs: state.interfaceDefs,
        timingFSM: state.timingFSM,
        controlDataFlow: state.controlDataFlow,
        constraints: state.constraints,
        notes: state.notes,
        exceptionLogic: state.exceptionLogic,
        defects: state.defects,
      };
      const beforeBackendIR = frontendToBackendIR(state);
      const afterBackendIR = frontendToBackendIR(action.payload);
      const diff = _computeFieldDiff(state, action.payload);
      const changes = buildIRChanges(beforeBackendIR, afterBackendIR);
      console.log('[APPLY_IR_FIX] diff computed:', JSON.stringify(diff));
      const nextRevision = (state.irRevision || 0) + 1;
      const defectIds = action.meta?.defectIds || (action.defectId ? [action.defectId] : []);
      const targetTitle = action.meta?.targetTitle || '';
      const fixReport = {
        changes,
        defectId: action.defectId || null,
        defectIds,
        targetTitle,
        appliedSolution: action.meta?.appliedSolution || '',
        solutionByDefectId: action.meta?.solutionByDefectId || null,
        revision: nextRevision,
        undone: false,
      };
      const historyEntry = buildFixHistoryEntry({
        beforeIR: beforeBackendIR,
        afterIR: afterBackendIR,
        beforeSnapshot: snapshot,
        revision: nextRevision,
        eventId: action.eventId || null,
        defectIds,
        targetTitle,
        changes,
      });
      const nextHistory = [...(state.irFixHistory || []), historyEntry].slice(-30);
      return {
        ...state,
        backendIR: action.payload.backendIR || null,
        moduleName: action.payload.moduleName || action.payload.backendIR?.module_name || 'unnamed_module',
        fsmDetails: action.payload.fsmDetails || action.payload.backendIR?.timing_fsm || null,
        interfaceDefs: action.payload.interfaceDefs,
        timingFSM: action.payload.timingFSM,
        controlDataFlow: action.payload.controlDataFlow || [...(action.payload.triggerSources || []), ...(action.payload.dataPathLogic || [])],
        constraints: action.payload.constraints,
        notes: action.payload.notes,
        exceptionLogic: action.payload.exceptionLogic,
        highlightedCells: diff,
        lastIRFix: fixReport,
        irFixHistory: nextHistory,
        irRedoStack: [],
        messages: [...(state.messages || []).filter(m => m.id !== action.eventId), { id: action.eventId || `fix-${Date.now()}`, kind: 'fix', role: 'assistant', status: 'complete', revision: nextRevision,
          content: 'IR 修复完成', report: fixReport }],
        irSnapshotBeforeFix: snapshot,
        showUndoBar: true,
      };
    }

    case 'SET_MODULE_NAME':
      return { ...state, moduleName: action.payload };
    case 'SET_FSM_DETAILS':
      return { ...state, fsmDetails: action.payload };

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

    case ActionTypes.UNIGNORE_DEFECT: {
      const updated = state.defects.map(d =>
        d.id === action.payload && d.type === 'warning' ? { ...d, ignored: false } : d
      );
      return { ...state, defects: updated };
    }

    // RTL
    case ActionTypes.SET_RTL_CODE:
      return { ...state, rtlCode: action.payload, hasGeneratedRTL: false, tbCode: '', simOutput: '', waveformUrl: '', waveformData: null };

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
    case 'SET_WAVEFORM_DATA':
      return { ...state, waveformData: action.payload };

    // 锁定
    case ActionTypes.SET_GENERATE_LOCKED:
      return { ...state, generateLocked: action.payload };

    // 处理状态
    case ActionTypes.SET_PROCESSING:
      return { ...state, isProcessing: action.payload };

    // 撤销快照
    case ActionTypes.SAVE_IR_SNAPSHOT:
      return { ...state, irSnapshotBeforeFix: action.payload, showUndoBar: true };
    case ActionTypes.UNDO_IR_FIX:
    case ActionTypes.RESTORE_IR_SNAPSHOT: {
      if (state.hasGeneratedRTL || state.rtlCode) return state;
      const history = state.irFixHistory || [];
      const activeHistory = history.filter(e => e && !e.undone);
      const targetRevision = action.type === ActionTypes.UNDO_IR_FIX
        ? (action.targetRevision ?? action.revision)
        : activeHistory.at(-1)?.revision;

      // Multi-step surgical undo with transitive dependency rollback
      if (targetRevision !== undefined && activeHistory.length > 0) {
        const plan = planLinkedUndo(history, targetRevision);
        if (!plan.entries.length) return state;
        const undoneSet = new Set(plan.revisions);
        const remainingActive = activeHistory.filter(e => !undoneSet.has(e.revision));
        const earliest = plan.entries[0];
        const latestAffected = plan.entries.at(-1);
        const currentBackendIR = frontendToBackendIR(state);
        const isPureTail = !remainingActive.some(e => e.revision > earliest.revision)
          && JSON.stringify(currentBackendIR) === JSON.stringify(latestAffected.afterIR);

        let restoredIRFields;
        if (isPureTail && earliest.beforeSnapshot) {
          restoredIRFields = {
            backendIR: earliest.beforeSnapshot.backendIR || null,
            moduleName: earliest.beforeSnapshot.moduleName,
            fsmDetails: earliest.beforeSnapshot.fsmDetails,
            interfaceDefs: earliest.beforeSnapshot.interfaceDefs,
            timingFSM: earliest.beforeSnapshot.timingFSM,
            controlDataFlow: earliest.beforeSnapshot.controlDataFlow,
            constraints: earliest.beforeSnapshot.constraints,
            notes: earliest.beforeSnapshot.notes,
            exceptionLogic: earliest.beforeSnapshot.exceptionLogic,
          };
        } else {
          const revertedBackend = revertEntriesOnIR(currentBackendIR, plan.entries, remainingActive);
          const revertedFrontend = backendToFrontendIR(revertedBackend);
          restoredIRFields = {
            backendIR: revertedFrontend.backendIR || revertedBackend,
            moduleName: revertedFrontend.moduleName || revertedBackend.module_name || 'unnamed_module',
            fsmDetails: revertedFrontend.fsmDetails || revertedBackend.timing_fsm || null,
            interfaceDefs: revertedFrontend.interfaceDefs,
            timingFSM: revertedFrontend.timingFSM,
            controlDataFlow: revertedFrontend.controlDataFlow || [...(revertedFrontend.triggerSources || []), ...(revertedFrontend.dataPathLogic || [])],
            constraints: revertedFrontend.constraints,
            notes: revertedFrontend.notes,
            exceptionLogic: revertedFrontend.exceptionLogic,
          };
        }

        const restoredDefects = (isPureTail && earliest.beforeSnapshot?.defects)
          ? earliest.beforeSnapshot.defects
          : state.defects;
        const hasFatal = (restoredDefects || []).some(d => d.type === 'fatal' && !d.ignored && !d.resolved);
        const nextHistory = history.map(e => undoneSet.has(e.revision) ? { ...e, undone: true } : e);
        const nextMessages = (state.messages || []).map(m =>
          m.kind === 'fix' && undoneSet.has(m.revision)
            ? { ...m, report: { ...m.report, undone: true } }
            : m
        );
        const nextLatestActive = remainingActive.at(-1) || null;
        const nextLastIRFix = state.lastIRFix && undoneSet.has(state.lastIRFix.revision)
          ? { ...state.lastIRFix, undone: true }
          : state.lastIRFix;

        const preUndoSnapshot = {
          backendIR: state.backendIR,
          moduleName: state.moduleName,
          fsmDetails: state.fsmDetails,
          interfaceDefs: state.interfaceDefs,
          timingFSM: state.timingFSM,
          controlDataFlow: state.controlDataFlow,
          constraints: state.constraints,
          notes: state.notes,
          exceptionLogic: state.exceptionLogic,
          defects: state.defects,
        };
        const nextRedoStack = [
          ...(state.irRedoStack || []),
          {
            snapshot: preUndoSnapshot,
            undoneRevisions: plan.revisions,
            titles: plan.titles,
          },
        ].slice(-15);

        return {
          ...state,
          ...restoredIRFields,
          defects: restoredDefects,
          irFixHistory: nextHistory,
          irRedoStack: nextRedoStack,
          lastIRFix: nextLastIRFix,
          messages: nextMessages,
          highlightedCells: {},
          generateLocked: hasFatal,
          irSnapshotBeforeFix: nextLatestActive?.beforeSnapshot || null,
          showUndoBar: Boolean(nextLatestActive),
        };
      }

      // Legacy fallback when irFixHistory is empty
      if (!state.irSnapshotBeforeFix) return state;
      const restoredDefects = state.irSnapshotBeforeFix.defects || state.defects;
      const hasFatal = restoredDefects.some(d => d.type === 'fatal' && !d.ignored && !d.resolved);
      const legacyRedoEntry = {
        snapshot: {
          backendIR: state.backendIR,
          moduleName: state.moduleName,
          fsmDetails: state.fsmDetails,
          interfaceDefs: state.interfaceDefs,
          timingFSM: state.timingFSM,
          controlDataFlow: state.controlDataFlow,
          constraints: state.constraints,
          notes: state.notes,
          exceptionLogic: state.exceptionLogic,
          defects: state.defects,
        },
        undoneRevisions: state.lastIRFix?.revision ? [state.lastIRFix.revision] : [],
        titles: state.lastIRFix?.targetTitle ? [state.lastIRFix.targetTitle] : [],
      };
      return {
        ...state,
        backendIR: state.irSnapshotBeforeFix.backendIR || null,
        moduleName: state.irSnapshotBeforeFix.moduleName,
        fsmDetails: state.irSnapshotBeforeFix.fsmDetails,
        lastIRFix: state.lastIRFix ? { ...state.lastIRFix, undone: true } : null,
        irRedoStack: [...(state.irRedoStack || []), legacyRedoEntry].slice(-15),
        messages: (state.messages || []).map(m => m.kind === 'fix' && m.revision === state.lastIRFix?.revision ? { ...m, report: { ...m.report, undone: true } } : m),
        interfaceDefs: state.irSnapshotBeforeFix.interfaceDefs,
        timingFSM: state.irSnapshotBeforeFix.timingFSM,
        controlDataFlow: state.irSnapshotBeforeFix.controlDataFlow,
        constraints: state.irSnapshotBeforeFix.constraints,
        notes: state.irSnapshotBeforeFix.notes,
        exceptionLogic: state.irSnapshotBeforeFix.exceptionLogic,
        defects: restoredDefects,
        highlightedCells: {},
        generateLocked: hasFatal,
        irSnapshotBeforeFix: null,
        showUndoBar: false,
      };
    }

    case ActionTypes.UNDO_ALL_IR_FIXES: {
      if (state.hasGeneratedRTL || state.rtlCode) return state;
      const history = state.irFixHistory || [];
      const activeHistory = history.filter(e => e && !e.undone);
      if (!activeHistory.length) {
        if (!state.irSnapshotBeforeFix) return state;
        return reduceNexusState(state, { type: ActionTypes.RESTORE_IR_SNAPSHOT });
      }
      const earliest = activeHistory[0];
      const snap = earliest.beforeSnapshot;
      if (!snap) return state;
      const undoneRevisions = activeHistory.map(e => e.revision);
      const undoneSet = new Set(undoneRevisions);
      const nextHistory = history.map(e => undoneSet.has(e.revision) ? { ...e, undone: true } : e);
      const nextMessages = (state.messages || []).map(m =>
        m.kind === 'fix' && undoneSet.has(m.revision)
          ? { ...m, report: { ...m.report, undone: true } }
          : m
      );
      const preUndoSnapshot = {
        backendIR: state.backendIR,
        moduleName: state.moduleName,
        fsmDetails: state.fsmDetails,
        interfaceDefs: state.interfaceDefs,
        timingFSM: state.timingFSM,
        controlDataFlow: state.controlDataFlow,
        constraints: state.constraints,
        notes: state.notes,
        exceptionLogic: state.exceptionLogic,
        defects: state.defects,
      };
      const nextRedoStack = [
        ...(state.irRedoStack || []),
        {
          snapshot: preUndoSnapshot,
          undoneRevisions,
          titles: activeHistory.map(e => e.targetTitle).filter(Boolean),
        },
      ].slice(-15);
      const restoredDefects = snap.defects || state.defects;
      const hasFatal = (restoredDefects || []).some(d => d.type === 'fatal' && !d.ignored && !d.resolved);
      const nextLastIRFix = state.lastIRFix && undoneSet.has(state.lastIRFix.revision)
        ? { ...state.lastIRFix, undone: true }
        : state.lastIRFix;
      return {
        ...state,
        backendIR: snap.backendIR || null,
        moduleName: snap.moduleName,
        fsmDetails: snap.fsmDetails,
        interfaceDefs: snap.interfaceDefs,
        timingFSM: snap.timingFSM,
        controlDataFlow: snap.controlDataFlow,
        constraints: snap.constraints,
        notes: snap.notes,
        exceptionLogic: snap.exceptionLogic,
        defects: restoredDefects,
        irFixHistory: nextHistory,
        irRedoStack: nextRedoStack,
        lastIRFix: nextLastIRFix,
        messages: nextMessages,
        highlightedCells: {},
        generateLocked: hasFatal,
        irSnapshotBeforeFix: null,
        showUndoBar: false,
      };
    }

    case ActionTypes.REDO_IR_FIX: {
      if (state.hasGeneratedRTL || state.rtlCode) return state;
      const stack = state.irRedoStack || [];
      if (!stack.length) return state;
      const top = stack[stack.length - 1];
      const nextRedoStack = stack.slice(0, -1);
      const redoSet = new Set(top.undoneRevisions || []);
      const snap = top.snapshot;
      const nextHistory = (state.irFixHistory || []).map(e =>
        redoSet.has(e.revision) ? { ...e, undone: false } : e
      );
      const nextMessages = (state.messages || []).map(m =>
        m.kind === 'fix' && redoSet.has(m.revision)
          ? { ...m, report: { ...m.report, undone: false } }
          : m
      );
      const activeHistory = nextHistory.filter(e => e && !e.undone);
      const newestActive = activeHistory.at(-1) || null;
      const nextLastIRFix = state.lastIRFix && redoSet.has(state.lastIRFix.revision)
        ? { ...state.lastIRFix, undone: false }
        : state.lastIRFix;
      const restoredDefects = snap.defects || state.defects;
      const hasFatal = (restoredDefects || []).some(d => d.type === 'fatal' && !d.ignored && !d.resolved);

      return {
        ...state,
        backendIR: snap.backendIR || null,
        moduleName: snap.moduleName,
        fsmDetails: snap.fsmDetails,
        interfaceDefs: snap.interfaceDefs,
        timingFSM: snap.timingFSM,
        controlDataFlow: snap.controlDataFlow,
        constraints: snap.constraints,
        notes: snap.notes,
        exceptionLogic: snap.exceptionLogic,
        defects: restoredDefects,
        irFixHistory: nextHistory,
        irRedoStack: nextRedoStack,
        lastIRFix: nextLastIRFix,
        messages: nextMessages,
        highlightedCells: {},
        generateLocked: hasFatal,
        irSnapshotBeforeFix: newestActive?.beforeSnapshot || null,
        showUndoBar: Boolean(newestActive),
      };
    }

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
        backendIR: restore.backendIR ?? state.backendIR,
        moduleName: restore.moduleName ?? restore.backendIR?.module_name ?? state.moduleName,
        fsmDetails: restore.fsmDetails ?? restore.backendIR?.timing_fsm ?? state.fsmDetails,
        lastIRFix: state.lastIRFix ? { ...state.lastIRFix, undone: true } : null,
        messages: (state.messages || []).map(m => m.kind === 'fix' && m.revision === state.lastIRFix?.revision ? { ...m, report: { ...m.report, undone: true } } : m),
        generateLocked: hasFatal,
        interfaceDefs: restore.interfaceDefs || state.interfaceDefs,
        timingFSM: restore.timingFSM || state.timingFSM,
        controlDataFlow: restore.controlDataFlow || state.controlDataFlow,
        constraints: restore.constraints || state.constraints,
        notes: restore.notes ?? state.notes,
        exceptionLogic: restore.exceptionLogic ?? state.exceptionLogic,
        highlightedCells: {},
        irSnapshotBeforeFix: null,
        showUndoBar: false,
      };
    }

    case 'SET_FOCUS_DEFECT':
      return { ...state, focusDefectId: action.payload };

    case ActionTypes.SET_DEGRADE_DIALOG:
      return { ...state, degradeDialog: action.payload };

    case ActionTypes.SET_PENDING_PHASE2:
      return { ...state, pendingPhase2: action.payload };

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

    case 'RESET_ALL':
      console.log('[Reducer] RESET_ALL executing');
      return {
        ...state,
        currentStage: 1,
        nlInput: '',
        backendIR: null,
        moduleName: 'unnamed_module',
        fsmDetails: null,
        lastIRFix: null,
        irFixHistory: [],
        irRedoStack: [],
        interfaceDefs: [],
        timingFSM: [],
        controlDataFlow: [],
        constraints: [],
        notes: '',
        exceptionLogic: '',
        defects: [],
        rtlCode: '',
        hasGeneratedRTL: false,
        tbCode: '',
        simOutput: '',
        waveformUrl: '',
        waveformData: null,
        highlightedCells: {},
        showUndoBar: false,
        generateLocked: false,
      };

    default:
      return state;
  }
}


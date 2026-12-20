import test from 'node:test';
import assert from 'node:assert/strict';
import { nexusReducer, ActionTypes, resolveDesignModelConfig } from '../src/context/nexusReducer.js';
import { backendToFrontendIR } from '../src/data/irConverter.js';
import { updateWorkspacePrefs, getWorkspacePrefs, resetWorkspacePrefs } from '../src/lib/workspacePrefs.js';

function makeBaseIR(resetBehavior = 'unspecified', width = 8) {
  return {
    module_name: 'counter_demo',
    interface_def: [
      { name: 'clk', direction: 'input', width: 1, clock_domain: 'clk', signed: false },
      { name: 'cnt', direction: 'output', width, clock_domain: 'clk', signed: false },
    ],
    timing_fsm: {
      is_fsm: false,
      clock_signal: 'clk',
      clock_edge: 'posedge',
      reset_signal: resetBehavior === 'unspecified' ? '' : 'rst_n',
      reset_behavior: resetBehavior,
      pipeline_stages: 0,
      fsm_states: [],
      fsm_transitions: [],
    },
    control_data_flow: { trigger_sources: [], data_path_logic: [] },
    constraints: { overflow_handling: 'wrap', reset_value: '0', edge_cases: '' },
    notes: '',
    exception_logic: '',
  };
}

function makeInitialState() {
  const ir0 = makeBaseIR('unspecified', 8);
  const fe0 = backendToFrontendIR(ir0);
  return {
    irRevision: 1,
    checkedRevision: 1,
    checkStatus: 'failed',
    generateLocked: true,
    currentStage: 2,
    backendIR: ir0,
    moduleName: fe0.moduleName,
    fsmDetails: fe0.fsmDetails,
    interfaceDefs: fe0.interfaceDefs,
    timingFSM: fe0.timingFSM,
    controlDataFlow: fe0.controlDataFlow,
    constraints: fe0.constraints,
    notes: '',
    exceptionLogic: '',
    defects: [
      { id: 'def-reset', type: 'warning', title: '时序逻辑缺少复位定义', ignored: false, resolved: false },
      { id: 'def-width', type: 'warning', title: '输出位宽建议调整', ignored: false, resolved: false },
    ],
    messages: [],
    irFixHistory: [],
    irRedoStack: [],
    lastIRFix: null,
    irSnapshotBeforeFix: null,
    showUndoBar: false,
    rtlCode: '',
    hasGeneratedRTL: false,
    highlightedCells: {},
  };
}

test('undo then re-repair succeeds cleanly and undo-all restores pre-repair IR with redo support', () => {
  let s = makeInitialState();

  // Fix 1: add async_active_low reset
  const ir1 = makeBaseIR('async_active_low', 8);
  s = nexusReducer(s, {
    type: ActionTypes.APPLY_IR_FIX,
    payload: backendToFrontendIR(ir1),
    defectId: 'def-reset',
    revision: s.irRevision,
    eventId: 'evt-1',
    meta: { defectIds: ['def-reset'], targetTitle: '时序逻辑缺少复位定义' },
  });
  assert.equal(s.fsmDetails.reset_behavior, 'async_active_low');
  const revAfterFix1 = s.irRevision;

  // Undo Fix 1
  s = nexusReducer(s, { type: ActionTypes.UNDO_IR_FIX, targetRevision: revAfterFix1 });
  assert.equal(s.fsmDetails.reset_behavior, 'unspecified');
  assert.equal(s.irRedoStack.length, 1);

  // Re-repair Fix 1 right after undo (must succeed!)
  s = nexusReducer(s, {
    type: ActionTypes.APPLY_IR_FIX,
    payload: backendToFrontendIR(ir1),
    defectId: 'def-reset',
    revision: s.irRevision,
    eventId: 'evt-2',
    meta: { defectIds: ['def-reset'], targetTitle: '时序逻辑缺少复位定义' },
  });
  assert.equal(s.fsmDetails.reset_behavior, 'async_active_low');

  // Fix 2: widen cnt to 16 bits
  const ir2 = makeBaseIR('async_active_low', 16);
  s = nexusReducer(s, {
    type: ActionTypes.APPLY_IR_FIX,
    payload: backendToFrontendIR(ir2),
    defectId: 'def-width',
    revision: s.irRevision,
    eventId: 'evt-3',
    meta: { defectIds: ['def-width'], targetTitle: '输出位宽建议调整' },
  });
  assert.equal(s.interfaceDefs.find(i => i.signalName === 'cnt').bitWidth, '16');

  // One-click Undo All restores IR to pre-Fix1 state
  s = nexusReducer(s, { type: ActionTypes.UNDO_ALL_IR_FIXES });
  assert.equal(s.fsmDetails.reset_behavior, 'unspecified');
  assert.equal(s.interfaceDefs.find(i => i.signalName === 'cnt').bitWidth, '8');
  assert.equal(s.irFixHistory.filter(e => !e.undone).length, 0);

  // Redo restores both fixes
  s = nexusReducer(s, { type: ActionTypes.REDO_IR_FIX });
  assert.equal(s.fsmDetails.reset_behavior, 'async_active_low');
  assert.equal(s.interfaceDefs.find(i => i.signalName === 'cnt').bitWidth, '16');
});

test('undo and redo are strictly locked after RTL is generated', () => {
  let s = makeInitialState();
  const ir1 = makeBaseIR('async_active_low', 8);
  s = nexusReducer(s, {
    type: ActionTypes.APPLY_IR_FIX,
    payload: backendToFrontendIR(ir1),
    defectId: 'def-reset',
    revision: s.irRevision,
    eventId: 'evt-1',
    meta: { defectIds: ['def-reset'], targetTitle: '时序逻辑缺少复位定义' },
  });
  const revFix1 = s.irRevision;
  const generated = { ...s, hasGeneratedRTL: true, rtlCode: 'module counter_demo; endmodule' };

  const afterSingleUndo = nexusReducer(generated, { type: ActionTypes.UNDO_IR_FIX, targetRevision: revFix1 });
  assert.equal(afterSingleUndo.irRevision, generated.irRevision);
  assert.equal(afterSingleUndo.fsmDetails.reset_behavior, 'async_active_low');

  const afterUndoAll = nexusReducer(generated, { type: ActionTypes.UNDO_ALL_IR_FIXES });
  assert.equal(afterUndoAll.irRevision, generated.irRevision);
  assert.equal(afterUndoAll.fsmDetails.reset_behavior, 'async_active_low');

  const afterRestore = nexusReducer(generated, { type: ActionTypes.RESTORE_IR_SNAPSHOT });
  assert.equal(afterRestore.irRevision, generated.irRevision);
  assert.equal(afterRestore.fsmDetails.reset_behavior, 'async_active_low');
});

test('resolveDesignModelConfig falls back from virtual server-default to newly added BYOK provider', () => {
  const cfg = resolveDesignModelConfig({
    workspaceUI: { designModel: { providerId: 'server-default', model: 'deepseek-chat' } },
    activeProviderId: 'byok-1',
    llmModelName: 'deepseek-chat',
    providers: [
      { id: 'byok-1', apiUrl: 'https://api.deepseek.com/v1', apiKey: 'sk-user', models: ['deepseek-chat'], selectedModel: 'deepseek-chat', apiProtocol: 'chat_completions' },
    ],
  });
  assert.equal(cfg.providerId, 'byok-1');
  assert.equal(cfg.llmApiKey, 'sk-user');
});

test('workspacePrefs supports waveformRadix and preferredSimulator', () => {
  resetWorkspacePrefs();
  assert.equal(getWorkspacePrefs().preferredSimulator, 'auto');
  assert.equal(getWorkspacePrefs().waveformRadix, 'hex');
  updateWorkspacePrefs({ waveformRadix: 'bin', preferredSimulator: 'iverilog' });
  assert.equal(getWorkspacePrefs().waveformRadix, 'bin');
  assert.equal(getWorkspacePrefs().preferredSimulator, 'iverilog');
  resetWorkspacePrefs();
});

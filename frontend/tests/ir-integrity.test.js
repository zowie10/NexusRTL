import test from 'node:test';
import assert from 'node:assert/strict';
import { backendToFrontendIR, frontendToBackendIR } from '../src/data/irConverter.js';
import { nexusReducer } from '../src/context/nexusReducer.js';

const ir = {
  module_name: 'signed_acc',
  interface_def: [
    { name: 'data', width: 16, direction: 'input', signed: true, source_type: 'explicit', description: 'operand', cdc_flag: true, cdc_sync_mechanism: null },
    { name: 'result', width: 16, direction: 'output', signed: true, source_type: 'derived' },
  ],
  timing_fsm: { clock_name: 'sys_clk', reset_name: 'reset', pipeline_stages: 3, fsm_states: [], fsm_transitions: [] },
  control_data_flow: {
    trigger_sources: [{ signal_name: 'result', trigger_condition: 'posedge sys_clk', source_signals: ['data'], logic_description: 'acc', source_type: 'derived' }],
    data_path_logic: [{ name: 'acc', expression: 'acc + data', description: 'accumulator', source_type: 'derived' }],
  },
  constraints: { reset_behavior: 'sync_active_high', reset_value: '0', overflow_handling: 'saturate', clock_frequency_mhz: 100,
    max_latency_cycles: 3, arithmetic_type: 'signed', additional_constraints: ['first; still first', 'second'] },
  behavior_summary: { arithmetic_type: 'signed', stateful: true }, notes: 'explicit requirements', exception_logic: 'saturate',
};
const initial = () => ({ ...backendToFrontendIR(ir), irRevision: 0, checkedRevision: null, checkStatus: 'unchecked',
  generateLocked: true, defects: [], currentStage: 2, rtlCode: '', messages: [] });
const check = (state, passed = true, defects = []) => nexusReducer(state,
  { type: 'SET_CHECK_RESULT', payload: { revision: state.irRevision, passed, defects } });

test('LLM protocol follows local configuration and survives design reset', () => {
  const config = { llmApiUrl: 'https://example.invalid/v1', llmApiKey: 'synthetic', llmModelName: 'model', llmApiProtocol: 'messages' };
  const configured = nexusReducer(initial(), { type: 'SET_LLM_CONFIG', payload: config });
  assert.equal(configured.llmApiProtocol, 'messages');
  const reset = nexusReducer(configured, { type: 'RESET_ALL' });
  for (const [key, value] of Object.entries(config)) assert.equal(reset[key], value);
  const cleared = nexusReducer(reset, { type: 'CLEAR_LLM_CONFIG' });
  assert.equal(cleared.llmApiProtocol, 'chat_completions');
  assert.equal(cleared.llmApiKey, '');
});

test('canonical IR survives display, serialization and submission unchanged', () => {
  const view = JSON.parse(JSON.stringify(backendToFrontendIR(ir)));
  assert.deepEqual(frontendToBackendIR(view), ir);
  assert.deepEqual(frontendToBackendIR({ ...view, nlInput: '中文需求不能成为模块名' }), ir);
});
test('all overflow modes and missing CDC mechanism survive round-trip', () => {
  for (const mode of ['saturate', 'wrap', 'carry_out', 'trap', 'unspecified']) {
    const sample = structuredClone(ir); sample.constraints.overflow_handling = mode;
    assert.deepEqual(frontendToBackendIR(backendToFrontendIR(sample)), sample);
  }
});
test('editing one field preserves hidden metadata and other requirements', () => {
  const view = backendToFrontendIR(ir);
  view.interfaceDefs[0].bitWidth = '32';
  view.controlDataFlow[0].logicExpr = 'acc[15:0]';
  const expected = structuredClone(ir);
  expected.interface_def[0].width = 32;
  expected.control_data_flow.trigger_sources[0].logic_description = 'acc[15:0]';
  assert.deepEqual(frontendToBackendIR(view), expected);
  assert.equal(ir.interface_def[0].width, 16);
});
test('transition edit preserves disconnected states and source metadata', () => {
  const sample = structuredClone(ir);
  sample.timing_fsm.fsm_states = ['IDLE', 'DONE', 'UNREACHABLE'].map(name => ({ name, description: name, source_type: 'explicit' }));
  sample.timing_fsm.fsm_transitions = [{ from_state: 'IDLE', to_state: 'DONE', condition: 'data != 0' }];
  const view = backendToFrontendIR(sample);
  assert.deepEqual(frontendToBackendIR(view), sample);
  view.timingFSM[0].condition = 'data == 1';
  const result = frontendToBackendIR(view);
  assert.deepEqual(result.timing_fsm.fsm_states, sample.timing_fsm.fsm_states);
  assert.equal(result.timing_fsm.fsm_transitions[0].condition, 'data == 1');
});
test('invalid edits are not silently normalized into valid requirements', () => {
  const view = backendToFrontendIR(ir);
  view.constraints[0].overflowHandling = 'typo';
  assert.equal(frontendToBackendIR(view).constraints.overflow_handling, 'typo');
});
test('only explicit successful check unlocks current IR', () => {
  let state = initial();
  assert.equal(nexusReducer(state, { type: 'SET_DEFECTS', payload: [] }).generateLocked, true);
  assert.equal(check(state, false).generateLocked, true);
  assert.equal(nexusReducer(state, { type: 'SET_CHECK_RESULT', payload: { revision: 0 } }).generateLocked, true);
  state = check(state);
  assert.equal(state.generateLocked, false);
  state = nexusReducer(state, { type: 'UPDATE_INTERFACE', payload: { id: 'if-1', fields: { bitWidth: '32' } } });
  assert.equal(state.generateLocked, true);
  assert.equal(state.checkStatus, 'unchecked');
  assert.equal(state.irRevision, 1);
});
test('stale check, resolved Fatal and manual unlock cannot bypass checking', () => {
  let state = initial();
  state = nexusReducer(state, { type: 'SET_NOTES', payload: 'changed' });
  state = nexusReducer(state, { type: 'SET_CHECK_RESULT', payload: { revision: 0, passed: true, defects: [] } });
  assert.equal(state.generateLocked, true);
  state = check(state, false, [{ id: 'fatal', type: 'fatal' }]);
  state = nexusReducer(state, { type: 'RESOLVE_DEFECT', payload: 'fatal' });
  state = nexusReducer(state, { type: 'SET_GENERATE_LOCKED', payload: false });
  assert.equal(state.generateLocked, true);
});
test('repair and undo preserve canonical IR and require fresh checks', () => {
  let state = check(initial());
  const fixed = structuredClone(ir); fixed.constraints.overflow_handling = 'trap';
  state = nexusReducer(state, { type: 'APPLY_IR_FIX', payload: backendToFrontendIR(fixed) });
  assert.deepEqual(frontendToBackendIR(state), fixed);
  assert.equal(state.controlDataFlow.length, 2);
  assert.equal(state.generateLocked, true);
  state = nexusReducer(state, { type: 'RESTORE_IR_SNAPSHOT' });
  assert.deepEqual(frontendToBackendIR(state), ir);
  assert.equal(state.generateLocked, true);
});
test('new IR and reset cannot retain previous successful verdict or artifacts', () => {
  let state = { ...check(initial()), rtlCode: 'old RTL', tbCode: 'old TB', simOutput: 'old PASS' };
  state = nexusReducer(state, { type: 'SET_IR_DATA', payload: backendToFrontendIR(ir) });
  assert.equal(state.generateLocked, true);
  assert.equal(state.rtlCode, '');
  assert.equal(state.tbCode, '');
  assert.equal(state.simOutput, '');
  state = nexusReducer(state, { type: 'RESET_ALL' });
  assert.equal(state.backendIR, null);
  assert.equal(state.generateLocked, true);
});

test('late generation output cannot attach to a changed IR', () => {
  let state = check(initial());
  state = nexusReducer(state, { type: 'SET_NOTES', payload: 'new requirements' });
  for (const type of ['SET_RTL_CODE', 'APPEND_RTL_CODE', 'SET_TB_CODE', 'SET_SIM_OUTPUT', 'SET_WAVEFORM']) {
    state = nexusReducer(state, { type, payload: 'stale artifact', revision: 0 });
  }
  assert.equal(state.rtlCode, '');
  assert.equal(state.tbCode, '');
  assert.equal(state.simOutput, '');
  assert.equal(state.waveformUrl, '');
});

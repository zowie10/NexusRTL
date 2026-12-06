import test from 'node:test';
import assert from 'node:assert/strict';
import { backendToFrontendIR, frontendToBackendIR } from '../src/data/irConverter.js';
import { nexusReducer } from '../src/context/nexusReducer.js';
const ir = { control_data_flow: { trigger_sources: [], data_path_logic: [] }, module_name: 'pulse_detect', interface_def: [{ name: 'data_out', direction: 'output', width: 1, registered: false }], timing_fsm: { initial_state: 'WAIT_ZERO', fsm_states: [{ name: 'WAIT_ZERO', outputs: [{ signal_name: 'data_out', value: '0' }], default_transition: 'WAIT_ZERO' }], fsm_transitions: [] }, constraints: { reset_value: '' } };
test('structured FSM and module edits survive conversion and invalidate checks', () => {
  let state = { ...backendToFrontendIR(ir), defects: [], irRevision: 1, checkedRevision: 1, checkStatus: 'passed', currentStage: 4 };
  assert.deepEqual(frontendToBackendIR(state), ir);
  state = nexusReducer(state, { type: 'SET_MODULE_NAME', payload: 'renamed' });
  state = nexusReducer(state, { type: 'SET_FSM_DETAILS', payload: { ...state.fsmDetails, initial_state: 'WAIT_ZERO', fsm_states: [{ ...state.fsmDetails.fsm_states[0], outputs: [{ signal_name: 'data_out', value: '1' }] }] } });
  const result = frontendToBackendIR(state);
  assert.equal(result.module_name, 'renamed');
  assert.equal(result.timing_fsm.fsm_states[0].outputs[0].value, '1');
  assert.equal(result.constraints.reset_value, '');
  assert.equal(result.interface_def[0].registered, false);
  assert.equal(state.generateLocked, true);
  assert.equal(state.checkedRevision, null);
});
test('non FSM remains empty and undo restores structured details', () => {
  assert.deepEqual(backendToFrontendIR({}).fsmDetails, {});
  const initial = { ...backendToFrontendIR(ir), defects: [], irRevision: 0, currentStage: 2 };
  let state = nexusReducer(initial, { type: 'APPLY_IR_FIX', payload: backendToFrontendIR({ ...ir, module_name: 'fixed', timing_fsm: {} }) });
  state = nexusReducer(state, { type: 'RESTORE_IR_SNAPSHOT' });
  assert.deepEqual(frontendToBackendIR(state), ir);
});

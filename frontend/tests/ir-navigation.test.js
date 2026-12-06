import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolveIRTarget } from '../src/data/irNavigation.js';
const state = {
  interfaceDefs: [{ id: 'if-1', signalName: 'a', cdc: '' }, { id: 'if-2', signalName: '' }, { id: 'if-3', signalName: 'data' }],
  constraints: [{ id: 'con-1', resetValue: '' }],
  controlDataFlow: [{ id: 'ts-1', signalName: 'data' }, { id: 'dp-1', name: 'counter' }],
  timingFSM: [{ id: 'fsm-1' }],
  fsmDetails: { fsm_states: [{ name: 'IDLE', outputs: [{ signal_name: 'data', value: '' }] }], fsm_transitions: [{ from_state: 'IDLE', to_state: 'RUN' }] },
};
test('module name never matches a short signal or empty cell', () => {
  assert.equal(resolveIRTarget('module_name', state), 'module_name');
  for (const value of ['', null, 'a', 'data', 'module', 'unknown', 'interface_def[].width', 'interface_def[missing]']) assert.equal(resolveIRTarget(value, state), null, value);
});
test('interface paths use exact names, explicit selectors and zero-based indexes', () => {
  for (const value of ['interface_def[a]', 'interface_def[name=a].width', 'interface_def[0].signed', 'if-1']) assert.equal(resolveIRTarget(value, state), 'if-1');
  assert.equal(resolveIRTarget('interface_def[data].cdc_sync_mechanism', state), 'if-3');
  for (const value of ['interface_def[dat]', 'interface_def[99]', 'interface_def[a].unknown', 'interface_def[signal_name=a]']) assert.equal(resolveIRTarget(value, state), null);
});
test('constraints, trigger, datapath and legacy IDs map deterministically', () => {
  assert.equal(resolveIRTarget('constraints.reset_value', state), 'con-1');
  assert.equal(resolveIRTarget('constraints.unknown', state), null);
  assert.equal(resolveIRTarget('trigger_sources[signal_name=data]', state), 'ts-1');
  assert.equal(resolveIRTarget('control_data_flow.data_path_logic[counter].expression', state), 'dp-1');
  assert.equal(resolveIRTarget('notes', state), 'notes');
  assert.equal(resolveIRTarget('fsm-1', { ...state, fsmDetails: {} }), 'fsm-1');
});
test('FSM scalars, named states, transitions and outputs never fall back to first row', () => {
  assert.equal(resolveIRTarget('timing_fsm.initial_state', state), 'fsm-initial_state');
  assert.equal(resolveIRTarget('timing_fsm.fsm_states[IDLE].default_transition', state), 'fsm-state-0');
  assert.equal(resolveIRTarget('timing_fsm.fsm_states[0].outputs[0].value', state), 'fsm-state-0-output-0');
  assert.equal(resolveIRTarget('timing_fsm.fsm_transitions[0].condition', state), 'fsm-transition-0');
  assert.equal(resolveIRTarget('fsm-1', state), 'fsm-transition-0');
  for (const field of ['timing_fsm.unknown', 'timing_fsm.fsm_states[NOPE]', 'timing_fsm.fsm_transitions[7]', 'timing_fsm.fsm_states[0].outputs[9].value']) assert.equal(resolveIRTarget(field, state), null);
});

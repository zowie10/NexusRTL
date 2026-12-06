import test from 'node:test';
import assert from 'node:assert/strict';
import { buildIRChanges, formatIRValue } from '../src/data/irChanges.js';
import { backendToFrontendIR } from '../src/data/irConverter.js';
import { nexusReducer } from '../src/context/nexusReducer.js';

const before = { module_name: 'adder', interface_def: [
  { name: 'a', width: 8, signed: null, direction: 'input' },
  { name: 'b', width: 8, signed: null, direction: 'input' },
], constraints: { clock_frequency_mhz: 0 }, notes: '' };
test('signed fixes name each signal and preserve before/after values', () => {
  const after = structuredClone(before);
  after.interface_def.forEach(s => { s.signed = true; });
  const changes = buildIRChanges(before, after);
  assert.equal(changes.length, 2);
  assert.equal(changes[0].label, '接口 · a · 符号类型 (signed)');
  assert.equal(changes[0].before, '未指定');
  assert.equal(changes[0].after, '有符号 (true)');
  assert.equal(changes[1].rowId, 'if-2');
});
test('reordering signals does not invent changes; additions and removals are explicit', () => {
  assert.deepEqual(buildIRChanges(before, { ...before, interface_def: [...before.interface_def].reverse() }), []);
  const changes = buildIRChanges(before, { ...before, interface_def: [{ name: 'c', width: 1 }] });
  assert.equal(changes.filter(c => c.kind === 'removed').length, 2);
  assert.equal(changes.filter(c => c.kind === 'added').length, 1);
});
test('hidden fields, false, zero and unchanged IR are reported accurately', () => {
  assert.deepEqual(buildIRChanges(before, structuredClone(before)), []);
  assert.equal(formatIRValue(false, 'signed'), '无符号 (false)');
  assert.equal(formatIRValue(0, 'width'), '0');
  const after = structuredClone(before); after.constraints.clock_frequency_mhz = 100;
  assert.equal(buildIRChanges(before, after)[0].before, '0');
});
test('report survives checking and is marked as reverted on undo', () => {
  let state = { ...backendToFrontendIR(before), currentStage: 2, irRevision: 0, defects: [], messages: [] };
  const after = structuredClone(before); after.interface_def[0].signed = false;
  state = nexusReducer(state, { type: 'APPLY_IR_FIX', payload: backendToFrontendIR(after), defectId: 'signed' });
  assert.equal(state.lastIRFix.changes[0].after, '无符号 (false)');
  state = nexusReducer(state, { type: 'SET_CHECK_RESULT', payload: { revision: 1, passed: true, defects: [] } });
  assert.equal(state.lastIRFix.defectId, 'signed');
  state = nexusReducer(state, { type: 'RESTORE_IR_SNAPSHOT' });
  assert.equal(state.lastIRFix.undone, true);
  state = nexusReducer(state, { type: 'RESET_ALL' });
  assert.equal(state.lastIRFix, null);
});

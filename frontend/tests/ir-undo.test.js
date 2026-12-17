import test from 'node:test';
import assert from 'node:assert/strict';
import { backendToFrontendIR, frontendToBackendIR } from '../src/data/irConverter.js';
import { nexusReducer } from '../src/context/nexusReducer.js';
import { planLinkedUndo } from '../src/data/irUndo.js';

const baseIR = {
  module_name: 'unnamed_module',
  interface_def: [
    { name: 'a', width: 8, signed: null, direction: 'input' },
    { name: 'b', width: 8, signed: null, direction: 'input' },
    { name: 'sum', width: 8, signed: null, direction: 'output' },
  ],
  timing_fsm: {},
  control_data_flow: { trigger_sources: [], data_path_logic: [] },
  constraints: { overflow_handling: 'unspecified', clock_frequency_mhz: 0 },
  notes: '⚠️ 未指定模块名\n⚠️ 未指定 sum 位宽\n⚠️ 未指定溢出处理',
};

function makeInitialState() {
  return {
    ...backendToFrontendIR(baseIR),
    currentStage: 3,
    irRevision: 1,
    irFixHistory: [],
    defects: [
      { id: 'd-mod', type: 'fatal', title: '模块名缺失', ignored: false, resolved: false },
      { id: 'd-w1', type: 'warning', title: "位宽未指定: 'sum'", ignored: false, resolved: false },
      { id: 'd-w2', type: 'warning', title: "算术结果位宽歧义: 'sum'", ignored: false, resolved: false },
      { id: 'd-sign', type: 'warning', title: '操作数符号类型未定义: a, b', ignored: false, resolved: false },
    ],
    messages: [{ id: 'chk-1', kind: 'check', revision: 1, status: 'complete' }],
  };
}

test('undoing an earlier independent repair reverts only that item while keeping later unrelated repairs', () => {
  let state = makeInitialState();

  // Fix #1: module_name + remove line 1 from notes (rev 1 -> 2)
  const ir1 = structuredClone(frontendToBackendIR(state));
  ir1.module_name = 'adder8';
  ir1.notes = '⚠️ 未指定 sum 位宽\n⚠️ 未指定溢出处理';
  state = nexusReducer(state, {
    type: 'APPLY_IR_FIX', revision: state.irRevision, eventId: 'fix-1', defectId: 'd-mod',
    payload: backendToFrontendIR(ir1), meta: { defectIds: ['d-mod'], targetTitle: '模块名缺失' },
  });
  const rev1 = state.irRevision;

  // Fix #2: sum.width 8 -> 16 + remove line 2 from notes (rev 2 -> 3)
  const ir2 = structuredClone(frontendToBackendIR(state));
  ir2.interface_def.find(s => s.name === 'sum').width = 16;
  ir2.notes = '⚠️ 未指定溢出处理';
  state = nexusReducer(state, {
    type: 'APPLY_IR_FIX', revision: state.irRevision, eventId: 'fix-2', defectId: 'd-w1',
    payload: backendToFrontendIR(ir2), meta: { defectIds: ['d-w1'], targetTitle: "位宽未指定: 'sum'" },
  });

  // Fix #3: a, b signed -> false (rev 3 -> 4)
  const ir3 = structuredClone(frontendToBackendIR(state));
  ir3.interface_def.find(s => s.name === 'a').signed = false;
  ir3.interface_def.find(s => s.name === 'b').signed = false;
  state = nexusReducer(state, {
    type: 'APPLY_IR_FIX', revision: state.irRevision, eventId: 'fix-3', defectId: 'd-sign',
    payload: backendToFrontendIR(ir3), meta: { defectIds: ['d-sign'], targetTitle: '操作数符号类型未定义: a, b' },
  });

  // Plan for undoing Fix #1 should ONLY contain Fix #1 (disjoint structural fields & disjoint note lines)
  const plan = planLinkedUndo(state.irFixHistory, rev1);
  assert.deepEqual(plan.revisions, [rev1]);

  // Execute surgical undo of Fix #1
  state = nexusReducer(state, { type: 'UNDO_IR_FIX', targetRevision: rev1 });

  const afterUndo = frontendToBackendIR(state);
  assert.equal(state.moduleName, 'unnamed_module');
  assert.equal(afterUndo.interface_def.find(s => s.name === 'sum').width, 16);
  assert.equal(afterUndo.interface_def.find(s => s.name === 'a').signed, false);
  assert.equal(afterUndo.interface_def.find(s => s.name === 'b').signed, false);
  // Note line 1 restored while line 2 stays removed
  assert.match(state.notes, /未指定模块名/);
  assert.doesNotMatch(state.notes, /未指定 sum 位宽/);
  assert.equal(state.messages.find(m => m.id === 'fix-1').report.undone, true);
  assert.equal(state.messages.find(m => m.id === 'fix-2').report.undone, false);
  assert.equal(state.messages.find(m => m.id === 'fix-3').report.undone, false);
});

test('undoing an earlier repair automatically rolls back later repairs that modified overlapping IR fields', () => {
  let state = makeInitialState();

  // Fix #1: module_name -> adder8
  const ir1 = structuredClone(frontendToBackendIR(state));
  ir1.module_name = 'adder8';
  state = nexusReducer(state, {
    type: 'APPLY_IR_FIX', revision: state.irRevision, eventId: 'fix-1', defectId: 'd-mod',
    payload: backendToFrontendIR(ir1), meta: { defectIds: ['d-mod'], targetTitle: '模块名缺失' },
  });

  // Fix #2: sum.width 8 -> 16
  const ir2 = structuredClone(frontendToBackendIR(state));
  ir2.interface_def.find(s => s.name === 'sum').width = 16;
  state = nexusReducer(state, {
    type: 'APPLY_IR_FIX', revision: state.irRevision, eventId: 'fix-2', defectId: 'd-w1',
    payload: backendToFrontendIR(ir2), meta: { defectIds: ['d-w1'], targetTitle: "位宽未指定: 'sum'" },
  });
  const rev2 = state.irRevision;

  // Fix #3: sum.width 16 -> 9 (depends on same field as Fix #2!)
  const ir3 = structuredClone(frontendToBackendIR(state));
  ir3.interface_def.find(s => s.name === 'sum').width = 9;
  state = nexusReducer(state, {
    type: 'APPLY_IR_FIX', revision: state.irRevision, eventId: 'fix-3', defectId: 'd-w2',
    payload: backendToFrontendIR(ir3), meta: { defectIds: ['d-w2'], targetTitle: "算术结果位宽歧义: 'sum'" },
  });
  const rev3 = state.irRevision;

  // Fix #4: a, b signed -> false (independent of sum.width!)
  const ir4 = structuredClone(frontendToBackendIR(state));
  ir4.interface_def.find(s => s.name === 'a').signed = false;
  ir4.interface_def.find(s => s.name === 'b').signed = false;
  state = nexusReducer(state, {
    type: 'APPLY_IR_FIX', revision: state.irRevision, eventId: 'fix-4', defectId: 'd-sign',
    payload: backendToFrontendIR(ir4), meta: { defectIds: ['d-sign'], targetTitle: '操作数符号类型未定义: a, b' },
  });

  const plan = planLinkedUndo(state.irFixHistory, rev2);
  assert.deepEqual(plan.revisions, [rev2, rev3]);
  assert.deepEqual(plan.defectIds, ['d-w1', 'd-w2']);

  state = nexusReducer(state, { type: 'UNDO_IR_FIX', targetRevision: rev2 });

  // sum.width reverted back to 8 (before Fix #2), while Fix #1 and Fix #4 stay intact
  const afterLinkedUndo = frontendToBackendIR(state);
  assert.equal(afterLinkedUndo.interface_def.find(s => s.name === 'sum').width, 8);
  assert.equal(state.moduleName, 'adder8');
  assert.equal(afterLinkedUndo.interface_def.find(s => s.name === 'a').signed, false);
  assert.equal(state.messages.find(m => m.id === 'fix-1').report.undone, false);
  assert.equal(state.messages.find(m => m.id === 'fix-2').report.undone, true);
  assert.equal(state.messages.find(m => m.id === 'fix-3').report.undone, true);
  assert.equal(state.messages.find(m => m.id === 'fix-4').report.undone, false);
});

test('step-by-step RESTORE_IR_SNAPSHOT walks back through multiple fixes until empty', () => {
  let state = makeInitialState();

  const ir1 = structuredClone(frontendToBackendIR(state));
  ir1.module_name = 'adder8';
  state = nexusReducer(state, {
    type: 'APPLY_IR_FIX', revision: state.irRevision, eventId: 'fix-1', defectId: 'd-mod',
    payload: backendToFrontendIR(ir1), meta: { defectIds: ['d-mod'], targetTitle: '模块名缺失' },
  });

  const ir2 = structuredClone(frontendToBackendIR(state));
  ir2.interface_def.find(s => s.name === 'a').signed = true;
  state = nexusReducer(state, {
    type: 'APPLY_IR_FIX', revision: state.irRevision, eventId: 'fix-2', defectId: 'd-sign',
    payload: backendToFrontendIR(ir2), meta: { defectIds: ['d-sign'], targetTitle: '操作数符号类型未定义: a, b' },
  });

  // First undo reverts Fix #2 only
  state = nexusReducer(state, { type: 'RESTORE_IR_SNAPSHOT' });
  assert.equal(frontendToBackendIR(state).interface_def.find(s => s.name === 'a').signed, null);
  assert.equal(state.moduleName, 'adder8');
  assert.ok(state.irSnapshotBeforeFix, 'Fix #1 snapshot remains undoable');

  // Second undo reverts Fix #1
  state = nexusReducer(state, { type: 'RESTORE_IR_SNAPSHOT' });
  assert.equal(state.moduleName, 'unnamed_module');
  assert.equal(state.irSnapshotBeforeFix, null);
  assert.equal(state.irRedoStack.length, 2);

  // Redo restores Fix #1 first, then Fix #2
  state = nexusReducer(state, { type: 'REDO_IR_FIX' });
  assert.equal(state.moduleName, 'adder8');
  assert.equal(state.messages.find(m => m.id === 'fix-1').report.undone, false);
  assert.equal(state.messages.find(m => m.id === 'fix-2').report.undone, true);
  assert.equal(state.irRedoStack.length, 1);

  state = nexusReducer(state, { type: 'REDO_IR_FIX' });
  assert.equal(frontendToBackendIR(state).interface_def.find(s => s.name === 'a').signed, true);
  assert.equal(state.messages.find(m => m.id === 'fix-2').report.undone, false);
  assert.equal(state.irRedoStack.length, 0);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { designSnapshot, restoredDesign, newSession, resolveActiveSession, orderSessionsByRecentUse, hasDesignChanges, sessionWithUsageName, sessionConversationTitle } from '../src/data/designSessions.js';

test('recent use sorts descending after persistence and supports old session timestamps', () => {
  const rows = [{ sessionId: 'old', snapshot: { messages: [{ timestamp: 10 }, { timestamp: 30 }] } }, { sessionId: 'new', lastUsedAt: 50 }, { sessionId: 'empty' }];
  assert.deepEqual(orderSessionsByRecentUse(JSON.parse(JSON.stringify(rows))).map(row => row.sessionId), ['new', 'old', 'empty']);
  assert.equal(rows[0].sessionId, 'old');
  assert.deepEqual(orderSessionsByRecentUse([{ ...rows[0], lastUsedAt: 60 }, ...rows.slice(1)]).map(row => row.sessionId), ['old', 'new', 'empty']);
});
test('usage changes only for design content and temporary names show last use', () => {
  const base = { messages: [], notes: 'before' };
  assert.equal(hasDesignChanges(base, { ...base, workspaceUI: { input: 'draft' }, activeTab: 'ir' }), false);
  assert.equal(hasDesignChanges(base, { ...base, notes: 'after' }), true);
  assert.equal(hasDesignChanges(base, { ...base, messages: [{ role: 'user', content: 'NL' }] }), true);
  const row = { name: 'old name', lastUsedAt: 1700000000000 };
  assert.match(sessionWithUsageName(row).name, /^临时 最近使用【2023-11-\d\d \d\d:\d\d:\d\d】$/);
  assert.equal(sessionWithUsageName({ ...row, project: { name: 'named' } }).name, 'old name');
});
test('design snapshot excludes configuration and handles at every supported nesting level', () => {
  const snapshot = designSnapshot({ apiUrl: 'secret-url', llmApiKey: 'secret-key', metadata: { password: 'secret' }, messages: [{ id: 'rtl', kind: 'rtl', status: 'complete', code: 'module a;', saveDestination: { project: { directoryHandle: {} }, config: { token: 'secret' } } }], workspaceUI: { input: 'draft' }, llmApiProtocol: 'secret-protocol', backendIR: { module_name: 'a', api_key: 'secret-key', api_protocol: 'secret-protocol', llmApiProtocol: 'secret-protocol', model_name: 'secret-model' } });
  const text = JSON.stringify(snapshot);
  assert.ok(!text.includes('secret'));
  assert.ok(!text.includes('saveDestination'));
  assert.equal(snapshot.workspaceUI.input, 'draft');
});
test('pending work restores interrupted and cannot retain an in-flight passing check', () => {
  const base = { defects: [], irRevision: 4, checkedRevision: 4, checkStatus: 'passed', messages: [] };
  const snapshot = designSnapshot({ ...base, checkPending: true, isProcessing: true, messages: [{ status: 'streaming', kind: 'rtl', code: 'partial' }] });
  const restored = restoredDesign(base, snapshot);
  assert.equal(restored.messages[0].status, 'interrupted');
  assert.equal(restored.isProcessing, false);
  assert.equal(restored.generateLocked, true);
});
test('hidden active session restores into a new blank temporary session', () => {
  const hidden = { ...newSession({ name: 'deleted', path: 'deleted' }), hidden: true, snapshot: { interfaceDefs: [{ signalName: 'stale' }], messages: [{ role: 'user', content: 'stale' }] } };
  const other = newSession({ name: 'kept', path: 'kept' });
  const result = resolveActiveSession([hidden, other], hidden.sessionId);
  assert.notEqual(result.selected.sessionId, hidden.sessionId);
  assert.equal(result.selected.project, null);
  assert.equal(result.selected.snapshot, null);
  assert.equal(result.rows[0], result.selected);
  assert.equal(result.rows.includes(hidden), true);
});
test('valid same-revision verdict and independent design artifacts survive restoration', () => {
  const base = { defects: [], irRevision: 0, checkStatus: 'unchecked', messages: [], rtlCode: '' };
  const a = { ...base, irRevision: 2, checkedRevision: 2, checkStatus: 'passed', rtlCode: 'module A;', messages: [{ content: 'A' }], lastIRFix: { revision: 2 }, workspaceUI: { input: 'draft A' } };
  const b = { ...base, rtlCode: 'module B;', messages: [{ content: 'B' }], workspaceUI: { input: 'draft B' } };
  assert.equal(restoredDesign(base, designSnapshot(a)).generateLocked, false);
  assert.equal(restoredDesign(base, designSnapshot(b)).workspaceUI.input, 'draft B');
  assert.equal(restoredDesign(base, designSnapshot(a)).rtlCode, 'module A;');
  assert.notEqual(newSession({ name: 'same', path: 'same' }).sessionId, newSession({ name: 'same', path: 'same' }).sessionId);
});
test('sidebar conversation title updates to latest NL when user pauses and sends a new spec', () => {
  const row = {
    sessionId: 's1',
    snapshot: {
      nlInput: '请生成一个名为 fsm_cancel_demo 的有限状态机',
      messages: [
        { role: 'user', content: '设计一个异步FIFO，深度16，宽度8位' },
        { role: 'system', kind: 'progress', status: 'cancelled', content: '已暂停提取硬件 IR' },
        { role: 'user', content: '请生成一个名为 fsm_cancel_demo 的有限状态机' },
      ],
    },
  };
  assert.equal(sessionConversationTitle(row, 'zh'), '请生成一个名为 fsm_cancel_demo 的有…');
});

import test from 'node:test';
import { setImmediate } from 'node:timers';
import assert from 'node:assert/strict';
import { createSessionRuntimeStore } from '../src/context/sessionRuntime.js';
import { consumeRTLStream } from '../src/context/rtlStream.js';

const baseState = { messages: [], defects: [], irRevision: 0, checkStatus: 'unchecked', interfaceDefs: [], rtlCode: '', workspaceUI: {} };
const provider = { id: 'p', apiUrl: 'https://provider.test', apiKey: 'old', models: ['one', 'two'], selectedModel: 'one' };
const config = { providers: [provider], activeProviderId: 'p', llmModelName: 'one', apiUrl: '/api' };
function harness(overrides = {}) {
  const writes = [], saves = [], visible = [];
  const store = createSessionRuntimeStore({ baseState, globalConfig: config,
    persist: async (rows, activeId) => writes.push({ rows: structuredClone(rows), activeId }),
    saveBundle: async (...args) => { saves.push(args); return { path: 'saved' }; },
    onChange: value => visible.push(value), ...overrides });
  store.initialize([{ sessionId: 'a' }, { sessionId: 'b' }], { sessionId: 'a' });
  return { store, writes, saves, visible };
}
function stream() {
  let controller;
  const response = new Response(new ReadableStream({ start(value) { controller = value; } }));
  const encoder = new TextEncoder();
  return { response, send: value => controller.enqueue(encoder.encode(value)), close: () => controller.close() };
}
function start(runtime, id, destination) {
  assert.equal(runtime.begin(), true);
  runtime.dispatch({ type: 'SET_PROCESSING', payload: true });
  runtime.dispatch({ type: 'ADD_MESSAGE', payload: { id, kind: 'rtl', status: 'streaming', revision: 0, code: '', saveId: id, saveDestination: destination } });
}
async function consume(runtime, response, id) {
  await consumeRTLStream(response, chunk => {
    if (chunk.content) runtime.dispatch({ type: 'APPEND_RTL_CODE', revision: 0, payload: chunk.content });
    if (chunk.done) {
      runtime.dispatch({ type: 'SET_RTL_CODE', revision: 0, payload: chunk.rtl_code });
      runtime.dispatch({ type: 'UPDATE_MESSAGE', id, revision: 0, payload: { status: 'complete', code: chunk.rtl_code } });
    }
  });
  runtime.end();
}

test('opening a completed project acknowledges only its completion badge', async () => {
  const { store, writes } = harness();
  const a = store.get({ sessionId: 'a' });
  start(a, 'ma');
  store.activate({ sessionId: 'a' }, { acknowledge: true });
  assert.equal(store.rows.find(row => row.sessionId === 'a').taskStatus.status, 'running');
  a.dispatch({ type: 'UPDATE_MESSAGE', id: 'ma', payload: { status: 'complete', code: 'module A; endmodule' } });
  a.end();
  assert.equal(store.rows.find(row => row.sessionId === 'a').taskStatus.status, 'complete');
  store.activate({ sessionId: 'a' }, { acknowledge: true });
  await store.flush();
  const saved = writes.at(-1).rows.find(row => row.sessionId === 'a');
  assert.equal(saved.taskStatus, undefined);
  assert.equal(saved.snapshot.messages[0].code, 'module A; endmodule');
});

test('two real SSE streams interleave across switches, hidden rows, persistence and original autosave destinations', async () => {
  const { store, writes, saves, visible } = harness();
  const a = store.get({ sessionId: 'a' }), sa = stream();
  const da = { project: { name: 'A' }, apiUrl: '/api' };
  start(a, 'ma', da);
  const pa = consume(a, sa.response, 'ma');
  sa.send('data: {"content":"module A;"}\n');
  await new Promise(resolve => setImmediate(resolve));
  const b = store.activate({ sessionId: 'b' }), sb = stream();
  start(b, 'mb', { project: { name: 'B' }, apiUrl: '/api' });
  const pb = consume(b, sb.response, 'mb');
  assert.equal(a.isCurrent(), true);
  assert.equal(a.begin(), false);
  sb.send('data: {"content":"module B;"}\n');
  sa.send('data: {"content":" endmodule"}\n');
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(visible.at(-1).state, b.stateRef.current);
  assert.equal(store.activate({ sessionId: 'a' }), a);
  assert.equal(a.stateRef.current.isProcessing, true);
  assert.equal(a.stateRef.current.messages[0].status, 'streaming');
  assert.equal(store.rows.find(row => row.sessionId === 'a').snapshot.messages[0].status, 'streaming');
  store.updateRows(store.rows.map(row => row.sessionId === 'b' ? { ...row, hidden: true } : row));
  sa.send('data: {"done":true,"rtl_code":"module A; endmodule"}\n'); sa.close();
  // EOF without newline, with a JSON token split over chunks.
  sb.send('data: {"done":true,"rtl_'); sb.send('code":"module B; endmodule"}'); sb.close();
  await Promise.all([pa, pb]);
  await Promise.all([...a.pendingSaves, ...b.pendingSaves]);
  await store.flush();
  assert.equal(a.stateRef.current.rtlCode, 'module A; endmodule');
  assert.equal(b.stateRef.current.rtlCode, 'module B; endmodule');
  assert.deepEqual(saves.map(args => args[1].project.name).sort(), ['A', 'B']);
  assert.equal(a.stateRef.current.messages[0].saveDestination, undefined);
  assert.equal(a.savedDestinations.get('ma'), da);
  assert.equal(a.stateRef.current.messages[0].saveResult.status, 'success');
  assert.equal(store.rows.find(row => row.sessionId === 'b').hidden, true);
  assert.equal(store.rows.find(row => row.sessionId === 'b').taskStatus.status, 'complete');
  assert.equal(writes.at(-1).rows.find(row => row.sessionId === 'b').snapshot.messages[0].code, 'module B; endmodule');
  a.dispatch({ type: 'UPDATE_MESSAGE', id: 'ma', payload: { content: 'repeat' } });
  await store.flush();
  assert.equal(saves.length, 2);
});

test('latest global provider credentials combine with each runtime own model lock', async () => {
  const requests = [];
  const { store } = harness({ fetchImpl: async (url, options) => { requests.push(JSON.parse(options.body)); return new Response('{}'); } });
  const a = store.get({ sessionId: 'a' });
  a.dispatch({ type: 'LOCK_DESIGN_MODEL', payload: { providerId: 'p', model: 'one' } });
  const b = store.activate({ sessionId: 'b' });
  b.dispatch({ type: 'LOCK_DESIGN_MODEL', payload: { providerId: 'p', model: 'two' } });
  store.setGlobalConfig({ providers: [{ ...provider, apiKey: 'latest' }], llmModelName: 'two' });
  await a.fetch('/api/nl-to-ir', { body: '{}' });
  await b.fetch('/api/generate-tb', { body: '{}' });
  assert.deepEqual(requests.map(item => [item.api_key, item.model_name]), [['latest', 'one'], ['latest', 'two']]);
  assert.equal(a.stateRef.current.workspaceUI.designModel.model, 'one');
  await store.flush();
});

test('serialized writes read latest state after awaited storage and restore interruption only after reload', async () => {
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  const writes = [];
  const { store } = harness({ persist: async (rows, id) => { writes.push({ rows, id }); if (writes.length === 1) await gate; } });
  const a = store.get({ sessionId: 'a' }); start(a, 'ma');
  const first = store.flush();
  await new Promise(resolve => setImmediate(resolve));
  store.activate({ sessionId: 'b' });
  a.dispatch({ type: 'APPEND_RTL_CODE', payload: 'A' });
  const second = store.flush();
  store.activate({ sessionId: 'a' });
  release(); await Promise.all([first, second]);
  assert.equal(writes.at(-1).id, 'a');
  const stored = writes.at(-1).rows.find(row => row.sessionId === 'a');
  assert.equal(stored.snapshot.messages[0].status, 'interrupted');
  assert.equal(a.stateRef.current.messages[0].status, 'streaming');
  assert.equal(stored.taskStatus.status, 'interrupted');
  assert.equal(stored.snapshot.rtlCode, 'A');
  const stale = store.rows.map(row => ({ ...row, lastUsedAt: 1, snapshot: null }));
  const usedAt = store.rows.find(row => row.sessionId === 'a').lastUsedAt;
  store.updateRows(stale);
  assert.equal(store.rows.find(row => row.sessionId === 'a').lastUsedAt, usedAt);
  assert.equal(store.rows.find(row => row.sessionId === 'a').snapshot.rtlCode, 'A');
  assert.equal(store.activate({ sessionId: 'a' }).stateRef.current.isProcessing, true);
  await store.flush();
});

test('background NL result applies to original IR revision while foreground check stays pending', async () => {
  let finish;
  const result = new Promise(resolve => { finish = resolve; });
  const { store, writes } = harness({ fetchImpl: async () => new Response(JSON.stringify(await result)) });
  const a = store.get({ sessionId: 'a' });
  a.begin(); a.dispatch({ type: 'SET_PROCESSING', payload: true });
  const request = (async () => {
    const response = await a.fetch('/api/nl-to-ir', { body: '{}' });
    const payload = await response.json();
    assert.equal(a.isCurrent(), true);
    a.dispatch({ type: 'SET_IR_DATA', payload });
    a.end();
  })();
  const b = store.activate({ sessionId: 'b' });
  b.begin(); b.dispatch({ type: 'SET_PROCESSING', payload: true }); b.dispatch({ type: 'SET_CHECK_PENDING' });
  finish({ interfaceDefs: [{ signalName: 'A' }], timingFSM: [], constraints: [], notes: '', exceptionLogic: '' });
  await request;
  assert.equal(a.stateRef.current.irRevision, 1);
  assert.equal(b.stateRef.current.irRevision, 0);
  assert.equal(b.stateRef.current.checkPending, true);
  await store.flush();
  const saved = writes.at(-1).rows.find(row => row.sessionId === 'b');
  assert.equal(saved.snapshot.checkStatus, 'unchecked');
  assert.equal(saved.taskStatus.status, 'interrupted');
  assert.equal(store.activate({ sessionId: 'b' }).stateRef.current.checkPending, true);
  await store.flush();
});

test('autosave failure stays in original message with retry bundle and does not repeat', async () => {
  let attempts = 0;
  const { store } = harness({ saveBundle: async () => { attempts++; throw new Error('permission'); } });
  const a = store.get({ sessionId: 'a' });
  start(a, 'ma', { project: { name: 'A' } });
  store.activate({ sessionId: 'b' });
  a.dispatch({ type: 'UPDATE_MESSAGE', id: 'ma', payload: { status: 'complete', code: 'module A; endmodule' } });
  await Promise.all([...a.pendingSaves]);
  const message = a.stateRef.current.messages[0];
  assert.equal(message.saveResult.status, 'error');
  assert.equal(message.saveResult.destination.project.name, 'A');
  assert.equal(message.saveResult.bundle.rtl, message.code);
  a.dispatch({ type: 'UPDATE_MESSAGE', id: 'ma', payload: { content: 'updated' } });
  assert.equal(attempts, 1);
  await store.flush();
});

test('pausing NL #1 and starting NL #2 isolates stale cleanup and keeps NL #2 pausable', async () => {
  const abortedSignals = [];
  const { store } = harness({
    fetchImpl: async (_url, options) => new Promise((_resolve, reject) => {
      options.signal.addEventListener('abort', () => {
        abortedSignals.push(options.signal);
        reject(new DOMException('aborted', 'AbortError'));
      }, { once: true });
    }),
  });
  const a = store.get({ sessionId: 'a' });
  assert.equal(a.begin(), true);
  const token1 = a.requestSeq;
  assert.ok(token1);
  a.dispatch({ type: 'SET_PROCESSING', payload: true });
  const req1 = a.fetch('/api/nl-to-ir', { body: JSON.stringify({ message: 'first' }) }).catch(err => err);

  // Pause NL #1
  assert.equal(a.abort(), true);
  assert.equal(a.stateRef.current.isProcessing, false);
  assert.equal(a.isTokenCurrent(token1), false);

  // Immediately submit NL #2
  assert.equal(a.begin(), true);
  const token2 = a.requestSeq;
  assert.ok(token2 && token2 > token1);
  a.dispatch({ type: 'SET_PROCESSING', payload: true });
  const req2 = a.fetch('/api/nl-to-ir', { body: JSON.stringify({ message: 'second' }) }).catch(err => err);

  // Stale NL #1 finally cleanup must NOT clobber NL #2
  await req1;
  a.dispatch({ type: 'SET_PROCESSING', payload: false, token: token1 });
  a.end(token1);
  assert.equal(a.stateRef.current.isProcessing, true);
  assert.equal(a.isTokenCurrent(token2), true);

  // Pausing NL #2 must work cleanly
  assert.equal(a.abort(), true);
  await req2;
  assert.equal(a.stateRef.current.isProcessing, false);
  assert.equal(abortedSignals.length, 2);
  await store.flush();
});

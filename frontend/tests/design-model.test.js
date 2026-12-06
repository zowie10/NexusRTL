import test from 'node:test';
import assert from 'node:assert/strict';
import { nexusReducer, resolveDesignModelConfig, hardwareRequestOptions, HARDWARE_MODEL_ENDPOINTS } from '../src/context/nexusReducer.js';
import { providerConfig, selectProvider, deleteProvider, upsertProvider } from '../src/data/providers.js';
import { designSnapshot, restoredDesign } from '../src/data/designSessions.js';

const first = { id: 'first', name: 'First', apiUrl: 'https://example.test/first', apiKey: 'first-secret', apiProtocol: 'messages', models: ['one', 'two'], selectedModel: 'one' };
const second = { ...first, id: 'second', apiUrl: 'https://example.test/second', apiKey: 'second-secret', models: ['three'], selectedModel: 'three' };
function base() { return { ...providerConfig({ providers: [first, second], activeProviderId: 'first' }), defects: [], messages: [], irRevision: 0, workspaceUI: { rtlLanguage: 'verilog' } }; }
function lock(state = base()) { return nexusReducer(state, { type: 'LOCK_DESIGN_MODEL', payload: { providerId: 'first', model: 'one', apiKey: 'never-store' } }); }

test('design lock is one-way and stores only provider identity and model', () => {
  const state = lock();
  assert.deepEqual(state.workspaceUI.designModel, { providerId: 'first', model: 'one' });
  assert.equal(nexusReducer(state, { type: 'LOCK_DESIGN_MODEL', payload: { providerId: 'second', model: 'three' } }), state);
  const updated = nexusReducer(state, { type: 'SET_WORKSPACE_UI', payload: { designModel: null, rtlLanguage: 'systemverilog' } });
  assert.deepEqual(updated.workspaceUI.designModel, state.workspaceUI.designModel);
  assert.equal(updated.workspaceUI.rtlLanguage, 'systemverilog');
  assert.equal(nexusReducer(state, { type: 'RESET_ALL' }).workspaceUI.designModel.model, 'one');
});

test('assistant selection stays global while every hardware endpoint uses locked model and current credentials', () => {
  let state = lock();
  state = nexusReducer(state, { type: 'SET_PROVIDERS', payload: selectProvider(state, 'second', 'three') });
  assert.equal(state.llmModelName, 'three');
  assert.equal(state.llmApiKey, 'second-secret');
  state = nexusReducer(state, { type: 'SET_PROVIDERS', payload: upsertProvider(state, { ...first, apiKey: 'rotated-secret', apiUrl: 'https://example.test/rotated', apiProtocol: 'responses', selectedModel: 'two' }) });
  for (const endpoint of HARDWARE_MODEL_ENDPOINTS) {
    const result = hardwareRequestOptions(state, `/api/${endpoint}`, { method: 'POST', body: JSON.stringify({ message: 'design', api_key: 'stale-key', model_name: 'three' }) });
    assert.deepEqual(JSON.parse(result.body), { message: 'design', api_url: 'https://example.test/rotated', api_key: 'rotated-secret', model_name: 'one', api_protocol: 'responses' });
  }
  const chatOptions = { body: JSON.stringify({ model_name: 'three' }) };
  assert.equal(hardwareRequestOptions(state, '/api/chat', chatOptions), chatOptions);
});

test('deleted locked provider or model blocks hardware requests without fallback', () => {
  const state = lock();
  const removedProvider = { ...state, ...deleteProvider(state, 'first') };
  assert.throws(() => resolveDesignModelConfig(removedProvider), /供应商不存在/);
  assert.throws(() => hardwareRequestOptions(removedProvider, '/api/generate-rtl', { body: '{}' }), /供应商不存在/);
  const removedModel = { ...state, ...upsertProvider(state, { ...first, models: ['two'] }) };
  assert.throws(() => resolveDesignModelConfig(removedModel), /模型 one 已移除/);
  assert.throws(() => resolveDesignModelConfig({ ...state, providers: [{ ...first, apiKey: '' }] }), /密钥未配置/);
});

test('session snapshots restore lock without persisting credentials and resolve against current provider config', () => {
  const snapshot = designSnapshot(lock());
  assert.deepEqual(snapshot.workspaceUI.designModel, { providerId: 'first', model: 'one' });
  assert.equal(JSON.stringify(snapshot).includes('secret'), false);
  assert.equal(JSON.stringify(snapshot).includes('example.test'), false);
  const restored = restoredDesign({ ...base(), ...selectProvider(base(), 'second', 'three') }, snapshot);
  assert.equal(restored.llmModelName, 'three');
  assert.equal(resolveDesignModelConfig(restored).llmModelName, 'one');
  assert.equal(restoredDesign(base(), {}).workspaceUI.designModel, undefined);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { loadProviders, persistProviders, upsertProvider, selectProvider, deleteProvider, mergeTrialProvider, PROVIDER_STORAGE_KEY } from '../src/data/providers.js';
import { designSnapshot } from '../src/data/designSessions.js';
const storage = () => { const data = new Map(); return { getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, value), removeItem: key => data.delete(key) }; };
const profile = { name: 'Synthetic', apiUrl: 'https://example.test/v1/', apiKey: 'synthetic-key', models: ['one', 'two'], selectedModel: 'two', apiProtocol: 'messages' };
test('legacy migration is once only and removes duplicate keys', () => {
  const store = storage();
  store.setItem('llm_api_key', 'synthetic-key'); store.setItem('llm_model_name', 'legacy-model');
  const first = loadProviders(store);
  assert.equal(first.providers.length, 1); assert.equal(first.llmModelName, 'legacy-model');
  for (const key of ['llm_api_key', 'llm_api_url', 'llm_model_name', 'llm_api_protocol']) assert.equal(store.getItem(key), null);
  store.setItem('llm_api_key', 'stale-key');
  assert.deepEqual(loadProviders(store), first);
  assert.equal(store.getItem('llm_api_key'), null);
});
test('profile updates, multi-model selection and removals keep active credentials aligned', () => {
  const store = storage(); let config = loadProviders(store);
  config = upsertProvider(config, profile); const firstId = config.activeProviderId;
  config = upsertProvider(config, { ...profile, name: 'Second', apiKey: 'second-key', apiProtocol: 'responses' }); const secondId = config.activeProviderId;
  config = selectProvider(config, firstId, 'one');
  assert.equal(config.llmApiKey, 'synthetic-key'); assert.equal(config.llmModelName, 'one'); assert.equal(config.llmApiProtocol, 'messages');
  assert.equal(selectProvider(config, secondId, 'unknown').activeProviderId, firstId);
  config = deleteProvider(config, secondId); assert.equal(config.activeProviderId, firstId);
  config = upsertProvider(config, { ...profile, id: firstId, models: ['one'] });
  assert.equal(config.providers.length, 1); assert.equal(config.llmModelName, 'one');
  config = upsertProvider(config, { ...profile, apiKey: 'second-key' });
  config = deleteProvider(config, config.activeProviderId); assert.equal(config.activeProviderId, firstId);
  config = persistProviders(deleteProvider(config, firstId), store);
  assert.equal(config.isAuthenticated, false); assert.equal(config.llmApiKey, '');
  assert.equal(store.getItem(PROVIDER_STORAGE_KEY).includes('synthetic-key'), false);
  assert.equal(loadProviders(store).providers.length, 0);
});
test('snapshots exclude provider credentials at all nested levels', () => {
  const snapshot = designSnapshot({ providers: [profile], activeProviderId: 'p', messages: [{ content: 'safe', providers: [profile], providerProfiles: [profile], activeProviderId: 'p', apiKey: 'synthetic-key' }] });
  assert.equal(JSON.stringify(snapshot).includes('synthetic-key'), false);
  assert.deepEqual(snapshot.messages, [{ content: 'safe' }]);
});
test('mergeTrialProvider keeps the server trial provider alongside BYOK and never persists trial sentinels', () => {
  const store = storage();
  let config = loadProviders(store);
  config = upsertProvider(config, profile);
  const trial = {
    id: 'server-default', name: '试用', apiUrl: '__SERVER_DEFAULT__', apiKey: '__SERVER_DEFAULT__',
    apiProtocol: 'chat_completions', models: ['deepseek-flash'], selectedModel: 'deepseek-flash', isServerDefault: true,
  };
  const merged = mergeTrialProvider(config, trial);
  assert.deepEqual(merged.state.providers.map(p => p.id), ['server-default', config.activeProviderId]);
  assert.equal(merged.state.activeProviderId, config.activeProviderId);
  persistProviders(merged.persisted, store);
  const raw = store.getItem(PROVIDER_STORAGE_KEY);
  assert.equal(raw.includes('server-default'), false);
  assert.equal(raw.includes('__SERVER_DEFAULT__'), false);
  const selectedTrial = mergeTrialProvider(selectProvider(merged.state, 'server-default', 'deepseek-flash'), trial);
  assert.equal(selectedTrial.state.activeProviderId, 'server-default');
  assert.equal(selectedTrial.state.llmApiKey, '__SERVER_DEFAULT__');
  assert.equal(selectedTrial.persisted.providers.some(p => p.id === 'server-default'), false);
});

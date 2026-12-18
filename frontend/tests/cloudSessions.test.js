import test from 'node:test';
import assert from 'node:assert/strict';
import {
  mergeLocalAndCloudSessions,
  buildServerDefaultProvider,
  SERVER_DEFAULT_PROVIDER_ID,
  SERVER_DEFAULT_SENTINEL,
} from '../src/data/cloudSessions.js';

test('mergeLocalAndCloudSessions keeps newer lastUsedAt and drops blank placeholder when cloud has sessions', () => {
  const localRows = [
    { sessionId: 'blank-1', lastUsedAt: 9999, snapshot: { messages: [{ role: 'system', content: 'welcome' }] } },
    { sessionId: 's-shared', lastUsedAt: 2000, snapshot: { moduleName: 'cnt_v2', messages: [{ role: 'user', content: 'v2' }] } },
    { sessionId: 's-local-only', lastUsedAt: 1500, snapshot: { moduleName: 'alu', messages: [{ role: 'user', content: 'alu' }] } },
  ];
  const cloudRows = [
    { sessionId: 's-shared', lastUsedAt: 1000, snapshot: { moduleName: 'cnt_v1', messages: [{ role: 'user', content: 'v1' }] } },
    { sessionId: 's-cloud-restored', lastUsedAt: 3000, snapshot: { moduleName: 'uart_tx', messages: [{ role: 'user', content: 'uart' }] } },
  ];

  const merged = mergeLocalAndCloudSessions(localRows, cloudRows);
  assert.deepEqual(merged.map(r => r.sessionId), ['s-cloud-restored', 's-shared', 's-local-only']);
  assert.equal(merged.find(r => r.sessionId === 's-shared').snapshot.moduleName, 'cnt_v2');
});

test('buildServerDefaultProvider builds a valid sentinel provider profile when configured', () => {
  assert.equal(buildServerDefaultProvider({ configured: false }), null);
  const provider = buildServerDefaultProvider({
    configured: true,
    providerName: 'DeepSeek 云端默认',
    modelName: 'deepseek-chat',
    apiProtocol: 'chat_completions',
  });
  assert.equal(provider.id, SERVER_DEFAULT_PROVIDER_ID);
  assert.equal(provider.apiUrl, SERVER_DEFAULT_SENTINEL);
  assert.equal(provider.apiKey, SERVER_DEFAULT_SENTINEL);
  assert.equal(provider.selectedModel, 'deepseek-chat');
  assert.equal(provider.isServerDefault, true);
});

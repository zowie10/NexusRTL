import { safeUuid } from './uuid.js';
export const PROVIDER_STORAGE_KEY = 'nexus_providers_v1';
const LEGACY_KEYS = ['llm_api_url', 'llm_api_key', 'llm_model_name', 'llm_api_protocol'];
export const PROVIDER_PRESETS = [
  { name: 'DeepSeek', apiUrl: 'https://api.deepseek.com/v1', model: 'deepseek-flash' },
  { name: '小米 MiMo', apiUrl: 'https://api.xiaomimimo.com/v1', model: 'mimo-v2-flash' },
  { name: 'Kimi', apiUrl: 'https://api.moonshot.cn/v1', model: 'moonshot-v1-8k' },
  { name: 'GPT', apiUrl: 'https://api.openai.com/v1', model: 'gpt-4o' },
  { name: 'Gemini', apiUrl: 'https://generativelanguage.googleapis.com/v1beta/openai', model: 'gemini-2.5-flash' },
];
export function normalizeProvider(profile) {
  const models = [...new Set((profile.models || []).filter(model => typeof model === 'string').map(model => model.trim()).filter(Boolean))];
  const selectedModel = models.includes(profile.selectedModel) ? profile.selectedModel : models[0] || '';
  return { id: profile.id || safeUuid(), name: String(profile.name || '').trim(), apiUrl: String(profile.apiUrl || '').trim().replace(/\/+$/, ''), apiKey: String(profile.apiKey || '').trim(), apiProtocol: ['messages', 'responses'].includes(profile.apiProtocol) ? profile.apiProtocol : 'chat_completions', models, selectedModel };
}
export function providerConfig({ providers = [], activeProviderId = null }) {
  const active = providers.find(provider => provider.id === activeProviderId);
  return { providers, activeProviderId: active?.id || null, llmApiUrl: active?.apiUrl || '', llmApiKey: active?.apiKey || '', llmModelName: active?.selectedModel || '', llmApiProtocol: active?.apiProtocol || 'chat_completions', isAuthenticated: Boolean(active?.apiKey && active?.apiUrl && active?.selectedModel) };
}
export function persistProviders(config, storage = localStorage) {
  storage.setItem(PROVIDER_STORAGE_KEY, JSON.stringify({ version: 1, providers: config.providers, activeProviderId: config.activeProviderId }));
  for (const key of LEGACY_KEYS) storage.removeItem(key);
  return providerConfig(config);
}
export function loadProviders(storage = localStorage) {
  const stored = storage.getItem(PROVIDER_STORAGE_KEY);
  if (stored !== null) {
    let data;
    try { data = JSON.parse(stored); } catch { data = {}; }
    const providers = (Array.isArray(data?.providers) ? data.providers : []).filter(profile => profile && typeof profile === 'object').map(normalizeProvider);
    return persistProviders({ providers, activeProviderId: providers.some(provider => provider.id === data?.activeProviderId) ? data.activeProviderId : providers[0]?.id || null }, storage);
  }
  const key = storage.getItem('llm_api_key');
  const providers = key && key !== 'demo-key' ? [normalizeProvider({
    name: PROVIDER_PRESETS.find(preset => preset.apiUrl === storage.getItem('llm_api_url'))?.name || '自定义',
    apiUrl: storage.getItem('llm_api_url') || PROVIDER_PRESETS[0].apiUrl, apiKey: key,
    apiProtocol: storage.getItem('llm_api_protocol'), models: [storage.getItem('llm_model_name') || 'deepseek-flash'],
  })] : [];
  return persistProviders({ providers, activeProviderId: providers[0]?.id || null }, storage);
}
export function upsertProvider(config, profile) {
  const provider = normalizeProvider(profile);
  return providerConfig({ providers: config.providers.some(item => item.id === provider.id) ? config.providers.map(item => item.id === provider.id ? provider : item) : [...config.providers, provider], activeProviderId: provider.id });
}
export function selectProvider(config, id, model) {
  const provider = config.providers.find(item => item.id === id);
  if (!provider || !provider.models.includes(model)) return providerConfig(config);
  return providerConfig({ providers: config.providers.map(item => item.id === id ? { ...item, selectedModel: model } : item), activeProviderId: id });
}
export function deleteProvider(config, id) {
  const providers = config.providers.filter(item => item.id !== id);
  return providerConfig({ providers, activeProviderId: config.activeProviderId === id ? providers[0]?.id || null : config.activeProviderId });
}

/**
 * Merge the server-managed trial provider into the in-memory provider list.
 * Only user-owned (BYOK) providers are returned in `persisted` for localStorage,
 * so the trial sentinel credentials are never written to browser storage.
 */
export function mergeTrialProvider(config, trialProvider) {
  const trialId = trialProvider?.id || 'server-default';
  const userProviders = (config.providers || []).filter(item => item.id !== trialId);
  if (!trialProvider) {
    const activeProviderId = userProviders.some(item => item.id === config.activeProviderId)
      ? config.activeProviderId
      : userProviders[0]?.id || null;
    const state = providerConfig({ providers: userProviders, activeProviderId });
    return { state, persisted: state, userProviders };
  }
  const providers = [trialProvider, ...userProviders];
  let activeProviderId = config.activeProviderId;
  if (!providers.some(item => item.id === activeProviderId)) {
    activeProviderId = userProviders[0]?.id || trialProvider.id;
  }
  const state = providerConfig({ providers, activeProviderId });
  const persistedActive = userProviders.some(item => item.id === activeProviderId)
    ? activeProviderId
    : userProviders[0]?.id || null;
  const persisted = providerConfig({ providers: userProviders, activeProviderId: persistedActive });
  return { state, persisted, userProviders };
}

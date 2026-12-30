import { useState, useCallback, useEffect, useRef, useId } from 'react';
import { createPortal } from 'react-dom';
import { Check, Eye, EyeOff, RefreshCw, X, ShieldCheck, Plus, Trash2, ChevronDown } from 'lucide-react';
import { useNexus } from '../context/NexusContext';
import ModelPicker from './ModelPicker';
import GlassSelect from './GlassSelect';
import { PROVIDER_PRESETS } from '../data/providers';
import { SERVER_DEFAULT_PROVIDER_ID } from '../data/cloudSessions';
import './AuthModal.css';

const PRESETS = PROVIDER_PRESETS.map(preset => ({ ...preset, label: preset.name, url: preset.apiUrl }));
const PROVIDER_BADGE_COLORS = {
  DeepSeek: '#2563eb',
  '小米 MiMo': '#f97316',
  Kimi: '#0f172a',
  GPT: '#10a37f',
  OpenAI: '#10a37f',
  Gemini: '#4f46e5',
};
function providerBadgeColor(name = '') {
  return PROVIDER_BADGE_COLORS[name] || '#64748b';
}
function providerInitial(name = '') {
  const trimmed = name.trim();
  if (!trimmed) return 'C';
  if (/小米/i.test(trimmed)) return 'M';
  return trimmed[0].toUpperCase();
}
function ConfigMenu({ id, value, options, onChange, label, disabled = false, className = '' }) {
  return <GlassSelect plain id={id} label={label} value={value} options={options} onChange={onChange} disabled={disabled} className={className} />;
}

const COPY = {
  zh: {
    title: '模型', subtitle: '自定义模型使用你自己的密钥：填入各家的 API Key 即可在聊天里选用，仅保存到本地。', provider: '供应商', custom: '自定义',
    addProvider: '添加供应商',
    name: '名称', endpoint: '接口地址', compatible: '填写服务地址，并选择对应的接口协议。', key: 'API Key', keyPlaceholder: '粘贴服务商提供的 API Key',
    showKey: '显示 API Key', hideKey: '隐藏 API Key', model: '模型列表', modelPlaceholder: '输入或选择模型名称',
    configuredKey: '已配置 API Key', replaceKey: '更换', keepKey: '取消更换', keyPrivate: '已保存的密钥不在页面显示。',
    expandModels: '展开模型列表', collapseModels: '收起模型列表', availableModels: '可用模型',
    noMatch: '没有匹配的模型，可保留手动输入的名称。', noOptions: '暂无模型，请刷新列表或手动输入名称。',
    modelHint: '填写 Key 后可自动拉取，也可直接输入名称。', loading: '正在获取模型列表…', refresh: '拉取模型',
    modelFailed: '未能获取模型列表，可重试或手动输入。', noModels: '服务未返回可用模型，请手动输入。',
    modelCount: n => `${n} 个可用模型，可选择或输入名称。`, cancel: '取消', close: '关闭配置', done: '完成',
    protocol: '接口协议', testLabel: '连接测试', test: '测试连接', testing: '测试中…', testPassed: '连接成功',
    save: '保存', saved: '已保存', storage: '配置与 Key 仅保存在本地浏览器',
    invalidUrl: '请输入以 http:// 或 https:// 开头的 API 地址。',
    missingFields: '请填写 API Key 和模型名称。',
    networkError: '无法连接服务，请检查地址、网络和 API Key 后重试。',
    httpError: status => `服务返回 ${status}，请检查 API 地址、Key 和服务状态后重试。`,
  },
  en: {
    title: 'Models', subtitle: 'Use your own API keys: enter credentials for any provider to use them in chat, stored locally.', provider: 'Provider', custom: 'Custom',
    addProvider: 'Add provider',
    name: 'Name', endpoint: 'API URL', compatible: 'Enter your service URL and select its API protocol.', key: 'API Key', keyPlaceholder: 'Paste your provider’s API key',
    showKey: 'Show API key', hideKey: 'Hide API key', model: 'Models', modelPlaceholder: 'Type or select a model name',
    configuredKey: 'API key configured', replaceKey: 'Replace', keepKey: 'Cancel', keyPrivate: 'Your saved key is not displayed on this page.',
    expandModels: 'Show model list', collapseModels: 'Hide model list', availableModels: 'Available models',
    noMatch: 'No matching models. You can keep the name you entered.', noOptions: 'No models yet. Refresh the list or enter a name.',
    modelHint: 'Enter a key to fetch models, or type a name directly.', loading: 'Loading models…', refresh: 'Fetch models',
    modelFailed: 'Could not load models. Retry or enter a name manually.', noModels: 'No models returned. Enter a name manually.',
    modelCount: n => `${n} models available. Select or type a name.`, cancel: 'Cancel', close: 'Close settings', done: 'Done',
    protocol: 'API protocol', testLabel: 'Connection test', test: 'Test connection', testing: 'Testing…', testPassed: 'Connected',
    save: 'Save', saved: 'Saved', storage: 'Settings and keys are stored locally in this browser',
    invalidUrl: 'Enter an API URL starting with http:// or https://.',
    missingFields: 'Enter an API key and model name.',
    networkError: 'Could not connect. Check the URL, network and API key, then retry.',
    httpError: status => `The service returned ${status}. Check the URL, key and service status, then retry.`,
  },
};

export function SettingsModelsPane({ embedded = false, onClose, lang }) {
  const { state, providers, activeProviderId, saveProvider, removeProvider } = useNexus();
  const initialProvider = providers.find(provider => provider.id === activeProviderId);
  const [editingProviderId, setEditingProviderId] = useState(initialProvider?.id || null);
  const [providerName, setProviderName] = useState(initialProvider?.name || PRESETS[0].label);
  const [includedModels, setIncludedModels] = useState(initialProvider?.models || [PRESETS[0].model]);
  const t = COPY[lang ?? localStorage.getItem('nexus_lang')] || COPY.zh;
  const id = useId();
  const dialogRef = useRef(null);
  const keyRef = useRef(null);
  const closeTimer = useRef(null);
  const modelRequest = useRef(null);
  const testRequest = useRef(null);
  const [llmApiUrl, setLlmApiUrl] = useState(initialProvider?.apiUrl || PRESETS[0].url);
  const [keyDraft, setKeyDraft] = useState('');
  const [editingKey, setEditingKey] = useState(false);
  const editingProvider = providers.find(provider => provider.id === editingProviderId);
  const isTrialProvider = editingProvider?.id === SERVER_DEFAULT_PROVIDER_ID || llmApiUrl === '__SERVER_DEFAULT__';
  const savedKey = llmApiUrl.trim().replace(/\/+$/, '') === editingProvider?.apiUrl ? editingProvider.apiKey : '';
  const useSavedKey = Boolean(savedKey) && !editingKey;
  const apiKey = useSavedKey ? savedKey : keyDraft;
  const [modelName, setModelName] = useState(initialProvider?.selectedModel || PRESETS[0].model);
  const [showKey, setShowKey] = useState(false);
  const [error, setError] = useState('');
  const [apiProtocol, setApiProtocol] = useState(state.llmApiProtocol || 'chat_completions');
  const [testing, setTesting] = useState(false);
  const [testElapsed, setTestElapsed] = useState(0);
  const [testStatus, setTestStatus] = useState('idle');
  const [testError, setTestError] = useState('');
  const [success, setSuccess] = useState(false);
  const [closing, setClosing] = useState(false);
  const [configRemoved, setConfigRemoved] = useState(false);
  const [models, setModels] = useState([]);
  const [modelStatus, setModelStatus] = useState('idle');
  const [addMenuOpen, setAddMenuOpen] = useState(false);
  const addMenuRef = useRef(null);
  const selectedProvider = editingProviderId || `new:${PRESETS.find(p => p.url === llmApiUrl)?.url || 'custom'}`;
  const isZh = t === COPY.zh;

  useEffect(() => {
    if (!addMenuOpen) return undefined;
    const closeOutside = event => { if (!addMenuRef.current?.contains(event.target)) setAddMenuOpen(false); };
    const closeEsc = event => { if (event.key === 'Escape') setAddMenuOpen(false); };
    document.addEventListener('pointerdown', closeOutside);
    document.addEventListener('keydown', closeEsc);
    return () => {
      document.removeEventListener('pointerdown', closeOutside);
      document.removeEventListener('keydown', closeEsc);
    };
  }, [addMenuOpen]);

  const handleClose = useCallback(() => {
    if (embedded) { onClose?.(); return; }
    if (closeTimer.current) return;
    modelRequest.current?.abort();
    testRequest.current?.abort();
    const dialog = dialogRef.current;
    const visual = getComputedStyle(dialog);
    dialog.style.setProperty('--config-exit-opacity', visual.opacity);
    dialog.style.setProperty('--config-exit-transform', visual.transform);
    dialog.style.setProperty('--config-exit-dim', getComputedStyle(dialog, '::backdrop').backgroundColor);
    setClosing(true);
    const delay = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 220;
    closeTimer.current = setTimeout(() => onClose?.(), delay);
  }, [embedded, onClose]);

  useEffect(() => () => {
    const pendingModels = modelRequest.current;
    const pendingTest = testRequest.current;
    modelRequest.current = null;
    testRequest.current = null;
    pendingModels?.abort();
    pendingTest?.abort();
  }, []);

  useEffect(() => {
    if (embedded) return undefined;
    const dialog = dialogRef.current;
    const trigger = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    dialog.showModal();
    keyRef.current?.focus();
    document.body.style.overflow = 'hidden';
    return () => {
      clearTimeout(closeTimer.current);
      modelRequest.current?.abort();
      testRequest.current?.abort();
      if (dialog.open) dialog.close();
      document.body.style.overflow = previousOverflow;
      if (trigger?.isConnected) trigger.focus();
    };
  }, [embedded]);

  const fetchModels = useCallback(async () => {
    modelRequest.current?.abort();
    if (isTrialProvider) return;
    if (!/^https?:\/\//i.test(llmApiUrl.trim()) || !apiKey.trim() || apiKey === 'demo-key') return;
    const controller = new AbortController();
    modelRequest.current = controller;
    const timeout = setTimeout(() => controller.abort(), 8000);
    setModelStatus('loading');
    try {
      const res = await fetch(`${state.apiUrl}/models`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: controller.signal,
        body: JSON.stringify({ api_url: llmApiUrl.trim().replace(/\/+$/, ''), api_key: apiKey.trim(), model_name: modelName.trim(), api_protocol: apiProtocol }),
      });
      if (!res.ok) throw new Error(`${res.status}`);
      const data = await res.json();
      const list = [...new Set((data.data || []).map(m => m.id)
        .filter(name => typeof name === 'string' && !/embed|moderation|audio|tts|dall/i.test(name)))].sort();
      if (!controller.signal.aborted) {
        setModels(list);
        setModelStatus('loaded');
      }
    } catch {
      if (modelRequest.current === controller) setModelStatus('error');
    } finally {
      clearTimeout(timeout);
    }
  }, [llmApiUrl, apiKey, apiProtocol, modelName, state.apiUrl, isTrialProvider]);

  // 自动拉取可用模型（填写有效 URL 与 Key 后 550ms 防抖触发）
  useEffect(() => {
    if (isTrialProvider) return undefined;
    const trimmedUrl = llmApiUrl.trim();
    const trimmedKey = apiKey.trim();
    if (!/^https?:\/\//i.test(trimmedUrl) || trimmedKey.length < 8 || trimmedKey === 'demo-key') return undefined;
    const timer = setTimeout(() => { fetchModels(); }, 550);
    return () => clearTimeout(timer);
  }, [llmApiUrl, apiKey, apiProtocol, fetchModels, isTrialProvider]);

  // 连接测试实时计时反馈
  useEffect(() => {
    if (!testing) { setTestElapsed(0); return undefined; }
    const start = Date.now();
    setTestElapsed(0);
    const id = setInterval(() => setTestElapsed(Math.floor((Date.now() - start) / 1000)), 500);
    return () => clearInterval(id);
  }, [testing]);

  function resetFeedback() {
    modelRequest.current?.abort();
    modelRequest.current = null;
    setModels([]);
    setModelStatus('idle');
    testRequest.current?.abort();
    testRequest.current = null;
    setTesting(false);
    setTestStatus('idle');
    setTestError('');
    setError('');
    setSuccess(false);
  }

  function removeConfig() {
    if (!editingProviderId || isTrialProvider) return;
    if (editingProviderId) removeProvider(editingProviderId);
    selectProvider('new:custom');
    setConfigRemoved(true);
  }

  function selectProvider(value) {
    const existing = providers.find(provider => provider.id === value);
    const preset = PRESETS.find(p => `new:${p.url}` === value);
    setEditingProviderId(existing?.id || null);
    setProviderName(existing?.name || preset?.label || t.custom);
    setLlmApiUrl(existing?.apiUrl || preset?.url || '');
    setModelName(existing?.selectedModel || preset?.model || '');
    setIncludedModels(existing?.models || (preset ? [preset.model] : []));
    setApiProtocol(existing?.apiProtocol || 'chat_completions');
    setKeyDraft(''); setEditingKey(false); setShowKey(false); setConfigRemoved(false);
    resetFeedback();
  }

  function toggleModel(model) {
    if (isTrialProvider) return;
    setIncludedModels(current => current.includes(model) ? current.filter(item => item !== model) : [...current, model]);
    setSuccess(false);
  }

  function handleSubmit(event) {
    event.preventDefault();
    if (isTrialProvider) return;
    if (success) return;
    const base = llmApiUrl.trim().replace(/\/+$/, '');
    if (!/^https?:\/\//i.test(base)) { setError(t.invalidUrl); return; }
    if (!apiKey.trim() || !modelName.trim()) { setError(t.missingFields); return; }
    testRequest.current?.abort();
    testRequest.current = null;
    setTesting(false);
    const selectedModel = modelName.trim();
    const nextModels = [...new Set([...includedModels, selectedModel])];
    try {
      const result = saveProvider({ id: editingProviderId, name: providerName.trim(), apiUrl: base, apiKey: apiKey.trim(), apiProtocol, models: nextModels, selectedModel });
      setEditingProviderId(result.activeProviderId);
      setIncludedModels(nextModels);
    } catch {
      setError(isZh ? '浏览器存储失败，配置未保存，请重试。' : 'Browser storage failed. Settings were not saved. Retry.');
      return;
    }
    setKeyDraft('');
    setEditingKey(false);
    setShowKey(false);
    setError('');
    setSuccess(true);
    setConfigRemoved(false);
  }

  async function testConnection() {
    if (isTrialProvider) return;
    const base = llmApiUrl.trim().replace(/\/+$/, '');
    if (!/^https?:\/\//i.test(base)) { setTestError(t.invalidUrl); setTestStatus('error'); return; }
    if (!apiKey.trim() || !modelName.trim()) { setTestError(t.missingFields); setTestStatus('error'); return; }
    testRequest.current?.abort();
    const controller = new AbortController();
    testRequest.current = controller;
    const timeout = setTimeout(() => controller.abort(), 30000);
    setTestError('');
    setTestStatus('testing');
    setTesting(true);
    try {
      const res = await fetch(`${state.apiUrl}/test-connection`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: controller.signal,
        body: JSON.stringify({ api_url: base, api_key: apiKey.trim(), model_name: modelName.trim(), api_protocol: apiProtocol }),
      });
      const data = await res.json();
      if (testRequest.current !== controller || controller.signal.aborted) return;
      if (!res.ok || !(data.success === true || data.status === 'success')) throw new Error(data.error || data.error_detail || t.httpError(res.status));
      setTestStatus('success');
    } catch (error) {
      if (testRequest.current !== controller || closeTimer.current) return;
      setTestStatus('error');
      setTestError(error.name === 'AbortError' ? t.networkError : error.message || t.networkError);
    } finally {
      clearTimeout(timeout);
      if (testRequest.current === controller) setTesting(false);
    }
  }

  const modelHint = modelStatus === 'loading' ? t.loading
    : modelStatus === 'error' ? t.modelFailed
      : modelStatus === 'loaded' ? (models.length ? t.modelCount(models.length) : t.noModels) : t.modelHint;

  const content = <>
      <header className="mc-header">
        <div><h2 id={`${id}-title`}>{t.title}</h2><p id={`${id}-description`}>{t.subtitle}</p></div>
        {!embedded && <button type="button" className="model-config-icon ws-settings-close" onClick={handleClose} aria-label={t.close}><X size={16} /></button>}
      </header>
      <form className="mc-form" onSubmit={handleSubmit}>
        {/* Top horizontal provider pill bar */}
        <div className="mc-provider-bar" role="toolbar" aria-label={t.provider}>
          <button type="button" className="mc-pill mc-pill-icon" onClick={fetchModels}
            disabled={!apiKey.trim() || !llmApiUrl.trim() || modelStatus === 'loading'}
            title={t.refresh} aria-label={t.refresh}>
            <RefreshCw size={14} className={modelStatus === 'loading' ? 'model-config-spin' : ''} />
          </button>

          <div className="mc-add-wrap" ref={addMenuRef}>
            <button type="button" className="mc-pill mc-pill-add" aria-haspopup="menu" aria-expanded={addMenuOpen}
              onClick={() => setAddMenuOpen(open => !open)}>
              <Plus size={14} /><span>{t.addProvider}</span><ChevronDown size={13} className={addMenuOpen ? 'is-open' : ''} />
            </button>
            {addMenuOpen && (
              <div className="mc-add-menu" role="menu" aria-label={t.addProvider}>
                {[...PRESETS, { label: t.custom, url: 'custom' }].map(p => (
                  <button key={p.url} type="button" role="menuitem" className="mc-add-option"
                    onClick={() => { selectProvider(`new:${p.url}`); setAddMenuOpen(false); }}>
                    <span className="mc-provider-dot" style={{ background: providerBadgeColor(p.label) }}>{providerInitial(p.label)}</span>
                    <span className="mc-add-option-name">{p.label}</span>
                    {p.url !== 'custom' && <span className="mc-add-option-model">{p.model}</span>}
                  </button>
                ))}
              </div>
            )}
          </div>

          {providers.map(provider => (
            <button type="button" key={provider.id}
              className={`mc-pill mc-pill-provider ${selectedProvider === provider.id ? 'is-active' : ''}`}
              aria-pressed={selectedProvider === provider.id}
              onClick={() => selectProvider(provider.id)}>
              <span className="mc-provider-dot" style={{ background: providerBadgeColor(provider.name) }}>{providerInitial(provider.name)}</span>
              <span>{provider.name}</span>
            </button>
          ))}

          {!editingProviderId && (
            <button type="button" className="mc-pill mc-pill-provider is-active is-draft" aria-pressed="true">
              <span className="mc-provider-dot" style={{ background: providerBadgeColor(providerName) }}>{providerInitial(providerName)}</span>
              <span>{providerName || t.custom}</span>
            </button>
          )}
        </div>

        {/* Main horizontal two-column form card */}
        {llmApiUrl === '__SERVER_DEFAULT__' && (
          <div className="mb-3 rounded-xl border border-blue-500/20 bg-blue-50/70 dark:bg-blue-950/30 px-3.5 py-2.5 text-xs text-blue-700 dark:text-blue-200 leading-relaxed">
            {isZh
              ? '产品免费试用通道：每人限体验 1 次完整硬件设计流程（NL → IR → 静态检查 → RTL → 仿真）。试用结束后点击上方「+ 添加供应商」填入您自己的 API Key 即可无限使用。'
              : 'Free product trial: limited to 1 complete hardware design flow per visitor. Click "+ Add Provider" above to configure your own API Key for unlimited use.'}
          </div>
        )}
        <div className="mc-card" onChange={() => setSuccess(false)}>
          <div className="mc-row">
            <label className="mc-row-label" htmlFor={`${id}-name`}>{t.name}</label>
            <div className="mc-row-control">
              <input id={`${id}-name`} required value={providerName} onChange={e => setProviderName(e.target.value)} autoComplete="off" readOnly={isTrialProvider} aria-readonly={isTrialProvider || undefined} />
            </div>
          </div>

          <div className="mc-row">
            <label className="mc-row-label" htmlFor={`${id}-url`}>{t.endpoint}</label>
            <div className="mc-row-control">
              {llmApiUrl === '__SERVER_DEFAULT__' ? (
                <input id={`${id}-url`} type="text" readOnly value={isZh ? '云端试用通道（每人限 1 次完整流程）' : 'Cloud Trial Channel (1 flow / visitor)'} className="opacity-75 cursor-default" />
              ) : (
                <input id={`${id}-url`} type="url" required value={llmApiUrl} placeholder="https://api.example.com/v1" autoComplete="off" spellCheck={false}
                  onChange={e => {
                    setLlmApiUrl(e.target.value); setKeyDraft(''); setEditingKey(false); setShowKey(false); resetFeedback();
                  }} />
              )}
            </div>
          </div>

          <div className="mc-row">
            <span className="mc-row-label" id={`${id}-protocol-label`}>{t.protocol}</span>
            <div className="mc-row-control">
              <ConfigMenu id={`${id}-protocol`} label={t.protocol} value={apiProtocol} disabled={isTrialProvider}
                onChange={value => { setApiProtocol(value); resetFeedback(); }}
                options={[{ value: 'chat_completions', label: isZh ? '/chat/completions (OpenAI 兼容格式)' : '/chat/completions (OpenAI compatible)' },
                  { value: 'messages', label: isZh ? '/messages (Anthropic 格式)' : '/messages (Anthropic format)' },
                  { value: 'responses', label: '/responses (OpenAI Responses)' }]}/>
            </div>
          </div>

          <div className="mc-row">
            {useSavedKey ? <span className="mc-row-label">{t.key}</span> : <label className="mc-row-label" htmlFor={`${id}-key`}>{t.key}</label>}
            <div className="mc-row-control">
              {isTrialProvider ? (
                <div className="mc-key-saved">
                  <span><ShieldCheck size={15} aria-hidden="true" />{isZh ? '服务端托管，只读' : 'Managed by server (read-only)'}</span>
                </div>
              ) : useSavedKey ? (
                <div className="mc-key-saved">
                  <span><ShieldCheck size={15} aria-hidden="true" />{t.configuredKey}</span>
                  <button type="button" onClick={() => { setEditingKey(true); setSuccess(false); resetFeedback(); }}>{t.replaceKey}</button>
                </div>
              ) : (
                <div className="mc-key-input" onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget)) setShowKey(false); }}>
                  <input ref={keyRef} id={`${id}-key`} type={showKey ? 'text' : 'password'} required value={keyDraft}
                    placeholder={t.keyPlaceholder} autoComplete="new-password" spellCheck={false}
                    onChange={e => { setKeyDraft(e.target.value); resetFeedback(); }} />
                  <div className="mc-key-actions">
                    {savedKey && editingKey && <button type="button" className="mc-key-cancel" onClick={() => {
                      setKeyDraft(''); setEditingKey(false); setShowKey(false); resetFeedback();
                    }}>{t.keepKey}</button>}
                    <button type="button" className="mc-eye-btn" aria-label={showKey ? t.hideKey : t.showKey} aria-pressed={showKey}
                      onClick={() => setShowKey(!showKey)}>{showKey ? <EyeOff size={15} /> : <Eye size={15} />}</button>
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="mc-row mc-row-test">
            <span className="mc-row-label">{t.testLabel}</span>
            <div className="mc-row-control mc-test-inline">
              {isTrialProvider ? (
                <span className="mc-hint">{isZh ? '试用通道由服务端提供，不可修改或更换 API Key。' : 'Trial channel is provided by the server and cannot be edited.'}</span>
              ) : (
                <>
                  {testStatus === 'success' && <span className="mc-test-status is-success" role="status"><Check size={14} />{t.testPassed}</span>}
                  {testStatus === 'testing' && <span className="mc-test-status" role="status"><span className="mc-pulse-dot" />{t.testing}{testElapsed > 0 ? ` ${testElapsed}s` : ''}</span>}
                  {testStatus === 'error' && <span className="mc-test-status is-error" role="alert">{testError}</span>}
                  <button type="button" className="mc-test-btn" disabled={testing || success} onClick={testConnection}>
                    {testing && <RefreshCw size={13} className="model-config-spin" />}{testing ? `${t.testing}${testElapsed > 0 ? ` ${testElapsed}s` : ''}` : t.test}
                  </button>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Model list card */}
        <div className="mc-models-section">
          <div className="mc-models-head">
            <label htmlFor={`${id}-model`}>{t.model}</label>
            <div className="mc-models-head-actions">
              <button type="button" className="mc-mini-btn" onClick={fetchModels}
                disabled={isTrialProvider || !apiKey.trim() || !llmApiUrl.trim() || modelStatus === 'loading'}>
                <RefreshCw size={12} className={modelStatus === 'loading' ? 'model-config-spin' : ''} />
                <span>{t.refresh}</span>
              </button>
              {!isTrialProvider && modelName.trim() && !includedModels.includes(modelName.trim()) && (
                <button type="button" className="mc-mini-btn is-primary" onClick={() => toggleModel(modelName.trim())}>
                  <Plus size={12} /><span>{isZh ? '添加模型' : 'Add model'}</span>
                </button>
              )}
            </div>
          </div>

          <div className="mc-card mc-models-card">
            <ModelPicker key={llmApiUrl} id={`${id}-model`} value={modelName} models={[...new Set([...includedModels, ...models])]} copy={t} disabled={isTrialProvider}
              placeholder={t.modelPlaceholder} describedBy={`${id}-model-hint`}
              onChange={value => {
                setModelName(value); setError(''); setSuccess(false);
                testRequest.current?.abort(); testRequest.current = null;
                setTesting(false); setTestStatus('idle'); setTestError('');
              }} />
            <p id={`${id}-model-hint`} className="mc-hint" role="status">{modelHint}</p>

            {includedModels.length > 0 && (
              <div className="mc-model-chips" aria-label={isZh ? '已保存模型' : 'Included models'}>
                {includedModels.map(model => (
                  <div key={model} className={`mc-model-chip ${modelName === model ? 'is-selected' : ''}`}>
                    <button type="button" aria-pressed={modelName === model} onClick={() => { setModelName(model); resetFeedback(); }}>
                      {modelName === model && <Check size={12} />}
                      <span>{model}</span>
                    </button>
                    {!isTrialProvider && <button type="button" className="mc-model-chip-del" aria-label={`${isZh ? '移除模型' : 'Remove model'} ${model}`}
                      onClick={() => { toggleModel(model); if (modelName === model) setModelName(includedModels.find(item => item !== model) || ''); }}>
                      <X size={12} />
                    </button>}
                  </div>
                ))}
              </div>
            )}

            {models.length > 0 && (
              <div className="mc-discovered">
                <span>{isZh ? '从接口拉取的模型（勾选加入）' : 'Fetched models (check to include)'}</span>
                <div className="mc-discovered-list">
                  {models.map(model => (
                    <label key={model}>
                      <input type="checkbox" checked={includedModels.includes(model)} onChange={() => {
                        toggleModel(model);
                        if (includedModels.includes(model) && modelName === model) setModelName(includedModels.find(item => item !== model) || '');
                        else if (!modelName) setModelName(model);
                      }} />
                      <span>{model}</span>
                    </label>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {error && <p className="mc-banner is-error" role="alert">{error}</p>}
        {configRemoved && !success && <p className="mc-banner" role="status">{isZh ? '供应商及密钥已从本浏览器删除。' : 'Provider deleted from this browser.'}</p>}
        {success && <p className="mc-banner is-success" role="status"><Check size={14} />{t.saved}</p>}

        {/* Floating sticky bottom action bar */}
        <footer className="mc-sticky-footer">
          {editingProviderId && !isTrialProvider ? (
            <button type="button" className="mc-delete-btn" onClick={() => removeConfig()}>
              <Trash2 size={14} /><span>{isZh ? '删除供应商' : 'Delete provider'}</span>
            </button>
          ) : (
            <p className="mc-privacy-note"><ShieldCheck size={14} aria-hidden="true" /><span>{isTrialProvider ? (isZh ? '试用通道配置由服务端托管，只读' : 'Trial channel is managed by the server (read-only)') : t.storage}</span></p>
          )}
          <div className="mc-footer-actions">
            {(!embedded || onClose) && <button type="button" className="mc-cancel-btn" onClick={handleClose}>{success ? t.done : t.cancel}</button>}
            {!isTrialProvider && <button type="submit" className="mc-save-btn" disabled={success}>
              {success && <Check size={14} />}
              <span>{success ? t.saved : t.save}</span>
            </button>}
          </div>
        </footer>
      </form>
    </>;

  if (embedded) return <div className="model-config model-config-editor model-config-embedded">{content}</div>;
  return createPortal(
    <dialog ref={dialogRef} className={`model-config model-config-editor ${closing ? 'is-closing' : ''}`}
      aria-labelledby={`${id}-title`} aria-describedby={`${id}-description`}
      onCancel={e => { e.preventDefault(); handleClose(); }}
      onKeyDown={e => {
        if (e.key !== 'Tab') return;
        const controls = [...e.currentTarget.querySelectorAll('button, input, select')]
          .filter(el => !el.matches(':disabled') && el.getClientRects().length > 0);
        const first = controls[0];
        const last = controls.at(-1);
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last?.focus(); }
        if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first?.focus(); }
      }}
      onClick={e => {
        if (e.target !== e.currentTarget) return;
        const bounds = e.currentTarget.getBoundingClientRect();
        if (e.clientX < bounds.left || e.clientX > bounds.right || e.clientY < bounds.top || e.clientY > bounds.bottom) handleClose();
      }}>
      {content}
    </dialog>, document.body,
  );
}

export default function AuthModal(props) {
  return <SettingsModelsPane {...props} />;
}

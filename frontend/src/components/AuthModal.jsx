import { useState, useCallback, useEffect, useRef } from 'react';
import { useNexus } from '../context/NexusContext';
import { Key, Globe, Eye, EyeOff, Zap, Bot, ChevronDown, RefreshCw, Check } from 'lucide-react';

/**
 * AuthModal — BYOK 配置弹窗
 * 填 API 地址 + Key → 自动拉取可用模型列表。
 */
export default function AuthModal() {
  const { state, authenticate, startDemo } = useNexus();
  const [llmApiUrl, setLlmApiUrl] = useState(state.llmApiUrl);
  const [apiKey, setApiKey] = useState(state.llmApiKey);
  const [modelName, setModelName] = useState(state.llmModelName);
  const [showKey, setShowKey] = useState(false);
  const [error, setError] = useState('');

  // 模型列表
  const [models, setModels] = useState([]);
  const [loadingModels, setLoadingModels] = useState(false);
  const [showDropdown, setShowDropdown] = useState(false);
  const dropdownRef = useRef(null);

  const apiUrl = state.apiUrl || 'http://localhost:8080/api';

  // ── 拉取模型列表 ──
  const fetchModels = useCallback(async () => {
    if (!llmApiUrl.trim() || !apiKey.trim() || apiKey === 'demo-key') return;

    setLoadingModels(true);
    try {
      const base = llmApiUrl.trim().replace(/\/+$/, '');
      const res = await fetch(`${base}/models`, {
        headers: { Authorization: `Bearer ${apiKey.trim()}` },
      });
      if (!res.ok) throw new Error(`${res.status}`);

      const data = await res.json();
      const list = (data.data || [])
        .map(m => m.id)
        .filter(id => !id.includes('embed') && !id.includes('moderation') && !id.includes('audio') && !id.includes('tts') && !id.includes('dall'))
        .sort();
      setModels(list);

      // 如果当前 modelName 不在列表中且列表不为空，自动选第一个
      if (list.length > 0 && !list.includes(modelName)) {
        setModelName(list.includes('deepseek-chat') ? 'deepseek-chat'
          : list.includes('gpt-4o') ? 'gpt-4o'
          : list[0]);
      }
    } catch {
      // 拉取失败不报错，用户仍可手动输入
      setModels([]);
    } finally {
      setLoadingModels(false);
    }
  }, [llmApiUrl, apiKey, modelName]);

  // API Key 变化时防抖拉取
  const timerRef = useRef(null);
  useEffect(() => {
    if (timerRef.current) clearTimeout(timerRef.current);
    if (apiKey.trim() && llmApiUrl.trim()) {
      timerRef.current = setTimeout(fetchModels, 800);
    }
    return () => { if (timerRef.current) clearTimeout(timerRef.current); };
  }, [apiKey, llmApiUrl]); // eslint-disable-line

  // 点击外部关闭下拉
  useEffect(() => {
    const handler = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setShowDropdown(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!llmApiUrl.trim()) { setError('请输入 API 地址'); return; }
    if (!apiKey.trim()) { setError('请输入 API Key'); return; }
    if (!modelName.trim()) { setError('请选择或输入模型名称'); return; }
    setError('');
    authenticate(llmApiUrl.trim(), apiKey.trim(), modelName.trim(), apiUrl);
  };

  const handleDemo = () => {
    startDemo();
  };

  const quickPresets = [
    { label: 'DeepSeek', url: 'https://api.deepseek.com/v1', model: 'deepseek-chat' },
    { label: 'OpenAI', url: 'https://api.openai.com/v1', model: 'gpt-4o' },
    { label: '硅基流动', url: 'https://api.siliconflow.cn/v1', model: 'deepseek-ai/DeepSeek-V3' },
    { label: '阿里百炼', url: 'https://dashscope.aliyuncs.com/compatible-mode/v1', model: 'qwen-plus' },
    { label: '智谱 GLM', url: 'https://open.bigmodel.cn/api/paas/v4', model: 'glm-4-plus' },
    { label: 'Moonshot', url: 'https://api.moonshot.cn/v1', model: 'moonshot-v1-8k' },
    { label: 'OpenRouter', url: 'https://openrouter.ai/api/v1', model: 'openai/gpt-4o' },
    { label: 'Ollama', url: 'http://localhost:11434/v1', model: 'llama3' },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-nexus-950/60 backdrop-blur-sm">
      {/* 动态极光光晕 */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute w-[800px] h-[800px] rounded-full bg-blue-500/30 blur-[120px]"
          style={{top:'-35%',left:'-20%',animation:'drift 8s ease-in-out infinite'}} />
        <div className="absolute w-[700px] h-[700px] rounded-full bg-purple-500/30 blur-[120px]"
          style={{bottom:'-25%',right:'-15%',animation:'drift 10s ease-in-out 2s infinite reverse'}} />
        <div className="absolute w-[600px] h-[600px] rounded-full bg-cyan-400/25 blur-[100px]"
          style={{top:'40%',left:'60%',animation:'drift 9s ease-in-out 5s infinite'}} />
        <div className="absolute w-[400px] h-[400px] rounded-full bg-indigo-400/20 blur-[80px]"
          style={{top:'20%',left:'30%',animation:'drift 7s ease-in-out 3s infinite'}} />
        {/* 小光点 */}
        <div className="absolute w-[4px] h-[4px] rounded-full bg-blue-300/70" style={{top:'25%',left:'75%',animation:'float 4s ease-in-out infinite'}} />
        <div className="absolute w-[3px] h-[3px] rounded-full bg-purple-300/70" style={{top:'70%',left:'20%',animation:'float 5s ease-in-out 2s infinite'}} />
        <div className="absolute w-[5px] h-[5px] rounded-full bg-cyan-300/60" style={{top:'50%',left:'85%',animation:'float 3.5s ease-in-out 1s infinite'}} />
        <div className="absolute w-[3px] h-[3px] rounded-full bg-white/50" style={{top:'15%',left:'40%',animation:'float 4.5s ease-in-out 3s infinite'}} />
        <div className="absolute w-[2px] h-[2px] rounded-full bg-amber-300/50" style={{top:'60%',left:'10%',animation:'float 5.5s ease-in-out 4s infinite'}} />
      </div>

      <div className="relative glass-panel rounded-2xl w-full max-w-lg mx-4 p-8 shadow-2xl card-entrance">
        <div className="flex items-center gap-3 mb-8">
          <img src="/logo.png" alt="NexusRTL Logo" className="w-12 h-12 rounded-lg object-contain" />
          <div>
            <h1 className="text-xl font-bold text-nexus-200 tracking-tight">NexusRTL</h1>
            <p className="text-xs text-nexus-600">结构化硬件自动化设计平台 v0.1</p>
          </div>
        </div>

        <h2 className="text-lg font-semibold text-nexus-200 mb-6">🔑 连接大模型</h2>

        <form onSubmit={handleSubmit} className="space-y-5">
          {/* 快捷预设 */}
          <div className="flex gap-2 flex-wrap">
            {quickPresets.map(p => (
              <button
                key={p.label}
                type="button"
                onClick={() => {
                  setLlmApiUrl(p.url);
                  setModelName(p.model);
                }}
                className="px-3 py-1.5 text-xs rounded-lg border border-nexus-700 text-nexus-400
                           hover:border-accent-blue hover:text-accent-blue hover:bg-accent-blue/5
                           transition-all duration-200"
              >
                {p.label}
              </button>
            ))}
          </div>

          {/* API 地址 */}
          <div>
            <label className="flex items-center gap-2 text-sm font-medium text-nexus-400 mb-2">
              <Globe className="w-4 h-4 text-accent-green" />
              API 地址
            </label>
            <input
              type="text"
              value={llmApiUrl}
              onChange={(e) => setLlmApiUrl(e.target.value)}
              placeholder="https://api.deepseek.com/v1"
              className="w-full px-4 py-2.5 bg-nexus-900 border border-nexus-700 rounded-lg
                         text-nexus-200 placeholder-nexus-600 font-mono text-sm
                         focus:border-accent-blue focus:outline-none input-glow
                         transition-all duration-200"
            />
            <p className="mt-1 text-xs text-nexus-600">兼容 OpenAI 接口的地址均可，也支持第三方中转站（API2D、Deepbricks 等）</p>
          </div>
          <div>
            <label className="flex items-center gap-2 text-sm font-medium text-nexus-400 mb-2">
              <Key className="w-4 h-4 text-accent-blue" />
              API Key
            </label>
            <div className="relative">
              <input
                type={showKey ? 'text' : 'password'}
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                placeholder="sk-xxxxxxxxxxxxxxxx"
                className="w-full px-4 py-2.5 pr-10 bg-nexus-900 border border-nexus-700 rounded-lg
                           text-nexus-200 placeholder-nexus-600 font-mono text-sm
                           focus:border-accent-blue focus:outline-none input-glow
                           transition-all duration-200"
              />
              <button
                type="button"
                onClick={() => setShowKey(!showKey)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-nexus-600
                           hover:text-nexus-400 transition-colors"
              >
                {showKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {/* 模型选择 */}
          <div>
            <label className="flex items-center gap-2 text-sm font-medium text-nexus-400 mb-2">
              <Bot className="w-4 h-4 text-accent-blue" />
              模型名称
              {loadingModels && (
                <RefreshCw className="w-3 h-3 text-accent-blue animate-spin" />
              )}
            </label>

            {/* 自定义下拉 */}
            <div className="relative" ref={dropdownRef}>
              <div className="relative">
                <input
                  type="text"
                  value={modelName}
                  onChange={(e) => {
                    setModelName(e.target.value);
                    setShowDropdown(false);
                  }}
                  onFocus={() => models.length > 0 && setShowDropdown(true)}
                  placeholder={loadingModels ? '加载中...' : 'deepseek-chat'}
                  className="w-full px-4 py-2.5 pr-16 bg-nexus-900 border border-nexus-700 rounded-lg
                             text-nexus-200 placeholder-nexus-600 font-mono text-sm
                             focus:border-accent-blue focus:outline-none input-glow
                             transition-all duration-200"
                />
                {/* 手动刷新按钮 */}
                <button
                  type="button"
                  onClick={fetchModels}
                  disabled={!apiKey.trim() || loadingModels}
                  className="absolute right-9 top-1/2 -translate-y-1/2 text-nexus-600
                             hover:text-nexus-400 disabled:opacity-30 transition-colors"
                  title="重新获取模型列表"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loadingModels ? 'animate-spin' : ''}`} />
                </button>
                {/* 下拉箭头 */}
                {models.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setShowDropdown(!showDropdown)}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-nexus-600
                               hover:text-nexus-400 transition-colors"
                  >
                    <ChevronDown className={`w-4 h-4 transition-transform ${showDropdown ? 'rotate-180' : ''}`} />
                  </button>
                )}
              </div>

              {/* 下拉列表 */}
              {showDropdown && models.length > 0 && (
                <div className="absolute z-10 mt-1 w-full max-h-48 overflow-y-auto
                                bg-nexus-900 border border-nexus-700 rounded-lg shadow-xl">
                  {models.map(m => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => { setModelName(m); setShowDropdown(false); }}
                      className={`w-full flex items-center gap-2 px-4 py-2 text-sm text-left
                                  hover:bg-accent-blue/10 hover:text-nexus-200 transition-colors
                                  ${m === modelName ? 'text-accent-blue bg-accent-blue/5' : 'text-nexus-400'}`}
                    >
                      {m === modelName && <Check className="w-3.5 h-3.5 shrink-0" />}
                      <span className={m === modelName ? '' : 'ml-[22px]'}>{m}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {models.length > 0 && (
              <p className="mt-1 text-xs text-nexus-600">
                已获取 {models.length} 个可用模型，可输入也可从下拉选择
              </p>
            )}
            {models.length === 0 && !loadingModels && apiKey.trim() && (
              <p className="mt-1 text-xs text-nexus-600">
                填写 Key 后自动拉取模型列表，也可手动输入
              </p>
            )}
          </div>

          {error && (
            <div className="px-4 py-2.5 bg-accent-red/10 border border-accent-red/30 rounded-lg text-accent-red text-sm">
              {error}
            </div>
          )}

          <div className="flex gap-3 pt-2" style={{animation:'cardEnter 0.4s cubic-bezier(0.34,1.56,0.64,1) 0.15s both'}}>
            <button
              type="submit"
              className="flex-1 px-6 py-2.5 bg-gradient-to-r from-accent-blue to-accent-cyan
                         text-nexus-950 font-semibold rounded-lg text-sm
                         hover:shadow-glow-blue hover:brightness-110
                         active:scale-[0.98] transition-all duration-200"
            >
              连接并进入
            </button>
            <button
              type="button"
              onClick={handleDemo}
              className="flex items-center gap-2 px-5 py-2.5 border border-nexus-700
                         text-nexus-400 font-medium rounded-lg text-sm
                         hover:border-nexus-600 hover:text-nexus-200
                         active:scale-[0.98] transition-all duration-200"
            >
              <Zap className="w-4 h-4" />
              演示模式
            </button>
          </div>
        </form>

        <p className="mt-6 text-xs text-nexus-600 text-center">
          API Key 仅存储在浏览器本地
        </p>
      </div>
    </div>
  );
}

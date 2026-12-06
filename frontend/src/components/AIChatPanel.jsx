import { useState, useRef, useEffect, useCallback } from 'react';
import { useNexus } from '../context/NexusContext';
import { X, Send, Copy, Check, Sparkles, Loader2, Square, Trash2 } from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import './AIChatPanel.css';
import ProviderModelPicker from './ProviderModelPicker';

const INITIAL_MESSAGES = [{ id: 'c0', role: 'assistant', content: '你好！我是 NexusRTL AI 助手。我可以帮你解答硬件设计问题、解释 RTL 代码、优化设计思路。请随时提问。' }];

const ENGLISH_GREETING = 'Hi! I’m the NexusRTL AI assistant. Ask me about hardware design, RTL code, or ways to improve your design.';

export default function AIChatPanel({ open, onClose, onConfigure, lang = 'zh' }) {
  const en = lang === 'en';
  const { state, providers, activeProviderId, setWorkspaceUI, sessionFetch, isSessionVisible: isSessionCurrent } = useNexus();
  const messages = state.workspaceUI?.assistantMessages || INITIAL_MESSAGES;
  const messagesRef = useRef(messages);
  messagesRef.current = messages;
  const setMessages = useCallback(value => { if (!isSessionCurrent()) return; messagesRef.current = typeof value === 'function' ? value(messagesRef.current) : value; setWorkspaceUI({ assistantMessages: messagesRef.current }); }, [isSessionCurrent, setWorkspaceUI]);
  const input = state.workspaceUI?.assistantInput || '';
  const setInput = useCallback(value => setWorkspaceUI({ assistantInput: value }), [setWorkspaceUI]);
  const [loading, setLoading] = useState(false);
  const [copiedId, setCopiedId] = useState(null);
  const bottomRef = useRef(null);
  const abortRef = useRef(null);

  // Independent model selection: defaults to workspace model, never mutates workspace/design model.
  const assistantOverride = state.workspaceUI?.assistantModel || null;
  const overrideProvider = assistantOverride ? providers.find(p => p.id === assistantOverride.providerId) : null;
  const hasValidOverride = Boolean(overrideProvider?.apiUrl && overrideProvider?.apiKey && overrideProvider?.models?.includes(assistantOverride?.model));
  const workspaceProvider = providers.find(p => p.id === activeProviderId);
  const effectiveProvider = hasValidOverride ? overrideProvider : workspaceProvider;
  const effectiveProviderId = hasValidOverride ? overrideProvider.id : activeProviderId;
  const effectiveModel = hasValidOverride ? assistantOverride.model : state.llmModelName;
  const effectiveApiUrl = effectiveProvider?.apiUrl || state.llmApiUrl;
  const effectiveApiKey = effectiveProvider?.apiKey || state.llmApiKey;
  const effectiveApiProtocol = effectiveProvider?.apiProtocol || state.llmApiProtocol;

  useEffect(() => {
    const list = bottomRef.current?.parentElement;
    if (open && list) list.scrollTo({ top: list.scrollHeight, behavior: 'smooth' });
  }, [messages, open]);

  useEffect(() => () => { abortRef.current?.abort(); }, []);

  const stopGenerating = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    setLoading(false);
  }, []);

  const send = useCallback(async () => {
    const text = input.trim();
    if (!text || loading) return;
    const userMsg = { id: 'u' + Date.now(), role: 'user', content: text };
    setMessages(prev => [...prev, userMsg]);
    setInput('');
    setLoading(true);

    const aiMsg = { id: 'a' + Date.now(), role: 'assistant', content: '' };
    setMessages(prev => [...prev, aiMsg]);

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const res = await sessionFetch(`${state.apiUrl}/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          api_url: effectiveApiUrl, api_key: effectiveApiKey,
          model_name: effectiveModel, api_protocol: effectiveApiProtocol,
          messages: [
            { role: 'system', content: 'Reply in the language of the latest user question. Use Chinese for a Chinese question and English for an English question. Preserve code and technical identifiers as written.' },
            ...[...messages, userMsg].filter(m => m.id !== 'c0' && !m.failed).map(m => ({ role: m.role, content: m.content })),
          ],
        }),
      });
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let fullContent = '';
      while (true) {
        const { done, value } = await reader.read();
        if (!isSessionCurrent()) return;
        if (done) break;
        const text = decoder.decode(value, { stream: true });
        const lines = text.split('\n');
        for (const line of lines) {
          if (line.startsWith('data: ')) {
            try {
              const chunk = JSON.parse(line.slice(6));
              if (chunk.content) {
                fullContent += chunk.content;
                setMessages(prev => {
                  const updated = [...prev];
                  const last = updated[updated.length - 1];
                  updated[updated.length - 1] = { ...last, content: fullContent };
                  return updated;
                });
              }
              if (chunk.error) {
                fullContent += '\n❌ ' + chunk.error;
              }
            } catch { continue; }
          }
        }
      }
    } catch (err) {
      if (err?.name === 'AbortError') {
        setMessages(prev => {
          const updated = [...prev];
          const last = updated.at(-1);
          if (last && !last.content) {
            updated[updated.length - 1] = { ...last, content: en ? 'Stopped.' : '已暂停生成。' };
          }
          return updated;
        });
      } else {
        setMessages(prev => {
          const updated = [...prev];
          updated[updated.length - 1] = { ...updated.at(-1), failed: true };
          return updated;
        });
      }
    } finally {
      if (abortRef.current === controller) abortRef.current = null;
      setLoading(false);
    }
  }, [input, loading, messages, state.apiUrl, effectiveApiUrl, effectiveApiKey, effectiveModel, effectiveApiProtocol, isSessionCurrent, sessionFetch, setInput, setMessages, en]);

  const handleKeyDown = e => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); }
  };
  const copyCode = async (text) => { await navigator.clipboard.writeText(text); setCopiedId(text); setTimeout(() => setCopiedId(null), 2000); };

  const markdownComponents = {
    a: ({ href, title, children }) => (
      <a href={href} title={title} target="_blank" rel="noopener noreferrer">{children}</a>
    ),
    table: ({ children }) => (
      <div className="ai-chat-table-scroll" tabIndex={0} role="region" aria-label={en ? 'Scrollable table' : '表格，可横向滚动'}>
        <table>{children}</table>
      </div>
    ),
    pre: ({ children }) => {
      const code = String(children.props.children ?? '');
      const language = children.props.className?.replace(/^language-/, '') || 'code';
      return (
        <div className="ai-chat-code-block">
          <div className="ai-chat-code-header">
            <span>{language}</span>
            <button type="button" onClick={() => copyCode(code)} aria-label={en ? 'Copy code' : '复制代码'}>
              {copiedId === code ? <Check className="w-3 h-3 text-accent-green" /> : <Copy className="w-3 h-3" />}
              {copiedId === code ? (en ? 'Copied' : '已复制') : (en ? 'Copy' : '复制')}
            </button>
          </div>
          <pre tabIndex={0} aria-label={en ? 'Scrollable code' : '代码，可横向滚动'}>{children}</pre>
        </div>
      );
    },
  };

  return (
    <>
      {/* 遮罩层 */}
      <div className={`fixed inset-0 z-40 bg-slate-950/20 backdrop-blur-[2px] transition-opacity duration-300 ${open ? 'opacity-100' : 'opacity-0 pointer-events-none'}`}
        onClick={onClose} />
      {/* 抽屉面板 */}
      <div className={`ai-chat-drawer fixed top-0 right-0 z-50 h-full w-[440px] max-w-[92vw] flex flex-col
        transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]
        ${open ? 'translate-x-0 opacity-100' : 'translate-x-full opacity-0 pointer-events-none'}`}>
        {/* 头部 */}
        <div className="ai-chat-header shrink-0">
          <div className="ai-chat-title-group">
            <span className="ai-chat-logo-badge"><Sparkles className="w-4 h-4" /></span>
            <div className="min-w-0">
              <div className="ai-chat-title">{en ? 'NexusRTL AI Assistant' : 'NexusRTL AI 助手'}</div>
              <div className="ai-chat-subtitle">{effectiveModel || (en ? 'No model' : '未配置模型')}</div>
            </div>
          </div>
          <div className="flex items-center gap-1">
            {messages.length > 1 && (
              <button type="button" onClick={() => { stopGenerating(); setMessages(INITIAL_MESSAGES); }}
                className="ai-chat-icon-btn" title={en ? 'Clear chat' : '清空对话'} aria-label={en ? 'Clear chat' : '清空对话'}>
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}
            <button type="button" onClick={onClose} className="ai-chat-icon-btn" aria-label={en ? 'Close' : '关闭'}>
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* 消息区 */}
        <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
          {messages.map(m => (
            m.role === 'user' ? (
              <div key={m.id} className="flex justify-end">
                <div className="ai-chat-bubble-user">
                  <span className="ai-chat-user-text">{m.content}</span>
                </div>
              </div>
            ) : (
              <div key={m.id} className="flex items-start gap-2.5">
                <span className="ai-chat-avatar"><Sparkles className="w-3.5 h-3.5" /></span>
                <div className="ai-chat-bubble-assistant">
                  <div className="ai-chat-markdown">
                    <ReactMarkdown remarkPlugins={[remarkGfm]} skipHtml components={markdownComponents}>
                      {m.failed ? (en ? 'Request failed. Please try again.' : '请求失败，请重试。') : m.id === 'c0' && en ? ENGLISH_GREETING : m.content}
                    </ReactMarkdown>
                  </div>
                  {m.id === messages[messages.length - 1]?.id && loading && (
                    <div className="flex items-center gap-1.5 mt-2 text-xs text-slate-400">
                      <Loader2 className="w-3 h-3 text-blue-500 animate-spin" />
                      <span>{en ? 'Thinking…' : '思考中…'}</span>
                    </div>
                  )}
                </div>
              </div>
            )
          ))}
          <div ref={bottomRef} />
        </div>

        {/* 底部悬浮输入框 */}
        <div className="ai-chat-footer shrink-0">
          <div className="ai-chat-composer">
            <textarea value={input} onChange={e => setInput(e.target.value)} onKeyDown={handleKeyDown}
              placeholder={en ? 'Ask about RTL, timing, or circuit design…' : '询问硬件设计、RTL 代码或优化思路…'}
              rows={2}
              className="ai-chat-textarea" />
            <div className="ai-chat-composer-bar">
              <ProviderModelPicker
                standalone
                lang={lang}
                selectedProviderId={effectiveProviderId}
                selectedModel={effectiveModel}
                onSelect={(providerId, model) => setWorkspaceUI({ assistantModel: { providerId, model } })}
                onConfigure={onConfigure}
                disabled={loading}
              />
              {loading ? (
                <button type="button" onClick={stopGenerating} className="ws-stop-btn" aria-label={en ? 'Stop' : '暂停生成'} title={en ? 'Stop' : '暂停生成'}>
                  <Square className="w-3.5 h-3.5" fill="currentColor" />
                </button>
              ) : (
                <button type="button" onClick={send} disabled={!input.trim()} className="ws-send-btn" aria-label={en ? 'Send' : '发送'}>
                  <Send className="w-3.5 h-3.5 -translate-x-[0.5px] translate-y-[0.5px]" />
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </>
  );
}

import { useState, useRef, useEffect, useCallback } from 'react';
import { useNexus } from '../context/NexusContext';
import { X, Send, Copy, Check, Bot, User, Sparkles, Loader2 } from 'lucide-react';

export default function AIChatPanel({ open, onClose }) {
  const { state } = useNexus();
  const [messages, setMessages] = useState([
    { id: 'c0', role: 'assistant', content: '你好！我是 NexusRTL AI 助手。我可以帮你解答硬件设计问题、解释 RTL 代码、优化设计思路。请随时提问。' }
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [copiedId, setCopiedId] = useState(null);
  const bottomRef = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [messages]);

  const send = useCallback(async () => {
    const text = input.trim();
    if (!text || loading) return;
    const userMsg = { id: 'u' + Date.now(), role: 'user', content: text };
    setMessages(prev => [...prev, userMsg]);
    setInput('');
    setLoading(true);

    const aiMsg = { id: 'a' + Date.now(), role: 'assistant', content: '' };
    setMessages(prev => [...prev, aiMsg]);

    try {
      const res = await fetch(`${state.apiUrl}/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          api_url: state.llmApiUrl, api_key: state.llmApiKey,
          model_name: state.llmModelName,
          messages: [...messages, userMsg].map(m => ({ role: m.role, content: m.content })),
        }),
      });
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let fullContent = '';
      while (true) {
        const { done, value } = await reader.read();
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
            } catch {}
          }
        }
      }
    } catch (e) {
      setMessages(prev => {
        const updated = [...prev];
        updated[updated.length - 1].content = '❌ 请求失败: ' + (e.message || '');
        return updated;
      });
    }
    setLoading(false);
  }, [input, loading, messages, state.apiUrl, state.llmApiUrl, state.llmApiKey, state.llmModelName]);

  const handleKeyDown = e => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); }
  };
  const copyCode = async (text) => { await navigator.clipboard.writeText(text); setCopiedId(text.slice(0,20)); setTimeout(() => setCopiedId(null), 2000); };

  const renderContent = (text) => {
    const parts = text.split(/(```[\s\S]*?```)/g);
    return parts.map((part, i) => {
      if (part.startsWith('```')) {
        const code = part.replace(/```\w*\n?/g, '').replace(/```$/, '');
        const lang = part.match(/```(\w+)/)?.[1] || '';
        return (
          <div key={i} className="relative my-2 rounded-lg bg-nexus-800/50 border border-nexus-700 overflow-hidden">
            <div className="flex items-center justify-between px-3 py-1.5 border-b border-nexus-700">
              <span className="text-xs text-nexus-500">{lang || 'code'}</span>
              <button onClick={() => copyCode(code)} className="text-xs text-nexus-500 hover:text-nexus-300 flex items-center gap-1">
                {copiedId === code.slice(0,20) ? <Check className="w-3 h-3 text-accent-green" /> : <Copy className="w-3 h-3" />}
                {copiedId === code.slice(0,20) ? '已复制' : '复制'}
              </button>
            </div>
            <pre className="p-3 overflow-x-auto"><code className="font-rtl text-xs">{code}</code></pre>
          </div>
        );
      }
      return <span key={i} className="whitespace-pre-wrap">{part}</span>;
    });
  };

  return (
    <>
      {/* 遮罩层 */}
      <div className={`fixed inset-0 z-40 bg-black/30 backdrop-blur-sm transition-opacity duration-300 ${open ? 'opacity-100' : 'opacity-0 pointer-events-none'}`}
        onClick={onClose} />
      {/* 抽屉面板 */}
      <div className={`fixed top-0 right-0 z-50 h-full w-[420px] max-w-[90vw] flex flex-col
        bg-nexus-900/90 dark:bg-nexus-900/90 backdrop-blur-xl border-l border-nexus-700/50 shadow-2xl
        transition-all duration-400 ease-[cubic-bezier(0.16,1,0.3,1)]
        ${open ? 'translate-x-0 opacity-100' : 'translate-x-full opacity-0 pointer-events-none'}`}>
        {/* 头部 */}
        <div className="flex items-center gap-3 px-5 py-4 border-b border-nexus-700/50 shrink-0">
          <Sparkles className="w-5 h-5 text-accent-blue" />
          <span className="text-sm font-semibold text-nexus-200 flex-1">NexusRTL AI 助手</span>
          <span className="text-xs text-nexus-500 mr-2">{state.llmModelName}</span>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-nexus-800 text-nexus-500 hover:text-nexus-300 transition-colors">
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* 消息区 */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          {messages.map(m => (
            <div key={m.id} className={`flex gap-3 ${m.role === 'user' ? 'flex-row-reverse' : ''}`}>
              <div className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${m.role === 'user' ? 'bg-accent-purple/20' : 'bg-accent-blue/20'}`}>
                {m.role === 'user' ? <User className="w-3.5 h-3.5 text-accent-purple" /> : <Bot className="w-3.5 h-3.5 text-accent-blue" />}
              </div>
              <div className={`flex-1 min-w-0 rounded-xl px-4 py-3 text-sm ${m.role === 'user' ? 'bg-accent-blue/10 text-nexus-200' : 'bg-nexus-800/50 text-nexus-300'}`}>
                {renderContent(m.content)}
                {m.role === 'assistant' && m.id === messages[messages.length-1]?.id && loading && (
                  <Loader2 className="w-3 h-3 text-accent-blue animate-spin mt-1" />
                )}
              </div>
            </div>
          ))}
          <div ref={bottomRef} />
        </div>

        {/* 输入区 */}
        <div className="px-5 py-4 border-t border-nexus-700/50 shrink-0">
          <div className="flex gap-2">
            <textarea value={input} onChange={e => setInput(e.target.value)} onKeyDown={handleKeyDown}
              placeholder="输入问题...  Enter 发送 / Shift+Enter 换行"
              rows={2}
              className="flex-1 px-4 py-2.5 bg-nexus-800 border border-nexus-700 rounded-xl text-nexus-200 placeholder-nexus-600 text-sm resize-none
                         focus:border-accent-blue focus:outline-none transition-all" />
            <button onClick={send} disabled={!input.trim() || loading}
              className="px-4 py-2.5 rounded-xl bg-accent-blue/20 text-accent-blue hover:bg-accent-blue/30 disabled:opacity-30 transition-all shrink-0 self-end">
              <Send className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </>
  );
}

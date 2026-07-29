import { useState } from 'react';
import { useNexus } from '../context/NexusContext';
import DefectCard from './DefectCard';
import {
  Send, ShieldCheck, ShieldAlert, ShieldX,
  CheckCircle2, AlertTriangle, XCircle,
  Cpu, Bot, User, Undo2,
} from 'lucide-react';

export default function LeftPanel() {
  const {
    state, setChatInput, submitNL, runStaticCheck, generateRTL,
    autoFixIR, undoFix, focusDefect, ignoreDefect, undoResolve,
  } = useNexus();

  const {
    messages = [], defects = [], currentStage = 1,
    generateLocked = false, chatInput = '', isProcessing = false,
    showUndoBar = false,
  } = state;

  const [showConfirm, setShowConfirm] = useState(false);

  const activeDefects = (defects || []).filter(d => !d.ignored && !d.resolved);
  const ignoredDefects = (defects || []).filter(d => d.ignored);
  const resolvedDefects = (defects || []).filter(d => d.resolved);
  const fatalDefects = activeDefects.filter(d => d.type === 'fatal');
  const warningDefects = activeDefects.filter(d => d.type === 'warning');
  const hasDefects = activeDefects.length > 0;
  const hasFatals = fatalDefects.length > 0;
  const hasWarnings = warningDefects.length > 0;
  const hasIgnored = ignoredDefects.length > 0;
  const hasResolved = resolvedDefects.length > 0;

  const handleSend = () => { if (!chatInput.trim() || isProcessing) return; submitNL(chatInput); };
  const handleKeyDown = (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSend(); } };

  const handleAutoFix = () => { setShowConfirm(true); };
  const confirmAutoFix = () => { setShowConfirm(false); autoFixIR(); };
  const cancelAutoFix = () => { setShowConfirm(false); };

  return (
    <aside className="flex flex-col h-full bg-nexus-900/60 backdrop-blur-sm border-r border-nexus-700/50">
      {/* ===== 撤销栏 ===== */}
      {showUndoBar && (
        <div className="flex items-center gap-3 px-4 py-2.5 shrink-0
                        bg-accent-yellow/10 border-b border-accent-yellow/30">
          <Undo2 className="w-4 h-4 text-accent-yellow" />
          <span className="text-sm text-accent-yellow flex-1">IR 已被修改，不满意可撤销</span>
          <button onClick={undoFix}
            className="px-3 py-1 text-xs font-medium rounded-lg bg-accent-yellow/20 text-accent-yellow
                       border border-accent-yellow/30 hover:bg-accent-yellow/30 transition-colors">
            撤销修复
          </button>
        </div>
      )}

      {/* ===== 确认弹窗 ===== */}
      {showConfirm && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-nexus-950/60 backdrop-blur-sm">
          <div className="glass-panel rounded-xl w-[90%] max-w-sm p-6 shadow-2xl border border-nexus-700">
            <h3 className="text-base font-bold text-nexus-200 mb-2">确认自动修复？</h3>
            <p className="text-sm text-nexus-400 mb-4">AI 将根据以下缺陷自动修改 IR 数据，修改后可撤销。</p>
            <div className="space-y-1 mb-5 max-h-40 overflow-y-auto">
              {(fatalDefects.length > 0 ? fatalDefects : warningDefects).map(d => (
                <div key={d.id} className="text-xs text-nexus-500 flex items-center gap-2">
                  <span className={d.type === 'fatal' ? 'text-accent-red' : 'text-accent-yellow'}>●</span>
                  {d.title}
                </div>
              ))}
            </div>
            <div className="flex gap-3">
              <button onClick={cancelAutoFix}
                className="flex-1 px-4 py-2 rounded-lg text-sm border border-nexus-700 text-nexus-400
                           hover:border-nexus-600 transition-colors">取消</button>
              <button onClick={confirmAutoFix}
                className="flex-1 px-4 py-2 rounded-lg text-sm font-medium
                           bg-gradient-to-r from-accent-blue to-accent-cyan text-nexus-950
                           hover:brightness-110 transition-all">确认修复</button>
            </div>
          </div>
        </div>
      )}

      {/* 标题 */}
      <div className="px-5 py-3 border-b border-nexus-800 flex items-center gap-2 shrink-0">
        <Bot className="w-4 h-4 text-accent-blue" />
        <span className="text-sm font-medium text-nexus-300">交互与澄清区</span>
        {currentStage >= 3 && (
          <span className="ml-auto text-xs px-2 py-0.5 rounded bg-accent-yellow/10 text-accent-yellow border border-accent-yellow/20">静态检查中</span>
        )}
      </div>

      {/* 消息流 */}
      <div className="flex-1 overflow-y-auto px-4 py-3 space-y-4">
        {messages.map(msg => (
          <div key={msg.id} className="flex gap-3 animate-in fade-in slide-in-from-bottom-2 duration-300">
            <div className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${
              msg.role === 'user' ? 'bg-accent-purple/20' : msg.role === 'assistant' ? 'bg-accent-blue/20' : 'bg-nexus-800'}`}>
              {msg.role === 'user' ? <User className="w-3.5 h-3.5 text-accent-purple" />
                : msg.role === 'assistant' ? <Bot className="w-3.5 h-3.5 text-accent-blue" />
                : <Cpu className="w-3.5 h-3.5 text-nexus-500" />}
            </div>
            <div className="flex-1 min-w-0">
              <span className="text-xs font-medium text-nexus-500">
                {msg.role === 'user' ? '您' : msg.role === 'assistant' ? 'Nexus AI' : '系统'}
              </span>
              <p className={`text-sm text-nexus-300 leading-relaxed whitespace-pre-wrap break-words mt-0.5 ${(msg.content.startsWith('⏳') || msg.content.startsWith('🔍')) && isProcessing ? 'animate-pulse' : ''}`}>{msg.content}</p>
            </div>
          </div>
        ))}

        {/* 全部通过 */}
        {currentStage >= 3 && !hasDefects && (
          <div className="rounded-xl border-2 border-accent-green/40 bg-accent-green/5 p-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-accent-green/20 flex items-center justify-center shrink-0">
                <CheckCircle2 className="w-6 h-6 text-accent-green" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-accent-green">静态检查全部通过</h3>
                <p className="text-xs text-nexus-500 mt-0.5">0 个缺陷 · 可以安全生成 RTL</p>
              </div>
            </div>
          </div>
        )}

        {/* 致命错误 — 带跳转按钮 */}
        {currentStage >= 3 && hasDefects && (
          <>
            {hasFatals && (
              <div className="rounded-xl border-2 border-accent-red/40 bg-accent-red/5 p-4">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-accent-red/20 flex items-center justify-center shrink-0">
                    <ShieldX className="w-6 h-6 text-accent-red" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-accent-red">静态检查未通过</h3>
                    <p className="text-xs text-nexus-500 mt-0.5">{fatalDefects.length} 致命 · {warningDefects.length} 警告 — RTL 已锁定</p>
                  </div>
                </div>
              </div>
            )}
            {!hasFatals && hasWarnings && (
              <div className="rounded-xl border-2 border-accent-yellow/40 bg-accent-yellow/5 p-4">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-accent-yellow/20 flex items-center justify-center shrink-0">
                    <ShieldAlert className="w-6 h-6 text-accent-yellow" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-accent-yellow">检查通过（含警告）</h3>
                    <p className="text-xs text-nexus-500 mt-0.5">{warningDefects.length} 个警告 — 可忽略直接生成</p>
                  </div>
                </div>
              </div>
            )}
            {/* 缺陷合并列表（致命+警告纵向排列） */}
            <div className="space-y-2">
              {[...fatalDefects, ...warningDefects].map(d => (
                <DefectCard key={d.id} defect={d} onJump={() => focusDefect(d.id)} />
              ))}
            </div>
            {hasFatals && (
              <button onClick={handleAutoFix} disabled={isProcessing}
                className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium
                           bg-gradient-to-r from-accent-purple/20 to-accent-blue/20 border border-accent-purple/30
                           text-accent-blue hover:brightness-125 disabled:opacity-40 transition-all duration-200">
                🤖 自动修复全部缺陷 ({fatalDefects.length + warningDefects.length})
              </button>
            )}
          </>
        )}
        {/* 已修复的缺陷 */}
        {currentStage >= 3 && hasResolved && (
          <div className="space-y-2">
            <details>
              <summary className="flex items-center gap-2 px-1 cursor-pointer text-xs text-nexus-600 hover:text-nexus-500">
                <CheckCircle2 className="w-3.5 h-3.5" /> 已修复 ({resolvedDefects.length}) — 展开
              </summary>
              <div className="mt-2 space-y-2">
                {resolvedDefects.map(d => (
                  <div key={d.id} className="border border-accent-green/30 rounded-xl p-4 bg-accent-green/5">
                    <div className="flex items-center gap-2 text-nexus-500 text-sm">
                      <span className="line-through flex-1">{d.title}</span>
                      <button onClick={() => undoResolve(d.id)}
                        className="text-xs px-2 py-1 rounded border border-accent-green/40 text-accent-green hover:bg-accent-green/10 transition-all">
                        ↩ 撤销修复
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </details>
          </div>
        )}
      </div>
        {/* 已忽略的缺陷 */}
        {currentStage >= 3 && hasIgnored && (
          <div className="space-y-2">
            <details>
              <summary className="flex items-center gap-2 px-1 cursor-pointer text-xs text-nexus-600 hover:text-nexus-500">
                <CheckCircle2 className="w-3.5 h-3.5" /> 已忽略 ({ignoredDefects.length}) — 展开
              </summary>
              <div className="mt-2 space-y-2">
                {ignoredDefects.map(d => (
                  <div key={d.id} className="border border-nexus-700/50 rounded-xl p-4 bg-nexus-900/50">
                    <div className="flex items-center gap-2 text-nexus-500 text-sm">
                      <CheckCircle2 className="w-4 h-4" />
                      <span className="line-through flex-1">{d.title}</span>
                      <button onClick={() => ignoreDefect(d.id)}
                        className="text-xs px-2 py-1 rounded border border-nexus-600 text-nexus-400
                                   hover:border-accent-yellow hover:text-accent-yellow transition-all">
                        ↩ 撤销忽略
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </details>
          </div>
        )}

      {/* 底部 */}
      <div className="border-t border-nexus-800 p-4 space-y-3 shrink-0">
        <div className="relative">
          <textarea value={chatInput} onChange={e => setChatInput(e.target.value)} onKeyDown={handleKeyDown}
            placeholder="描述您的硬件设计需求..." rows={2}
            className="w-full px-4 py-2.5 pr-10 bg-nexus-900 border border-nexus-700 rounded-xl
                       text-nexus-200 placeholder-nexus-600 text-sm resize-none
                       focus:border-accent-blue focus:outline-none input-glow transition-all duration-200"
            disabled={currentStage >= 3} />
          <button onClick={handleSend} disabled={!chatInput.trim() || currentStage >= 3 || isProcessing}
            className="absolute right-2 bottom-2 p-1.5 rounded-lg bg-accent-blue/20 text-accent-blue
                       hover:bg-accent-blue/30 disabled:opacity-30 disabled:cursor-not-allowed transition-all">
            <Send className="w-4 h-4" />
          </button>
        </div>
        <div className="flex gap-2">
          {currentStage >= 2 && (
            <button onClick={runStaticCheck} disabled={currentStage > 2 || isProcessing}
              className="flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium
                         bg-nexus-800 border border-nexus-700 text-nexus-300
                         hover:bg-nexus-700 hover:border-nexus-600 disabled:opacity-50 disabled:cursor-not-allowed transition-all">
              <ShieldCheck className="w-4 h-4" /> 执行静态检查
            </button>
          )}
          {currentStage >= 2 && (
            <button onClick={generateRTL} disabled={generateLocked || isProcessing}
              className={`flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold transition-all ${
                generateLocked
                  ? 'bg-nexus-800 border border-nexus-700 text-nexus-600 cursor-not-allowed'
                  : 'bg-gradient-to-r from-accent-blue to-accent-cyan text-nexus-950 hover:shadow-glow-blue hover:brightness-110 active:scale-[0.98]'
              }`}
              title={generateLocked ? '存在未解决的致命错误' : '生成 RTL 代码'}>
              {generateLocked ? '🔒 生成 RTL (已锁定)' : '▶ 生成 RTL'}
            </button>
          )}
        </div>
      </div>
    </aside>
  );
}

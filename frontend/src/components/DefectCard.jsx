import { useState, useEffect, useRef } from 'react';
import CopyButton from './CopyButton';
import { formatDefectText } from '../data/defectFormat.js';
import { workspaceCopy } from './workspaceCopy.js';
import { useNexus } from '../context/NexusContext';
import { AlertTriangle, XCircle, CheckCircle, ChevronDown, ChevronUp, ArrowRight } from 'lucide-react';

export default function DefectCard({ defect, onJump, manualState, onManualStart, onManualDone, historical = false, repaired = false, lang = 'zh' }) {
  const copy = workspaceCopy(lang);
  const severity = defect.type === 'fatal' ? copy('致命错误', 'Fatal error') : copy('警告', 'Warning');
  const { ignoreDefect, state, sessionFetch, isSessionCurrent, applyIRFix, beginRepair, endRepair, isRevisionCurrent, addMessage, updateMessage } = useNexus();
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const [expanded, setExpanded] = useState(true);
  const [selectedOption, setSelectedOption] = useState('');
  const [customInput, setCustomInput] = useState('');
  const [justIgnored, setJustIgnored] = useState(false);
  const [aiAnalysis, setAiAnalysis] = useState(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [repairing, setRepairing] = useState(false);

  const isFatal = defect.type === 'fatal';
  const isWarning = defect.type === 'warning';
  const isIgnored = defect.ignored;
  const labels = {
    undo: copy('撤销', 'Undo'),
    copyWarning: copy('复制警告内容', 'Copy warning details'),
    copy: copy('复制', 'Copy'),
    jumpToIR: copy('跳转到 IR 编辑器', 'Jump to IR editor'),
    autoRepair: copy('AI 自动修复', 'AI auto-repair'),
    addDetails: copy('，请补充相关信息', '. Please provide more details.'),
    selectedOption: copy('已选择预设选项，如需自定义请取消选择', 'A preset is selected. Deselect it to enter a custom answer.'),
    customAnswer: copy('或输入您的回答...', 'Or enter your answer…'),
    analyzeTitle: copy('先让 AI 评估你的回答是否可行', 'Ask AI to evaluate your answer first'),
    analyze: copy('🤖 分析', '🤖 Analyze'),
    submitting: copy('⏳ 提交中...', '⏳ Submitting…'),
    submitRepair: copy('✅ 提交回答，AI 自动修复', '✅ Submit answer for AI repair'),
    repairing: copy('正在修复当前问题…', 'Repairing this issue…'),
    manual: copy('✏️ 手动修改', '✏️ Manual edit'),
    historical: copy('历史检查结果，修改后需重新检查当前 IR。', 'This is a historical check. Recheck the current IR after editing.'),
    editIR: copy('去右侧 IR 编辑器自行修改', 'Edit in the IR editor'),
    manuallyEdited: copy('已手动修改', 'Edited manually'),
    manualDone: copy('已标记手动修改，等待重新检查当前 IR；问题尚未确认解决。', 'Manual edit recorded. Recheck the current IR; the issue is not yet verified.'),
    ignore: copy('⏭️ 忽略此警告', '⏭️ Ignore warning'),
    undoIgnore: copy('↩️ 撤销忽略', '↩️ Undo ignore'),
    locked: copy('此致命错误已锁定"生成 RTL"按钮', 'This fatal error disables the "Generate RTL" button'),
  };
  const hasRealOptions = defect.options?.length > 0;
  const hasSolution = !!(selectedOption || customInput.trim() || !hasRealOptions);
  const cardBusy = repairing || analyzing || state.isProcessing;
  // 没有具体选项时，直接用缺陷描述作为修复方案

  if (repaired && !isIgnored) {
    return (
      <div className="border border-emerald-500/30 rounded-xl px-4 py-3 bg-emerald-500/5">
        <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-400 text-xs font-medium">
          <CheckCircle className="w-4 h-4 shrink-0" />
          <span className="flex-1 truncate">{defect.title}</span>
          <span className="px-2 py-0.5 rounded-full bg-emerald-500/10 text-[11px] shrink-0">{copy('已 AI 修复 · 待复检', 'Repaired · recheck pending')}</span>
        </div>
      </div>
    );
  }

  if (isIgnored) {
    const undoLocked = cardBusy || Boolean(state.rtlCode);
    return (
      <div className="border border-nexus-700/50 rounded-xl p-4 bg-nexus-900/50 opacity-60">
        <div className="flex items-center gap-2 text-nexus-500 text-sm">
          <CheckCircle className="w-4 h-4" />
          <span className="line-through flex-1">{defect.title}</span>
          <button type="button" disabled={undoLocked} onClick={() => ignoreDefect(defect.id)}
            className="text-xs px-2 py-1 rounded border border-nexus-600 text-nexus-400
                       hover:border-accent-yellow hover:text-accent-yellow hover:bg-accent-yellow/5 disabled:opacity-40 disabled:cursor-not-allowed transition-all">
            ↩ {labels.undo}
          </button>
        </div>
      </div>
    );
  }

  const handleResolve = async () => {
    // 如果有选项但没选，且没有自定义输入 → 不允许
    if (analyzing || state.isProcessing || (hasRealOptions && !selectedOption && !customInput.trim())) return;
    // 用选中的选项 / 自定义输入 / 缺陷描述作为修复方案
    const solution = selectedOption || customInput.trim() || `${defect.title}: ${defect.description}`;

    if (!beginRepair()) return;
    setAnalyzing(true);
    setRepairing(true);
    setAiAnalysis(null);
    const eventId = addMessage('assistant', `正在修复：${defect.title}…`, { kind: 'progress', operation: 'card-fix', revision: state.irRevision, status: 'pending' });
    try {
      const { frontendToBackendIR, backendToFrontendIR } = await import('../data/irConverter');
      const backendIR = frontendToBackendIR(state);
      const res = await sessionFetch(`${state.apiUrl}/auto-fix`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ api_url: state.llmApiUrl, api_key: state.llmApiKey, model_name: state.llmModelName, api_protocol: state.llmApiProtocol, ir: backendIR, defects: [{ type: defect.type, title: defect.title, description: defect.description, clarification_needed: defect.clarificationQuestion, suggestions: [solution] }] }),
      });
      const data = await res.json();
      if (!isSessionCurrent()) return;
      if (res.ok && data.status === 'success' && data.fixed_ir) {
        applyIRFix(backendToFrontendIR(data.fixed_ir), defect.id, state.irRevision, eventId);
        if (mounted.current) setAnalyzing(false);
        return;
      }
    } catch (e) { console.error('auto-fix error:', e); }
    finally { endRepair(); if (mounted.current && isSessionCurrent()) { setRepairing(false); setAnalyzing(false); } }
    if (!isRevisionCurrent(state.irRevision)) return;
    updateMessage(eventId, state.irRevision, { status: 'error', content: '修复失败，请在检查卡片重试或换个方案。' });
    if (mounted.current) setAiAnalysis({ verdict: 'info', analysis: copy('自动修复失败，请尝试手动修改或换个方案。', 'Automatic repair failed. Try editing manually or another approach.') });
  };

  const handleAnalyze = async () => {
    if (!customInput.trim() || analyzing || !beginRepair()) return;
    setAnalyzing(true); setAiAnalysis(null);
    try {
      const { frontendToBackendIR } = await import('../data/irConverter');
      const backendIR = frontendToBackendIR(state);
      const res = await sessionFetch(`${state.apiUrl}/analyze-fix`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ api_url: state.llmApiUrl, api_key: state.llmApiKey, model_name: state.llmModelName, api_protocol: state.llmApiProtocol, ir: backendIR, defect: { type: defect.type, title: defect.title, description: defect.description, clarification_needed: defect.clarificationQuestion, suggestions: defect.options }, user_solution: customInput }),
      });
      const data = await res.json();
      if (!mounted.current || !isSessionCurrent()) return;
      setAiAnalysis(data.status === 'success' ? data : { verdict: 'error', analysis: copy('分析失败', 'Analysis failed') });
    } catch (error) { if (mounted.current && isSessionCurrent()) setAiAnalysis({ verdict: 'error', analysis: error.message || copy('网络错误', 'Network error') }); }
    finally { endRepair(); if (mounted.current && isSessionCurrent()) setAnalyzing(false); }
  };

  const handleIgnore = () => { ignoreDefect(defect.id); setJustIgnored(true); setTimeout(() => setJustIgnored(false), 8000); };
  const handleUnignore = () => { setJustIgnored(false); ignoreDefect(defect.id); };

  return (
    <div className={`rounded-xl overflow-hidden transition-all ${isFatal ? 'border border-accent-red/30 bg-nexus-900/60' : 'border border-accent-yellow/20 bg-nexus-900/60'}`}>
      <button onClick={() => setExpanded(!expanded)} className="w-full flex items-center gap-3 px-4 py-3 text-left hover:bg-nexus-900/30">
        {isFatal ? <XCircle className="w-5 h-5 text-accent-red shrink-0" /> : <AlertTriangle className="w-5 h-5 text-accent-yellow shrink-0" />}
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <span className={`text-xs font-bold uppercase px-2 py-0.5 rounded ${isFatal ? 'bg-accent-red/20 text-accent-red' : 'bg-accent-yellow/20 text-accent-yellow'}`}>
              {severity}
            </span>
            <span className="text-sm font-medium text-nexus-200 truncate">{defect.title}</span>
          </div>
        </div>
        {onJump && (
          <span onClick={e => { e.stopPropagation(); onJump(); }} className="p-1 rounded hover:bg-nexus-800 cursor-pointer" title={labels.jumpToIR}>
            <ArrowRight className="w-3.5 h-3.5 text-nexus-500" />
          </span>
        )}
        {expanded ? <ChevronUp className="w-4 h-4 text-nexus-600" /> : <ChevronDown className="w-4 h-4 text-nexus-600" />}
      </button>

      {expanded && (
        <div className="px-4 pb-4 space-y-3">
          {/* 复制警告内容 */}
          <div className="flex justify-end">
            <CopyButton lang={lang} getText={() => formatDefectText(defect, lang, { repaired })}
              className="text-xs inline-flex items-center gap-1 px-2 py-1 rounded text-nexus-500 hover:text-nexus-300 hover:bg-nexus-800 transition-all"
              title={labels.copyWarning} icon="emoji" iconClassName="w-3 h-3" copiedLabel={copy('已复制', 'Copied')}>{labels.copy}</CopyButton>
          </div>
          {/* ===== 区域 1：AI 自动修复 ===== */}
          <div className="rounded-lg border border-accent-blue/20 bg-accent-blue/5 p-3">
            <p className="text-xs font-semibold text-accent-blue mb-1.5">{labels.autoRepair}</p>
            {/* AI 提问 */}
            <p className="text-sm text-nexus-200 font-medium leading-relaxed mb-1">
              {defect.clarificationQuestion || defect.title + labels.addDetails}
            </p>
            <p className="text-xs text-nexus-500 leading-relaxed mb-2">{defect.description}</p>

            {hasRealOptions && (
              <div className="space-y-1.5 mb-2">
                {defect.options.map((opt, idx) => (
                  <label key={idx} className={`flex items-center gap-2 px-3 py-1.5 rounded-lg border transition-all ${cardBusy || historical ? 'cursor-not-allowed opacity-60' : 'cursor-pointer'} ${selectedOption === opt ? 'border-accent-blue/50 bg-accent-blue/10 text-nexus-200' : 'border-nexus-700/50 bg-nexus-900/30 text-nexus-400 hover:border-nexus-600'}`}>
                    <input type="radio" name={`defect-${defect.id}`} checked={selectedOption === opt}
                      disabled={cardBusy || historical}
                      onChange={() => setSelectedOption(selectedOption === opt ? '' : opt)}
                      className="w-4 h-4 text-accent-blue bg-nexus-800 border-nexus-600 rounded disabled:cursor-not-allowed" />
                    <span className="text-sm">{opt}</span>
                  </label>
                ))}
              </div>
            )}

            {/* 自定义回答输入框（属于 AI 修复区）— 选中预设选项后禁用 */}
            <div className="flex gap-2 mb-2">
              <input type="text" value={customInput}
                onChange={e => { if (!selectedOption) setCustomInput(e.target.value); }}
                placeholder={selectedOption ? labels.selectedOption : labels.customAnswer}
                disabled={!!selectedOption || cardBusy || historical}
                className="flex-1 px-3 py-2 bg-nexus-900 border border-nexus-700 rounded-lg text-nexus-200 placeholder-nexus-600 text-xs focus:border-accent-blue focus:outline-none disabled:opacity-40 disabled:cursor-not-allowed" />
              <button onClick={handleAnalyze} disabled={!customInput.trim() || cardBusy || !!selectedOption || historical}
                className="px-3 py-2 rounded-lg text-xs font-medium bg-accent-purple/10 border border-accent-purple/30 text-accent-purple hover:bg-accent-purple/20 disabled:opacity-40 disabled:cursor-not-allowed shrink-0"
                title={labels.analyzeTitle}>
                {analyzing ? '⏳' : labels.analyze}
              </button>
            </div>

            {aiAnalysis && (
              <div className={`rounded-lg p-3 text-sm border mb-2 ${aiAnalysis.verdict==='good'?'border-accent-green/40 bg-accent-green/5':aiAnalysis.verdict==='risky'?'border-accent-yellow/40 bg-accent-yellow/5':'border-accent-red/40 bg-accent-red/5'}`}>
                <p className="text-nexus-400">{aiAnalysis.analysis}</p>
              </div>
            )}

            <button onClick={handleResolve} disabled={!hasSolution || cardBusy || historical}
              className={`w-full px-3 py-2 rounded-lg text-sm font-semibold transition-all disabled:opacity-50 disabled:cursor-not-allowed ${hasSolution && !cardBusy && !historical ? 'bg-accent-blue/20 text-accent-blue border border-accent-blue/30 hover:bg-accent-blue/30' : 'bg-nexus-800 text-nexus-600 cursor-not-allowed border border-nexus-700'}`}>
              {analyzing ? labels.submitting : labels.submitRepair}
            </button>
            {repairing && <div role="status" aria-label={copy('正在修复', 'Repairing')} className="text-xs text-accent-blue mt-2">{labels.repairing}<div className="workflow-message-track is-running"><span/></div></div>}
          </div>

          {/* ===== 区域 2：手动修改 ===== */}
          <div className="rounded-lg border border-nexus-700/50 bg-nexus-900/30 p-3">
            <p className="text-xs font-semibold text-nexus-400 mb-1.5">{labels.manual}</p>
            {historical && <p className="text-xs text-nexus-500 mb-2">{labels.historical}</p>}
            <button disabled={cardBusy} onClick={() => { onManualStart(); onJump?.(); }}
              className="w-full px-3 py-2 rounded-lg text-sm font-medium border border-nexus-700 text-nexus-400 hover:border-nexus-500 hover:text-nexus-300 disabled:opacity-40 disabled:cursor-not-allowed transition-all">
              {labels.editIR}
            </button>
            {manualState && <><button type="button" disabled={cardBusy} onClick={onManualDone} className="w-full mt-2 px-3 py-2 rounded-lg text-sm text-accent-blue border border-accent-blue/30 disabled:opacity-40 disabled:cursor-not-allowed">{labels.manuallyEdited}</button>{manualState === 'done' && <p role="status" className="text-xs text-accent-blue mt-2">{labels.manualDone}</p>}</>}
          </div>

          {isWarning && !historical && !justIgnored && (
            <button onClick={handleIgnore} disabled={cardBusy} className="w-full px-3 py-2 rounded-lg text-xs border border-nexus-700 text-nexus-500 hover:text-nexus-400 disabled:opacity-40 disabled:cursor-not-allowed transition-all">{labels.ignore}</button>
          )}
          {isWarning && !historical && justIgnored && (
            <button onClick={handleUnignore} disabled={cardBusy} className="w-full px-3 py-2 rounded-lg text-xs bg-accent-yellow/10 border border-accent-yellow/30 text-accent-yellow disabled:opacity-40 disabled:cursor-not-allowed transition-all">{labels.undoIgnore}</button>
          )}
          {isFatal && <p className="text-xs text-accent-red/70">{labels.locked}</p>}
        </div>
      )}
    </div>
  );
}

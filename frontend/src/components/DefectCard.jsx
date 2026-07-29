import { useState } from 'react';
import { useNexus } from '../context/NexusContext';
import { AlertTriangle, XCircle, CheckCircle, ChevronDown, ChevronUp, ArrowRight } from 'lucide-react';

export default function DefectCard({ defect, onJump }) {
  const { resolveDefect, ignoreDefect, state, applyIRFix } = useNexus();
  const [expanded, setExpanded] = useState(true);
  const [selectedOption, setSelectedOption] = useState('');
  const [customInput, setCustomInput] = useState('');
  const [justIgnored, setJustIgnored] = useState(false);
  const [aiAnalysis, setAiAnalysis] = useState(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [fixApplied, setFixApplied] = useState(false);

  const isFatal = defect.type === 'fatal';
  const isWarning = defect.type === 'warning';
  const isIgnored = defect.ignored;
  const hasRealOptions = defect.options?.length > 0;
  const hasSolution = !!(selectedOption || customInput.trim() || !hasRealOptions);
  // 没有具体选项时，直接用缺陷描述作为修复方案

  if (isIgnored) {
    return (
      <div className="border border-nexus-700/50 rounded-xl p-4 bg-nexus-900/50 opacity-60">
        <div className="flex items-center gap-2 text-nexus-500 text-sm">
          <CheckCircle className="w-4 h-4" />
          <span className="line-through flex-1">{defect.title}</span>
          <button onClick={() => ignoreDefect(defect.id)}
            className="text-xs px-2 py-1 rounded border border-nexus-600 text-nexus-400
                       hover:border-accent-yellow hover:text-accent-yellow hover:bg-accent-yellow/5 transition-all">
            ↩ 撤销
          </button>
        </div>
      </div>
    );
  }

  const handleResolve = async () => {
    // 如果有选项但没选，且没有自定义输入 → 不允许
    if (hasRealOptions && !selectedOption && !customInput.trim()) return;
    // 用选中的选项 / 自定义输入 / 缺陷描述作为修复方案
    const solution = selectedOption || customInput.trim() || `${defect.title}: ${defect.description}`;

    setAnalyzing(true);
    try {
      const { frontendToBackendIR, backendToFrontendIR } = await import('../data/irConverter');
      const backendIR = frontendToBackendIR(state);
      const res = await fetch(`${state.apiUrl}/auto-fix`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ api_url: state.llmApiUrl, api_key: state.llmApiKey, model_name: state.llmModelName, ir: backendIR, defects: [{ type: defect.type, title: defect.title, description: defect.description, clarification_needed: defect.clarificationQuestion, suggestions: [solution] }] }),
      });
      const data = await res.json();
      if (data.status === 'success' && data.fixed_ir) {
        applyIRFix(backendToFrontendIR(data.fixed_ir));
        setFixApplied(true);
        setTimeout(() => { setFixApplied(false); resolveDefect(defect.id); }, 2000);
        return;
      }
    } catch (e) { console.error('auto-fix error:', e); }
    setAnalyzing(false);
    setAiAnalysis({ verdict: 'info', analysis: '自动修复失败，请尝试手动修改或换个方案。' });
  };

  const handleAnalyze = async () => {
    if (!customInput.trim() || analyzing) return;
    setAnalyzing(true); setAiAnalysis(null);
    try {
      const { frontendToBackendIR } = await import('../data/irConverter');
      const backendIR = frontendToBackendIR(state);
      const res = await fetch(`${state.apiUrl}/analyze-fix`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ api_url: state.llmApiUrl, api_key: state.llmApiKey, model_name: state.llmModelName, ir: backendIR, defect: { type: defect.type, title: defect.title, description: defect.description, clarification_needed: defect.clarificationQuestion, suggestions: defect.options }, user_solution: customInput }),
      });
      const data = await res.json();
      setAiAnalysis(data.status === 'success' ? data : { verdict: 'error', analysis: '分析失败' });
    } catch (e) { setAiAnalysis({ verdict: 'error', analysis: '网络错误' }); }
    setAnalyzing(false);
  };

  const handleIgnore = () => { ignoreDefect(defect.id); setJustIgnored(true); setTimeout(() => setJustIgnored(false), 8000); };
  const handleUnignore = () => { setJustIgnored(false); ignoreDefect(defect.id); };

  return (
    <div className={`rounded-xl overflow-hidden transition-all backdrop-blur-sm ${isFatal ? 'border-2 border-accent-red/30 bg-accent-red/[0.06]' : 'border border-accent-yellow/20 bg-accent-yellow/[0.04]'}`}>
      <button onClick={() => setExpanded(!expanded)} className="w-full flex items-center gap-3 px-4 py-3 text-left hover:bg-nexus-900/30">
        {isFatal ? <XCircle className="w-5 h-5 text-accent-red shrink-0" /> : <AlertTriangle className="w-5 h-5 text-accent-yellow shrink-0" />}
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <span className={`text-xs font-bold uppercase px-2 py-0.5 rounded ${isFatal ? 'bg-accent-red/20 text-accent-red' : 'bg-accent-yellow/20 text-accent-yellow'}`}>
              {isFatal ? '致命错误' : '警告'}
            </span>
            <span className="text-sm font-medium text-nexus-200 truncate">{defect.title}</span>
          </div>
        </div>
        {onJump && (
          <span onClick={e => { e.stopPropagation(); onJump(); }} className="p-1 rounded hover:bg-nexus-800 cursor-pointer" title="跳转到 IR 编辑器">
            <ArrowRight className="w-3.5 h-3.5 text-nexus-500" />
          </span>
        )}
        {expanded ? <ChevronUp className="w-4 h-4 text-nexus-600" /> : <ChevronDown className="w-4 h-4 text-nexus-600" />}
      </button>

      {expanded && (
        <div className="px-4 pb-4 space-y-4">
          <p className="text-sm text-nexus-400 leading-relaxed">{defect.description}</p>

          {hasRealOptions && (
            <div className="space-y-2">
              <p className="text-xs font-medium text-nexus-400">💡 AI 建议修复方案（选一个）：</p>
              {defect.options.map((opt, idx) => (
                <label key={idx} className={`flex items-center gap-2 px-3 py-2 rounded-lg cursor-pointer border transition-all ${selectedOption === opt ? 'border-accent-blue/50 bg-accent-blue/10 text-nexus-200' : 'border-nexus-700/50 bg-nexus-900/30 text-nexus-400 hover:border-nexus-600'}`}>
                  <input type="radio" name={`defect-${defect.id}`} checked={selectedOption === opt}
                    onChange={() => setSelectedOption(selectedOption === opt ? '' : opt)}
                    className="w-4 h-4 text-accent-blue bg-nexus-800 border-nexus-600 rounded" />
                  <span className="text-sm">{opt}</span>
                </label>
              ))}
            </div>
          )}

          <div className="space-y-2">
            <div className="flex gap-2">
              <button onClick={handleResolve} disabled={!hasSolution || analyzing}
                className={`flex-1 px-3 py-2 rounded-lg text-sm font-semibold transition-all ${hasSolution ? 'bg-accent-blue/20 text-accent-blue border border-accent-blue/30 hover:bg-accent-blue/30' : 'bg-nexus-800 text-nexus-600 cursor-not-allowed border border-nexus-700'}`}>
                {analyzing ? '⏳ 修改中...' : '🤖 AI 自动修复'}
              </button>
              <button onClick={onJump}
                className="flex-1 px-3 py-2 rounded-lg text-sm font-medium border border-nexus-700 text-nexus-400 hover:border-nexus-500 hover:text-nexus-300 transition-all">
                ✏️ 手动修改
              </button>
            </div>
            {!hasRealOptions && !hasSolution && (
              <p className="text-xs text-nexus-500 text-center">AI 将根据缺陷描述自动生成修复方案</p>
            )}
            {hasRealOptions && !hasSolution && (
              <p className="text-xs text-nexus-600 text-center">先选一个方案，或点"手动修改"去右侧编辑</p>
            )}
            {fixApplied && <p className="text-xs text-accent-green font-bold text-center">✅ IR 已更新 — 查看右侧橙色标记</p>}

            <div className="flex gap-2 pt-1 border-t border-nexus-800">
              <input type="text" value={customInput} onChange={e => setCustomInput(e.target.value)}
                placeholder="自定义方案..." className="flex-1 px-3 py-2 bg-nexus-900 border border-nexus-700 rounded-lg text-nexus-200 placeholder-nexus-600 text-xs focus:border-accent-blue focus:outline-none" />
              <button onClick={handleAnalyze} disabled={!customInput.trim() || analyzing}
                className="px-3 py-2 rounded-lg text-xs font-medium bg-accent-purple/10 border border-accent-purple/30 text-accent-purple hover:bg-accent-purple/20 disabled:opacity-40 shrink-0">
                {analyzing ? '⏳' : '🤖 分析'}
              </button>
            </div>
            {aiAnalysis && (
              <div className={`rounded-lg p-3 text-sm border ${aiAnalysis.verdict==='good'?'border-accent-green/40 bg-accent-green/5':aiAnalysis.verdict==='risky'?'border-accent-yellow/40 bg-accent-yellow/5':'border-accent-red/40 bg-accent-red/5'}`}>
                <p className="text-nexus-400">{aiAnalysis.analysis}</p>
              </div>
            )}

            {isWarning && !justIgnored && (
              <button onClick={handleIgnore} className="w-full px-3 py-2 rounded-lg text-xs border border-nexus-700 text-nexus-500 hover:text-nexus-400 transition-all">⏭️ 忽略此警告</button>
            )}
            {isWarning && justIgnored && (
              <button onClick={handleUnignore} className="w-full px-3 py-2 rounded-lg text-xs bg-accent-yellow/10 border border-accent-yellow/30 text-accent-yellow transition-all">↩️ 撤销忽略</button>
            )}
            {isFatal && <p className="text-xs text-accent-red/70">此致命错误已锁定"生成 RTL"按钮</p>}
          </div>
        </div>
      )}
    </div>
  );
}

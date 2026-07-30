import { useNexus } from '../context/NexusContext';
import { Code2, Copy, Check, Download, FlaskConical, Play } from 'lucide-react';
import { useState, useCallback, useMemo, useRef } from 'react';
import ResizeHandle from './ResizeHandle';

const BOTTOM_TABS = [
  { id: 'tb', label: 'Testbench', icon: FlaskConical, show: (s) => !!s.tbCode },
  { id: 'sim', label: '仿真输出', icon: Play, show: (s) => !!s.simOutput },
  { id: 'wf', label: '波形图', icon: null, show: (s) => !!s.waveformUrl },
];

export default function CodePreview() {
  const { state, generateTB, runSim } = useNexus();
  const { rtlCode, hasGeneratedRTL, tbCode, simOutput, simRunning, waveformUrl } = state;
  const [copied, setCopied] = useState(false);
  const [bottomTab, setBottomTab] = useState('tb');
  const [bottomPercent, setBottomPercent] = useState(40);
  const previewRef = useRef(null);

  const handleCopy = useCallback(async () => {
    try { await navigator.clipboard.writeText(rtlCode); setCopied(true); setTimeout(() => setCopied(false), 2000); }
    catch { const ta = document.createElement('textarea'); ta.value = rtlCode; document.body.appendChild(ta); ta.select(); document.execCommand('copy'); document.body.removeChild(ta); setCopied(true); setTimeout(() => setCopied(false), 2000); }
  }, [rtlCode]);

  const handleDownload = useCallback(() => {
    const blob = new Blob([rtlCode], { type: 'text/plain' });
    const url = URL.createObjectURL(blob); const a = document.createElement('a');
    a.href = url; a.download = 'nexus_rtl_output.v'; a.click(); URL.revokeObjectURL(url);
  }, [rtlCode]);

  const highlightedCode = useMemo(() => rtlCode ? syntaxHighlightVerilog(rtlCode) : '', [rtlCode]);

  const hasBottom = tbCode || simOutput || waveformUrl;
  const visibleTabs = BOTTOM_TABS.filter(t => t.show({ tbCode, simOutput, waveformUrl }));
  const currentTab = bottomTab && visibleTabs.find(t => t.id === bottomTab) ? bottomTab : visibleTabs[0]?.id || 'tb';

  return (
    <div className="h-full flex flex-col">
      {/* 标题栏 */}
      <div className="flex items-center gap-2 px-4 py-2.5 border-b border-nexus-800 shrink-0">
        <Code2 className="w-4 h-4 text-accent-green" />
        <span className="text-sm font-medium text-nexus-300">RTL 代码预览</span>
        <span className="text-xs text-nexus-600 font-mono">Verilog</span>
        {hasGeneratedRTL && (
          <div className="ml-auto flex items-center gap-1">
            <button onClick={handleCopy} className="flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs text-nexus-400 hover:text-nexus-200 hover:bg-nexus-800 transition-all" title="复制">
              {copied ? <Check className="w-3.5 h-3.5 text-accent-green" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? '已复制' : '复制'}</span>
            </button>
            <button onClick={handleDownload} className="flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs text-nexus-400 hover:text-nexus-200 hover:bg-nexus-800 transition-all" title="下载">
              <Download className="w-3.5 h-3.5" /> <span>下载</span>
            </button>
            <button onClick={generateTB} disabled={simRunning} className="flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs text-accent-cyan hover:text-accent-cyan hover:bg-accent-cyan/10 transition-all disabled:opacity-40" title="生成 TB">
              <FlaskConical className="w-3.5 h-3.5" /> <span>生成 TB</span>
            </button>
            <button onClick={runSim} disabled={!tbCode || simRunning} className="flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs text-accent-green hover:text-accent-green hover:bg-accent-green/10 transition-all disabled:opacity-40" title="仿真">
              <Play className="w-3.5 h-3.5" /> <span>仿真</span>
            </button>
          </div>
        )}
      </div>

      {/* RTL 代码区 */}
      {hasGeneratedRTL ? (
        <div ref={previewRef} className="flex-1 flex flex-col min-h-0">
          <div className="flex-1 overflow-auto min-h-[120px]">
            <pre className="p-4 font-rtl text-sm leading-relaxed">
              <code dangerouslySetInnerHTML={{ __html: highlightedCode }} className="block" />
            </pre>
          </div>

          {/* 底部面板 */}
          {hasBottom && (
            <>
              <ResizeHandle direction="vertical" onResize={(dy) => {
                const h = previewRef.current?.clientHeight || 400;
                setBottomPercent(prev => Math.max(15, Math.min(70, prev - (dy / h) * 100)));
              }} />
              <div style={{ height: `${bottomPercent}%`, minHeight: 60 }} className="shrink-0 flex flex-col border-t-2 border-nexus-700 overflow-hidden">
                {/* Tab 切换 */}
                <div className="flex items-center gap-1 px-1 py-1 bg-nexus-900/50 shrink-0">
                  {visibleTabs.map(t => (
                    <button key={t.id} onClick={() => setBottomTab(t.id)}
                      className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all
                        ${currentTab === t.id ? 'bg-nexus-800 text-nexus-200' : 'text-nexus-500 hover:text-nexus-300'}`}>
                      {t.icon ? <t.icon className="w-3 h-3" /> : '📊'}
                      {t.label}
                    </button>
                  ))}
                </div>
                {/* 内容区 */}
                <div className="flex-1 overflow-auto">
                  {currentTab === 'tb' && (
                    <pre className="p-4 font-rtl text-xs leading-relaxed text-nexus-400 h-full">{tbCode}</pre>
                  )}
                  {currentTab === 'sim' && (
                    <pre className="p-4 font-mono text-xs leading-relaxed text-accent-green/80 bg-nexus-950 h-full">{simOutput}</pre>
                  )}
                  {currentTab === 'wf' && (
                    <div className="p-4 h-full overflow-auto"><img src={waveformUrl} alt="波形图" className="w-full rounded-lg" /></div>
                  )}
                </div>
              </div>
            </>
          )}
        </div>
      ) : (
        <div className="flex-1 flex flex-col items-center justify-center text-center px-8">
          <div className="w-16 h-16 rounded-2xl bg-nexus-900 border border-nexus-800 flex items-center justify-center mb-4">
            <Code2 className="w-8 h-8 text-nexus-700" />
          </div>
          <h3 className="text-sm font-medium text-nexus-500 mb-2">尚未生成 RTL 代码</h3>
          <p className="text-xs text-nexus-600 max-w-xs leading-relaxed">请先完成自然语言输入、IR 建模和静态检查，然后点击"生成 RTL"按钮。</p>
        </div>
      )}
    </div>
  );
}

// Verilog 语法高亮（保持不变）
function syntaxHighlightVerilog(code) {
  let html = code.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const keywords = ['module','endmodule','input','output','inout','wire','reg','always','posedge','negedge','assign','begin','end','if','else','case','endcase','default','parameter','localparam','integer','for','while','function','endfunction','task','endtask','generate','endgenerate','genvar'];
  const pr = [];
  html = html.replace(/(\/\*[\s\S]*?\*\/)/g, m => { pr.push(`<span class="text-nexus-600 italic">${m}</span>`); return `\x00PR${pr.length-1}\x00`; });
  html = html.replace(/(\/\/.*)/g, m => { pr.push(`<span class="text-nexus-600 italic">${m}</span>`); return `\x00PR${pr.length-1}\x00`; });
  html = html.replace(/^(\s*`\w+)/gm, m => { pr.push(`<span class="text-accent-purple">${m}</span>`); return `\x00PR${pr.length-1}\x00`; });
  html = html.replace(/("(?:[^"\\]|\\.)*")/g, m => { pr.push(`<span class="text-accent-yellow">${m}</span>`); return `\x00PR${pr.length-1}\x00`; });
  html = html.replace(/\b(\d+'[bdh]\w+|\d+)\b/g, m => { pr.push(`<span class="text-accent-cyan">${m}</span>`); return `\x00PR${pr.length-1}\x00`; });
  const kwP = new RegExp(`\\b(${keywords.join('|')})\\b`, 'g');
  html = html.replace(kwP, m => { pr.push(`<span class="text-accent-blue">${m}</span>`); return `\x00PR${pr.length-1}\x00`; });
  html = html.replace(/\x00PR(\d+)\x00/g, (_, i) => pr[parseInt(i)]);
  return html;
}

import { useMemo, useRef, useState } from 'react';
import { Activity, CheckCircle2, AlertTriangle, ChevronDown, Terminal, ZoomIn, ZoomOut, RotateCcw, Info } from 'lucide-react';
import { workspaceCopy } from './workspaceCopy.js';

const ROW_COLORS = ['#38bdf8', '#34d399', '#f59e0b', '#a78bfa', '#fb7185', '#22d3ee', '#facc15', '#60a5fa'];
const ZOOM_STEPS = [1, 1.5, 2, 3, 4, 6, 8, 12, 16];

function formatBusVal(v, width = 1) {
  if (v === 'x' || v === 'X') return 'X';
  if (v === 'z' || v === 'Z') return 'Z';
  const n = Number(v);
  if (Number.isFinite(n)) {
    const intVal = Math.trunc(n);
    if (width <= 1) return String(intVal);
    return intVal <= 9 ? String(intVal) : `0x${intVal.toString(16).toUpperCase()}`;
  }
  return String(v);
}

function isSingleBitSignal(sig) {
  if (typeof sig?.width === 'number') return sig.width <= 1;
  const pts = sig?.points || [];
  return pts.every(p => p.v === 0 || p.v === 1 || p.v === '0' || p.v === '1' || p.v === 'x' || p.v === 'z');
}

export default function LogicAnalyzerWaveform({
  waveformData = null,
  waveformUrl = '',
  simOutput = '',
  verificationStatus = '',
  moduleName = '',
  lang = 'zh',
}) {
  const copy = workspaceCopy(lang);
  const scrollRef = useRef(null);
  const [zoom, setZoom] = useState(1);
  const [hoverTime, setHoverTime] = useState(null);
  const [logOpen, setLogOpen] = useState(!waveformData && !waveformUrl);

  const signals = waveformData?.signals || [];
  const endTime = Math.max(Number(waveformData?.end_time) || 100, 1);

  // Use authoritative backend verification_status instead of naive /ERROR|FAIL/ regex (which false-positives on "0 errors")
  const verdict = useMemo(() => {
    if (verificationStatus === 'passed') return 'passed';
    if (['failed', 'compile_error', 'timeout', 'tool_error', 'invalid_input'].includes(verificationStatus)) return 'failed';
    if (verificationStatus === 'unverified') return 'unverified';
    if (/^\s*(?:#\s*)?NEXUSRTL_PASS\s*$/m.test(simOutput || '')) return 'passed';
    if (/\bNEXUSRTL_FAIL\b|\*\*\s*(?:Error|Fatal)\b|^\s*#?\s*(?:FATAL|ERROR)\s*:/im.test(simOutput || '')) return 'failed';
    return 'unverified';
  }, [verificationStatus, simOutput]);

  const baseWidth = 560;
  const svgWidth = Math.round(baseWidth * zoom);
  const rowH = 34;
  const padY = 6;

  const zoomIn = () => {
    setZoom(z => {
      const next = ZOOM_STEPS.find(s => s > z + 0.01);
      return next || ZOOM_STEPS[ZOOM_STEPS.length - 1];
    });
  };
  const zoomOut = () => {
    setZoom(z => {
      const prev = [...ZOOM_STEPS].reverse().find(s => s < z - 0.01);
      return prev || ZOOM_STEPS[0];
    });
  };

  const readoutValues = useMemo(() => {
    if (hoverTime === null || !signals.length) return {};
    const out = {};
    for (const sig of signals) {
      let val = sig.points?.[0]?.v ?? '-';
      for (const pt of sig.points || []) {
        if (pt.t <= hoverTime) val = pt.v;
        else break;
      }
      out[sig.name] = formatBusVal(val, sig.width);
    }
    return out;
  }, [hoverTime, signals]);

  if (!signals.length && !waveformUrl && !simOutput) return null;

  const tickCount = Math.min(24, Math.max(4, Math.round(5 * zoom)));

  return (
    <div className="rounded-2xl border border-slate-800 bg-[#0b101b] text-slate-200 shadow-lg overflow-hidden my-1 w-full">
      {/* Header matching Landing Page Logic Analyzer aesthetic */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 border-b border-slate-800/90 bg-[#0f1625]">
        <div className="flex items-center gap-2 min-w-0">
          <Activity className="w-4 h-4 text-emerald-400 shrink-0" />
          <span className="font-mono text-xs font-semibold tracking-tight text-slate-100">
            Logic Analyzer
          </span>
          {moduleName && (
            <span className="font-mono text-[11px] text-slate-400 truncate">· {moduleName}</span>
          )}
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          {signals.length > 0 && (
            <>
              <span
                className={`font-mono tabular-nums text-[11px] w-[92px] text-center px-2 py-0.5 rounded-full border transition-opacity ${
                  hoverTime !== null
                    ? 'text-sky-300 bg-sky-500/10 border-sky-500/25 opacity-100'
                    : 'text-slate-500 bg-slate-900/50 border-slate-800/80 opacity-60'
                }`}
              >
                {hoverTime !== null ? `t = ${hoverTime}` : 't = —'}
              </span>
              <div className="inline-flex items-center gap-0.5 rounded-lg border border-slate-700/80 bg-slate-900/80 px-1 py-0.5 shrink-0">
                <button
                  type="button"
                  onClick={zoomOut}
                  disabled={zoom <= ZOOM_STEPS[0]}
                  className="p-1 rounded text-slate-300 hover:text-white hover:bg-slate-800 disabled:opacity-35 disabled:cursor-not-allowed transition-colors"
                  title={copy('缩小波形', 'Zoom out')}
                  aria-label={copy('缩小波形', 'Zoom out')}
                >
                  <ZoomOut className="w-3.5 h-3.5" />
                </button>
                <span className="font-mono tabular-nums text-[10.5px] text-slate-300 w-[38px] text-center select-none">
                  {zoom}×
                </span>
                <button
                  type="button"
                  onClick={zoomIn}
                  disabled={zoom >= ZOOM_STEPS[ZOOM_STEPS.length - 1]}
                  className="p-1 rounded text-slate-300 hover:text-white hover:bg-slate-800 disabled:opacity-35 disabled:cursor-not-allowed transition-colors"
                  title={copy('放大波形（查看细节周期）', 'Zoom in')}
                  aria-label={copy('放大波形', 'Zoom in')}
                >
                  <ZoomIn className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setZoom(1)}
                  disabled={zoom <= 1}
                  className="p-1 rounded text-slate-400 hover:text-white hover:bg-slate-800 disabled:opacity-25 disabled:cursor-not-allowed transition-colors"
                  title={copy('重置缩放 (1×)', 'Reset zoom')}
                  aria-label={copy('重置缩放', 'Reset zoom')}
                >
                  <RotateCcw className="w-3 h-3" />
                </button>
              </div>
            </>
          )}
          {verdict === 'passed' ? (
            <span className="inline-flex items-center gap-1 font-mono text-[11px] font-semibold text-emerald-400">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>PASS</span>
            </span>
          ) : verdict === 'failed' ? (
            <span className="inline-flex items-center gap-1 font-mono text-[11px] font-semibold text-rose-400">
              <AlertTriangle className="w-3.5 h-3.5" />
              <span>FAIL</span>
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 font-mono text-[11px] font-medium text-amber-400" title={copy('仿真正常结束，但 Testbench 未打印 NEXUSRTL_PASS 标记', 'Simulation exited cleanly without NEXUSRTL_PASS marker')}>
              <Info className="w-3.5 h-3.5" />
              <span>{copy('未自检', 'UNVERIFIED')}</span>
            </span>
          )}
        </div>
      </div>

      {/* Interactive Zoomable SVG Logic Analyzer Waveform */}
      {signals.length > 0 ? (
        <div className="px-3.5 py-3 flex gap-3 min-w-0">
          {/* Fixed signal names + live cursor readout column */}
          <div className="flex flex-col shrink-0 w-28 pt-1">
            {signals.map((sig, idx) => (
              <div
                key={sig.name}
                style={{ height: `${rowH}px` }}
                className="flex items-center justify-between gap-1 pr-1 font-mono text-[11px] text-slate-300"
                title={sig.width > 1 ? `${sig.name}[${sig.width - 1}:0]` : sig.name}
              >
                <span className="truncate">
                  {sig.name}
                  {sig.width > 1 && <span className="text-[9.5px] text-slate-500 ml-0.5">[{sig.width - 1}:0]</span>}
                </span>
                {hoverTime !== null && (
                  <span className="text-[10.5px] font-semibold shrink-0" style={{ color: ROW_COLORS[idx % ROW_COLORS.length] }}>
                    {readoutValues[sig.name]}
                  </span>
                )}
              </div>
            ))}
          </div>

          {/* Horizontally scrollable zoomable wave tracks */}
          <div
            ref={scrollRef}
            className="flex-1 min-w-0 overflow-x-auto pb-1"
            onWheel={e => {
              if (!e.ctrlKey && !e.altKey) return;
              e.preventDefault();
              if (e.deltaY < 0) zoomIn();
              else zoomOut();
            }}
          >
            <svg
              width={svgWidth}
              height={signals.length * rowH + 22}
              viewBox={`0 0 ${svgWidth} ${signals.length * rowH + 22}`}
              className="block select-none cursor-crosshair"
              style={{ minWidth: '100%' }}
              onMouseMove={e => {
                const rect = e.currentTarget.getBoundingClientRect();
                const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(rect.width, 1)));
                setHoverTime(Math.round(ratio * endTime));
              }}
              onMouseLeave={() => setHoverTime(null)}
            >
              {/* Vertical subtle grid ticks + time axis labels */}
              {Array.from({ length: tickCount }, (_, idx) => {
                const ratio = (idx + 1) / (tickCount + 1);
                const x = ratio * svgWidth;
                const tLabel = Math.round(ratio * endTime);
                return (
                  <g key={idx}>
                    <line
                      x1={x}
                      y1={0}
                      x2={x}
                      y2={signals.length * rowH + 4}
                      stroke="rgba(148, 163, 184, 0.13)"
                      strokeDasharray="3 4"
                      strokeWidth="1"
                    />
                    <text
                      x={x}
                      y={signals.length * rowH + 17}
                      textAnchor="middle"
                      fill="#64748b"
                      fontSize="9.5"
                      fontFamily="monospace"
                    >
                      {tLabel}
                    </text>
                  </g>
                );
              })}

              {signals.map((sig, idx) => {
                const color = ROW_COLORS[idx % ROW_COLORS.length];
                const pts = sig.points || [];
                const yTop = idx * rowH + padY;
                const yBot = (idx + 1) * rowH - padY;
                const yMid = (yTop + yBot) / 2;
                const singleBit = isSingleBitSignal(sig);

                return (
                  <g key={sig.name}>
                    {pts.map((pt, pIdx) => {
                      const tStart = pt.t;
                      const tEnd = pIdx + 1 < pts.length ? pts[pIdx + 1].t : endTime;
                      const x1 = (tStart / endTime) * svgWidth;
                      const x2 = Math.max(x1 + 1, (tEnd / endTime) * svgWidth);
                      const segW = x2 - x1;
                      const isX = pt.v === 'x' || pt.v === 'X';
                      const isZ = pt.v === 'z' || pt.v === 'Z';

                      if (isX || isZ) {
                        return (
                          <g key={pIdx}>
                            <rect
                              x={x1}
                              y={yTop + 1}
                              width={segW}
                              height={yBot - yTop - 2}
                              fill={isX ? 'rgba(239,68,68,0.22)' : 'rgba(245,158,11,0.18)'}
                              stroke={isX ? '#ef4444' : '#f59e0b'}
                              strokeWidth="1.2"
                            />
                            {segW > 18 && (
                              <text x={x1 + segW / 2} y={yMid + 3.5} textAnchor="middle" fill={isX ? '#fca5a5' : '#fde68a'} fontSize="9.5" fontFamily="monospace">
                                {isX ? 'X' : 'Z'}
                              </text>
                            )}
                          </g>
                        );
                      }

                      if (singleBit) {
                        const y = Number(pt.v) ? yTop : yBot;
                        const prev = pIdx > 0 ? pts[pIdx - 1] : null;
                        const prevY = prev && prev.v !== 'x' && prev.v !== 'z' ? (Number(prev.v) ? yTop : yBot) : null;
                        return (
                          <g key={pIdx}>
                            {prevY !== null && prevY !== y && (
                              <line x1={x1} y1={prevY} x2={x1} y2={y} stroke={color} strokeWidth="1.75" />
                            )}
                            <line x1={x1} y1={y} x2={x2} y2={y} stroke={color} strokeWidth="1.75" />
                          </g>
                        );
                      }

                      // Multi-bit bus hex diamond block
                      const slant = Math.min(4.5, segW / 3);
                      const d = `M ${x1} ${yMid} L ${x1 + slant} ${yTop} L ${x2 - slant} ${yTop} L ${x2} ${yMid} L ${x2 - slant} ${yBot} L ${x1 + slant} ${yBot} Z`;
                      return (
                        <g key={pIdx}>
                          <path d={d} fill={`${color}18`} stroke={color} strokeWidth="1.25" />
                          {segW > 26 && (
                            <text
                              x={x1 + segW / 2}
                              y={yMid + 3.5}
                              textAnchor="middle"
                              fill={color}
                              fontSize="9.5"
                              fontFamily="monospace"
                            >
                              {formatBusVal(pt.v, sig.width)}
                            </text>
                          )}
                        </g>
                      );
                    })}
                  </g>
                );
              })}

              {/* Interactive hover cursor */}
              {hoverTime !== null && (
                <line
                  x1={(hoverTime / endTime) * svgWidth}
                  y1={0}
                  x2={(hoverTime / endTime) * svgWidth}
                  y2={signals.length * rowH + 4}
                  stroke="#34d399"
                  strokeDasharray="3 3"
                  strokeWidth="1.25"
                />
              )}
            </svg>
          </div>
        </div>
      ) : waveformUrl ? (
        <div className="p-3 bg-[#0b101b]">
          <img src={waveformUrl} alt={copy('仿真波形图', 'Simulation waveform')} className="w-full rounded-lg border border-slate-800" />
        </div>
      ) : null}

      {/* Collapsible simulation log */}
      {simOutput && (
        <div className="border-t border-slate-800/90">
          <button
            type="button"
            onClick={() => setLogOpen(v => !v)}
            className="w-full flex items-center justify-between px-4 py-2 text-[11.5px] text-slate-400 hover:text-slate-200 hover:bg-slate-900/60 transition-colors"
          >
            <span className="inline-flex items-center gap-1.5 font-mono">
              <Terminal className="w-3.5 h-3.5" />
              <span>{copy('仿真输出日志', 'Simulation output log')}</span>
            </span>
            <ChevronDown className={`w-3.5 h-3.5 transition-transform ${logOpen ? 'rotate-180' : ''}`} />
          </button>
          {logOpen && (
            <pre className="px-4 pb-3 pt-1 text-[11.5px] font-mono leading-relaxed text-slate-300 whitespace-pre-wrap break-words max-h-56 overflow-y-auto bg-[#080c15]">
              {simOutput}
            </pre>
          )}
        </div>
      )}
    </div>
  );
}

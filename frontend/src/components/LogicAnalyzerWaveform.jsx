import { useMemo, useState } from 'react';
import { Activity, CheckCircle2, AlertTriangle, ChevronDown, Terminal } from 'lucide-react';
import { workspaceCopy } from './workspaceCopy.js';

const ROW_COLORS = ['#38bdf8', '#34d399', '#f59e0b', '#a78bfa', '#fb7185', '#22d3ee', '#facc15', '#60a5fa'];

function formatBusVal(v) {
  if (v === 'x' || v === 'X') return 'X';
  if (v === 'z' || v === 'Z') return 'Z';
  const n = Number(v);
  if (Number.isFinite(n)) {
    return n <= 9 ? String(n) : `0x${Math.trunc(n).toString(16).toUpperCase()}`;
  }
  return String(v);
}

function isSingleBit(points) {
  return points.every(p => p.v === 0 || p.v === 1 || p.v === '0' || p.v === '1' || p.v === 'x' || p.v === 'z');
}

export default function LogicAnalyzerWaveform({
  waveformData = null,
  waveformUrl = '',
  simOutput = '',
  moduleName = '',
  lang = 'zh',
}) {
  const copy = workspaceCopy(lang);
  const [hoverRatio, setHoverRatio] = useState(null);
  const [logOpen, setLogOpen] = useState(!waveformData && !waveformUrl);

  const signals = waveformData?.signals || [];
  const endTime = Math.max(Number(waveformData?.end_time) || 100, 1);
  const passed = /NEXUSRTL_PASS|ALL\s+TESTS?\s+PASSED|PASS/i.test(simOutput || '') && !/NEXUSRTL_FAIL|FAIL|ERROR/i.test(simOutput || '');
  const failed = /NEXUSRTL_FAIL|FAIL|ERROR/i.test(simOutput || '');

  const svgWidth = 560;
  const rowH = 34;
  const padY = 6;

  const hoverTime = hoverRatio !== null ? Math.round(hoverRatio * endTime) : null;

  const readoutValues = useMemo(() => {
    if (hoverTime === null || !signals.length) return {};
    const out = {};
    for (const sig of signals) {
      let val = sig.points?.[0]?.v ?? '-';
      for (const pt of sig.points || []) {
        if (pt.t <= hoverTime) val = pt.v;
        else break;
      }
      out[sig.name] = formatBusVal(val);
    }
    return out;
  }, [hoverTime, signals]);

  if (!signals.length && !waveformUrl && !simOutput) return null;

  return (
    <div className="rounded-2xl border border-slate-800 bg-[#0b101b] text-slate-200 shadow-lg overflow-hidden my-1">
      {/* Header matching Landing Page Logic Analyzer aesthetic */}
      <div className="flex items-center justify-between gap-2 px-4 py-2.5 border-b border-slate-800/90 bg-[#0f1625]">
        <div className="flex items-center gap-2 min-w-0">
          <Activity className="w-4 h-4 text-emerald-400 shrink-0" />
          <span className="font-mono text-xs font-semibold tracking-tight text-slate-100">
            Logic Analyzer
          </span>
          {moduleName && (
            <span className="font-mono text-[11px] text-slate-400 truncate">· {moduleName}</span>
          )}
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {hoverTime !== null && (
            <span className="font-mono text-[11px] text-sky-300 bg-sky-500/10 border border-sky-500/25 px-2 py-0.5 rounded-full">
              t = {hoverTime}
            </span>
          )}
          {passed ? (
            <span className="inline-flex items-center gap-1 font-mono text-[11px] font-semibold text-emerald-400">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>PASS</span>
            </span>
          ) : failed ? (
            <span className="inline-flex items-center gap-1 font-mono text-[11px] font-semibold text-rose-400">
              <AlertTriangle className="w-3.5 h-3.5" />
              <span>FAIL</span>
            </span>
          ) : (
            <span className="font-mono text-[11px] text-slate-400">{copy('仿真完成', 'SIM DONE')}</span>
          )}
        </div>
      </div>

      {/* Interactive SVG Logic Analyzer Waveform */}
      {signals.length > 0 ? (
        <div className="px-3.5 py-3 overflow-x-auto">
          <div className="flex gap-3 min-w-[460px]">
            {/* Signal names column */}
            <div className="flex flex-col shrink-0 w-24 pt-1">
              {signals.map((sig, idx) => (
                <div
                  key={sig.name}
                  style={{ height: `${rowH}px` }}
                  className="flex items-center justify-between gap-1 pr-1 font-mono text-[11px] text-slate-400"
                  title={sig.name}
                >
                  <span className="truncate">{sig.name}</span>
                  {hoverTime !== null && (
                    <span className="text-[10px] font-semibold" style={{ color: ROW_COLORS[idx % ROW_COLORS.length] }}>
                      {readoutValues[sig.name]}
                    </span>
                  )}
                </div>
              ))}
            </div>

            {/* SVG Wave tracks */}
            <div className="flex-1 min-w-0 relative">
              <svg
                viewBox={`0 0 ${svgWidth} ${signals.length * rowH + 8}`}
                className="w-full h-auto block select-none cursor-crosshair"
                onMouseMove={e => {
                  const rect = e.currentTarget.getBoundingClientRect();
                  const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(rect.width, 1)));
                  setHoverRatio(ratio);
                }}
                onMouseLeave={() => setHoverRatio(null)}
              >
                {/* Vertical subtle grid ticks */}
                {[0.2, 0.4, 0.6, 0.8].map(r => (
                  <line
                    key={r}
                    x1={r * svgWidth}
                    y1={0}
                    x2={r * svgWidth}
                    y2={signals.length * rowH + 4}
                    stroke="rgba(148, 163, 184, 0.12)"
                    strokeDasharray="3 4"
                    strokeWidth="1"
                  />
                ))}

                {signals.map((sig, idx) => {
                  const color = ROW_COLORS[idx % ROW_COLORS.length];
                  const pts = sig.points || [];
                  const yTop = idx * rowH + padY;
                  const yBot = (idx + 1) * rowH - padY;
                  const yMid = (yTop + yBot) / 2;
                  const singleBit = isSingleBit(pts);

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

                        // Multi-bit bus hex diamond block (just like Landing Page!)
                        const slant = Math.min(5, segW / 3);
                        const d = `M ${x1} ${yMid} L ${x1 + slant} ${yTop} L ${x2 - slant} ${yTop} L ${x2} ${yMid} L ${x2 - slant} ${yBot} L ${x1 + slant} ${yBot} Z`;
                        return (
                          <g key={pIdx}>
                            <path d={d} fill={`${color}18`} stroke={color} strokeWidth="1.35" />
                            {segW > 28 && (
                              <text
                                x={x1 + segW / 2}
                                y={yMid + 3.5}
                                textAnchor="middle"
                                fill={color}
                                fontSize="9.5"
                                fontFamily="monospace"
                              >
                                {formatBusVal(pt.v)}
                              </text>
                            )}
                          </g>
                        );
                      })}
                    </g>
                  );
                })}

                {/* Interactive hover cursor */}
                {hoverRatio !== null && (
                  <line
                    x1={hoverRatio * svgWidth}
                    y1={0}
                    x2={hoverRatio * svgWidth}
                    y2={signals.length * rowH + 4}
                    stroke="#34d399"
                    strokeDasharray="3 3"
                    strokeWidth="1.25"
                  />
                )}
              </svg>
            </div>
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

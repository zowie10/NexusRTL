import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Activity, CheckCircle2, AlertTriangle, ChevronDown, Terminal, ZoomIn, ZoomOut, RotateCcw, Info, Sparkles } from 'lucide-react';
import { workspaceCopy } from './workspaceCopy.js';
import { useWorkspacePrefs, updateWorkspacePrefs } from '../lib/workspacePrefs.js';

const ROW_COLORS = ['#38bdf8', '#34d399', '#f59e0b', '#a78bfa', '#fb7185', '#22d3ee', '#facc15', '#60a5fa'];
const ZOOM_STEPS = [1, 1.5, 2, 3, 4, 6, 8, 12, 16, 24, 32, 48, 64];

export function formatBusVal(v, width = 1, radix = 'hex', signed = false) {
  if (v === 'x' || v === 'X') return 'X';
  if (v === 'z' || v === 'Z') return 'Z';
  const n = Number(v);
  if (Number.isFinite(n)) {
    const intVal = Math.trunc(n);
    if (width <= 1) return String(intVal);
    if (radix === 'dec') {
      if (signed && width > 1 && width <= 32) {
        const half = Math.pow(2, width - 1);
        const full = Math.pow(2, width);
        const normalized = ((intVal % full) + full) % full;
        return String(normalized >= half ? normalized - full : normalized);
      }
      return String(intVal);
    }
    if (radix === 'bin') {
      const unsigned = intVal < 0 ? (intVal >>> 0) : intVal;
      const bits = unsigned.toString(2);
      const padded = width > 1 && width <= 16 ? bits.padStart(width, '0') : bits;
      return `0b${padded}`;
    }
    const unsigned = intVal < 0 ? (intVal >>> 0) : intVal;
    return `0x${unsigned.toString(16).toUpperCase()}`;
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
  interfaceDefs = [],
  lang = 'zh',
  onRepairSim = null,
  busy = false,
}) {
  const copy = workspaceCopy(lang);
  const prefs = useWorkspacePrefs();
  const radix = prefs.waveformRadix || 'hex';
  const scrollRef = useRef(null);
  const [zoom, setZoom] = useState(1);
  const [hoverTime, setHoverTime] = useState(null);
  const [waveOpen, setWaveOpen] = useState(prefs.autoExpandWave !== false);
  const [logOpen, setLogOpen] = useState(!waveformData && !waveformUrl);

  const signals = waveformData?.signals || [];
  const endTime = Math.max(Number(waveformData?.end_time) || 100, 1);

  const signedByName = useMemo(() => {
    const map = {};
    for (const def of interfaceDefs || []) {
      if (def?.signalName && def.signed === true) {
        map[String(def.signalName).toLowerCase()] = true;
      }
    }
    return map;
  }, [interfaceDefs]);
  const isSigSigned = useCallback(
    sig => Boolean(sig?.signed || signedByName[String(sig?.name || '').toLowerCase()]),
    [signedByName],
  );

  // Use authoritative backend verification_status instead of naive /ERROR|FAIL/ regex (which false-positives on "0 errors")
  const verdict = useMemo(() => {
    if (verificationStatus === 'passed') return 'passed';
    if (['failed', 'compile_error', 'timeout', 'tool_error', 'invalid_input'].includes(verificationStatus)) return 'failed';
    if (verificationStatus === 'unverified') return 'unverified';
    if (/^\s*(?:#\s*)?(?:\[PASS\]\s*)?NEXUSRTL_PASS(?:\b|[:\s—-].*)$/m.test(simOutput || '')) return 'passed';
    if (/\bNEXUSRTL_FAIL\b|\*\*\s*(?:Error|Fatal)\b|^\s*#?\s*(?:FATAL|ERROR)\s*:/im.test(simOutput || '')) return 'failed';
    return 'unverified';
  }, [verificationStatus, simOutput]);

  const baseWidth = 560;
  const svgWidth = Math.round(baseWidth * zoom);
  const rowH = 34;
  const padY = 6;

  const zoomIn = useCallback(() => {
    setZoom(z => {
      const next = ZOOM_STEPS.find(s => s > z + 0.01);
      return next || ZOOM_STEPS[ZOOM_STEPS.length - 1];
    });
  }, []);
  const zoomOut = useCallback(() => {
    setZoom(z => {
      const prev = [...ZOOM_STEPS].reverse().find(s => s < z - 0.01);
      return prev || ZOOM_STEPS[0];
    });
  }, []);

  useEffect(() => {
    if (!signals.length || !waveOpen) return undefined;
    const onKeyDown = e => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const activeEl = document.activeElement;
      const tag = activeEl?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || activeEl?.isContentEditable) return;
      if (document.querySelector('dialog:modal')) return;
      if (e.key === '+' || e.key === '=') {
        e.preventDefault();
        zoomIn();
      } else if (e.key === '-' || e.key === '_') {
        e.preventDefault();
        zoomOut();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [signals.length, waveOpen, zoomIn, zoomOut]);

  const readoutValues = useMemo(() => {
    if (!signals.length) return {};
    const out = {};
    const sampleT = hoverTime !== null ? hoverTime : 0;
    for (const sig of signals) {
      let val = sig.points?.[0]?.v ?? '-';
      for (const pt of sig.points || []) {
        if (pt.t <= sampleT) val = pt.v;
        else break;
      }
      out[sig.name] = formatBusVal(val, sig.width, radix, isSigSigned(sig));
    }
    return out;
  }, [hoverTime, signals, radix, isSigSigned]);

  if (!signals.length && !waveformUrl && !simOutput) return null;

  const tickCount = Math.max(4, Math.min(240, Math.round(svgWidth / 110)));

  return (
    <div className="rounded-2xl border border-slate-800 bg-[#0b101b] text-slate-200 shadow-lg overflow-hidden my-1 w-full">
      {/* Header matching Landing Page Logic Analyzer aesthetic */}
      <div className="flex flex-wrap items-center justify-between gap-1.5 px-3 py-2 border-b border-slate-800/90 bg-[#0f1625]">
        <div className="flex items-center gap-1.5 min-w-0">
          <Activity className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
          <span className="font-mono text-[11.5px] font-semibold tracking-tight text-slate-100 whitespace-nowrap">
            Logic Analyzer
          </span>
          {moduleName && (
            <span className="font-mono text-[10.5px] text-slate-400 truncate max-w-[90px]">· {moduleName}</span>
          )}
          {waveformData?.coverage?.total_bits > 0 && (
            <span
              className="inline-flex items-center px-1.5 py-0.5 rounded-full font-mono text-[9.5px] border border-emerald-500/25 bg-emerald-500/10 text-emerald-300 shrink-0 whitespace-nowrap"
              title={copy(
                `端口比特翻转率 ${waveformData.coverage.toggle_pct}%（${waveformData.coverage.toggled_bits}/${waveformData.coverage.total_bits} bit 已双态翻转 · 共 ${waveformData.coverage.transitions} 次信号跳变）`,
                `Toggle coverage ${waveformData.coverage.toggle_pct}% (${waveformData.coverage.toggled_bits}/${waveformData.coverage.total_bits} bits toggled · ${waveformData.coverage.transitions} transitions)`,
              )}
            >
              <span>{copy(`翻转 ${waveformData.coverage.toggle_pct}%`, `Toggle ${waveformData.coverage.toggle_pct}%`)}</span>
            </span>
          )}
        </div>
        <div className="flex items-center gap-1 shrink-0">
          {verdict !== 'passed' && typeof onRepairSim === 'function' && (
            <button
              type="button"
              disabled={busy}
              onClick={onRepairSim}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10.5px] font-medium bg-sky-500/20 hover:bg-sky-500/30 text-sky-200 border border-sky-400/35 transition-colors disabled:opacity-45 disabled:cursor-not-allowed shrink-0"
              title={copy('基于仿真/编译报错日志，由 AI 自动修复 RTL 或 Testbench 并重跑验证', 'Automatically heal RTL/Testbench from simulation log and re-run verification')}
            >
              <Sparkles className="w-3 h-3 text-sky-300" />
              <span>{copy('AI 自愈重跑', 'AI Heal & Re-run')}</span>
            </button>
          )}
          {signals.length > 0 && (
            <>
              <span
                className={`font-mono tabular-nums text-[10px] w-[92px] text-center px-1.5 py-0.5 rounded-full border transition-opacity whitespace-nowrap truncate shrink-0 ${
                  hoverTime !== null
                    ? 'text-sky-300 bg-sky-500/10 border-sky-500/25 opacity-100'
                    : 'text-slate-500 bg-slate-900/50 border-slate-800/80 opacity-60'
                }`}
              >
                {hoverTime !== null ? `t = ${hoverTime}` : 't = —'}
              </span>
              <div className="inline-flex items-center rounded-lg border border-slate-700/80 bg-slate-900/80 p-0.5 shrink-0" role="group" aria-label={copy('总线进制', 'Bus radix')}>
                {[
                  { id: 'hex', label: 'Hex' },
                  { id: 'dec', label: 'Dec' },
                  { id: 'bin', label: 'Bin' },
                ].map(opt => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => updateWorkspacePrefs({ waveformRadix: opt.id })}
                    className={`px-1.5 py-0.5 rounded text-[10px] font-mono transition-colors ${
                      radix === opt.id
                        ? 'bg-sky-500/25 text-sky-200 font-semibold'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                    title={copy(`切换为 ${opt.label}`, `Switch to ${opt.label}`)}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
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
        !waveOpen ? (
          <div className="px-3.5 py-2.5 flex items-center justify-between text-xs text-slate-400">
            <span>{copy(`已采集 ${signals.length} 路信号波形`, `${signals.length} signal tracks captured`)}</span>
            <button
              type="button"
              onClick={() => setWaveOpen(true)}
              className="px-2.5 py-1 rounded-md border border-slate-700 bg-slate-800/80 text-slate-200 hover:bg-slate-700 transition-colors"
            >
              {copy('展开波形图', 'Expand waveform')}
            </button>
          </div>
        ) : (
        <div className="px-3.5 py-3 flex gap-3 min-w-0">
          {/* Fixed signal names + live/initial value readout column (GTKWave style: no empty void, zero hover jitter) */}
          <div className={`flex flex-col shrink-0 pt-1 pr-2.5 border-r border-slate-800/80 ${radix === 'bin' ? 'w-44' : 'w-32'}`}>
            {signals.map((sig, idx) => (
              <div
                key={sig.name}
                style={{ height: `${rowH}px` }}
                className="flex items-center justify-between gap-1.5 font-mono text-[11px] text-slate-300"
                title={sig.width > 1 ? `${sig.name}[${sig.width - 1}:0]` : sig.name}
              >
                <span className="truncate">
                  {sig.name}
                  {sig.width > 1 && <span className="text-[9.5px] text-slate-500 ml-0.5">[{sig.width - 1}:0]</span>}
                </span>
                <span
                  className={`text-[10.5px] font-semibold tabular-nums shrink-0 transition-opacity duration-150 ${hoverTime !== null ? 'opacity-100' : 'opacity-45'}`}
                  style={{ color: ROW_COLORS[idx % ROW_COLORS.length] }}
                >
                  {readoutValues[sig.name]}
                </span>
              </div>
            ))}
          </div>

          {/* Horizontally scrollable zoomable wave tracks */}
          <div
            ref={scrollRef}
            className="la-wave-scroll flex-1 min-w-0 overflow-x-auto pb-2"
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
                      const fullLabel = formatBusVal(pt.v, sig.width, radix, isSigSigned(sig));
                      const innerW = segW - slant * 2 - 4;
                      const charW = 5.9;
                      let displayLabel = '';
                      if (fullLabel.length * charW <= innerW) {
                        displayLabel = fullLabel;
                      } else if (radix === 'bin' && fullLabel.startsWith('0b')) {
                        const bare = fullLabel.slice(2);
                        if (bare.length * charW <= innerW) displayLabel = bare;
                      }
                      return (
                        <g key={pIdx}>
                          <path d={d} fill={`${color}18`} stroke={color} strokeWidth="1.25">
                            <title>{`${sig.name} = ${fullLabel} @ t=${tStart}`}</title>
                          </path>
                          {displayLabel && (
                            <text
                              x={x1 + segW / 2}
                              y={yMid + 3.5}
                              textAnchor="middle"
                              fill={color}
                              fontSize="9.5"
                              fontFamily="monospace"
                              pointerEvents="none"
                            >
                              {displayLabel}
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
        )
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

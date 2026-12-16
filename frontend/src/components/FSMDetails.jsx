import { Clock } from 'lucide-react';
import { useNexus } from '../context/NexusContext';
import { frontendToBackendIR } from '../data/irConverter.js';
import GlassSelect from './GlassSelect';
import { GlassLayer } from './liquid-glass/glass-layer';
import { workspaceCopy } from './workspaceCopy.js';

const IR_GLASS_OPTICS = {
  outlineColor: '#000000',
  outlineAlpha: 0.1,
  outlineWidth: 0.8,
  inner: 0.3,
  reflection: 0.3,
  caustic: 0.24,
  rim: 0.95,
  mirror: 0.35,
  saturation: 1.75,
  shadow: 1.25,
  shadowSoftness: 3.4,
  shadowOffset: 1.5,
  shadowFlush: true,
  cursorLight: true,
  dark: {
    tint: 0.46,
    tintColor: '#141822',
    borderColor: '#ffffff',
    borderAlpha: 0.3,
    outlineColor: '#000000',
    outlineAlpha: 0.26,
  },
};

export function ModuleNameEditor({ lang = 'zh' }) {
  const copy = workspaceCopy(lang);
  const { state, setModuleName } = useNexus();
  const label = copy('模块名', 'Module name');
  return (
    <label data-glass-host="" data-ir-target="module_name" className="ws-ir-module-row text-xs rounded-[14px]">
      <GlassLayer material="clear" tint={0.48} blur={3.5} swell={false} pull={false} restHeight={42} optics={IR_GLASS_OPTICS} />
      <span className="text-[11.5px] font-medium text-slate-500 dark:text-slate-400 shrink-0">{label}</span>
      <input aria-label={label} className="ws-ir-module-input" value={state.moduleName ?? state.backendIR?.module_name ?? 'unnamed_module'} onChange={e => setModuleName(e.target.value)} />
    </label>
  );
}

export default function FSMDetails({ lang = 'zh' }) {
  const copy = workspaceCopy(lang);
  const { state, setFSMDetails } = useNexus();
  const fsm = state.fsmDetails ?? state.backendIR?.timing_fsm ?? {};
  if (!fsm.fsm_states?.length && !fsm.fsm_transitions?.length) return null;
  const currentIR = frontendToBackendIR(state);
  const update = fields => setFSMDetails({ ...fsm, ...fields });
  const editState = (index, fields) => update({ fsm_states: fsm.fsm_states.map((s, i) => i === index ? { ...s, ...fields } : s) });
  const unknown = copy('未知', 'Unknown');
  const input = (label, value, change, target) => <label data-ir-target={target} className="block my-1">{label}<input aria-label={label} className="ml-2 p-1 border border-slate-200 dark:border-slate-700 rounded-md bg-transparent max-w-full" value={value ?? ''} placeholder={copy('未知 / 未指定', 'Unknown / Unspecified')} onChange={e => change(e.target.value)} /></label>;
  const stateCount = (fsm.fsm_states || []).length;
  const transCount = (fsm.fsm_transitions || []).length;
  return <section data-glass-host="" data-ir-target="timing_fsm" aria-label={copy('FSM 详细规格', 'FSM details')} className="ws-ir-card rounded-[16px]">
    <GlassLayer material="clear" tint={0.5} blur={3.5} swell={false} pull={false} restHeight={56} optics={IR_GLASS_OPTICS} />
    <div className="ws-ir-card-header">
      <span className="ws-ir-icon-badge bg-emerald-500/10"><Clock className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" /></span>
      <span className="text-[12px] font-semibold tracking-tight text-slate-800 dark:text-slate-100 truncate">{copy('时序与状态迁移 · FSM 详细规格', 'Timing & FSM · FSM Details')}</span>
      <span className="ws-ir-count-pill shrink-0">{copy(`${stateCount} 状态 · ${transCount} 转移`, `${stateCount} states · ${transCount} trans`)}</span>
    </div>
    <div className="p-3.5 text-xs space-y-2">
    {input(copy('流水线级数', 'Pipeline stages'), fsm.pipeline_stages ?? 0, v => update({ pipeline_stages: Number(v) }), 'fsm-pipeline_stages')}
    {input(copy('FSM 初始状态', 'Initial state'), fsm.initial_state, v => update({ initial_state: v || null, initial_state_source_type: 'explicit' }), 'fsm-initial_state')}
    <p data-ir-target="fsm-initial_state_source_type">{copy('初态来源：', 'Initial state source: ')}{fsm.initial_state_source_type || unknown}</p>
    {input(copy('时钟信号', 'Clock signal'), fsm.clock_name, v => update({ clock_name: v, clock_source_type: 'explicit' }), 'fsm-clock_name')}
    <div data-ir-target="fsm-clock_edge" className="flex items-center">
      <label htmlFor="fsm-clock-edge">{copy('时钟边沿', 'Clock edge')}</label>
      <GlassSelect plain id="fsm-clock-edge" label={copy('时钟边沿', 'Clock edge')} className="ml-2 ws-ir-signed-select min-w-[96px]" value={fsm.clock_edge || ''}
        onChange={value => update({ clock_edge: value || null, clock_source_type: 'explicit' })}
        options={[{ value: '', label: unknown }, { value: 'posedge', label: 'posedge' }, { value: 'negedge', label: 'negedge' }]} />
    </div>
    <p data-ir-target="fsm-clock_source_type">{copy('时钟来源：', 'Clock source: ')}{fsm.clock_source_type || unknown}</p>
    {input(copy('复位信号', 'Reset signal'), fsm.reset_name, v => update({ reset_name: v, reset_source_type: 'explicit' }), 'fsm-reset_name')}
    <p data-ir-target="fsm-reset_source_type">{copy('复位方式：', 'Reset behavior: ')}{currentIR.constraints?.reset_behavior || 'unspecified'} · {copy('来源：', 'Source: ')}{fsm.reset_source_type || unknown}</p>
    {(currentIR.interface_def || []).filter(p => p.direction === 'output').map(p => <p key={p.name}>{p.name} registered{copy('：', ': ')}{p.registered == null ? unknown : String(p.registered)}</p>)}
    {(fsm.fsm_states || []).map((s, index) => <div data-ir-target={`fsm-state-${index}`} key={index} className="border-t pt-2">
      <strong>{s.name}</strong>
      {input(copy(`${s.name} 状态描述`, `${s.name} description`), s.description, v => editState(index, { description: v }))}
      {(s.outputs || []).map((o, oi) => <div data-ir-target={`fsm-state-${index}-output-${oi}`} key={oi}>
        {input(copy(`${s.name} 输出信号 ${oi + 1}`, `${s.name} output signal ${oi + 1}`), o.signal_name, v => editState(index, { outputs: s.outputs.map((x, j) => j === oi ? { ...x, signal_name: v, source_type: 'explicit' } : x) }))}
        {input(copy(`${s.name} ${o.signal_name} 输出值`, `${s.name} ${o.signal_name} value`), o.value, v => editState(index, { outputs: s.outputs.map((x, j) => j === oi ? { ...x, value: v, source_type: 'explicit' } : x) }))}
      </div>)}
      {input(copy(`${s.name} 默认转移`, `${s.name} default transition`), s.default_transition, v => editState(index, { default_transition: v || null }))}
    </div>)}
    {(fsm.fsm_transitions || []).map((t, index) => <div data-ir-target={`fsm-transition-${index}`} key={index} className="border-t pt-2">
      {input(copy(`条件边 ${index + 1} 源状态`, `Transition ${index + 1} source`), t.from_state, v => update({ fsm_transitions: fsm.fsm_transitions.map((x, i) => i === index ? { ...x, from_state: v } : x) }))}
      {input(copy(`条件边 ${index + 1} 目标状态`, `Transition ${index + 1} target`), t.to_state, v => update({ fsm_transitions: fsm.fsm_transitions.map((x, i) => i === index ? { ...x, to_state: v } : x) }))}
      {input(copy(`条件边 ${index + 1} 条件`, `Transition ${index + 1} condition`), t.condition, v => update({ fsm_transitions: fsm.fsm_transitions.map((x, i) => i === index ? { ...x, condition: v } : x) }))}
    </div>)}
    </div>
  </section>;
}

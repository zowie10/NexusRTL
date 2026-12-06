const fsmFields = new Set(['pipeline_stages', 'initial_state', 'initial_state_source_type', 'clock_name', 'clock_edge', 'clock_source_type', 'reset_name', 'reset_source_type']);

export function resolveIRTarget(field, state) {
  if (typeof field !== 'string' || !field.trim()) return null;
  field = field.trim();
  if (field === 'module_name') return 'module_name';
  if (field === 'notes' || field === 'exception_logic') return field;
  const fsm = state.fsmDetails ?? state.backendIR?.timing_fsm ?? {};
  const detailed = !!(fsm.fsm_states?.length || fsm.fsm_transitions?.length);
  const rows = [...(state.interfaceDefs || []), ...(state.timingFSM || []), ...(state.controlDataFlow || []), ...(state.constraints || [])];
  if (rows.some(row => row.id === field)) {
    if (detailed && /^fsm-\d+$/.test(field)) {
      const index = Number(field.slice(4)) - 1;
      return fsm.fsm_transitions?.length ? `fsm-transition-${index}` : `fsm-state-${index}`;
    }
    return field;
  }
  const match = /^(interface_def|(?:control_data_flow\.)?trigger_sources|(?:control_data_flow\.)?data_path_logic)(?:\[([^\]]+)\])?(?:\.([a-z_]+))?$/.exec(field);
  if (match) {
    const group = match[1].replace('control_data_flow.', '');
    const fields = {
      interface_def: ['name', 'width', 'direction', 'signed', 'cdc_flag', 'cdc_sync_mechanism', 'description', 'registered'],
      trigger_sources: ['signal_name', 'trigger_condition', 'source_signals', 'logic_description'],
      data_path_logic: ['name', 'expression', 'description'],
    };
    if (match[3] && !fields[group].includes(match[3])) return null;
    if (match[2] === undefined) return group;
    const list = group === 'interface_def' ? state.interfaceDefs || [] : (state.controlDataFlow || []).filter(r => r.id.startsWith(group === 'trigger_sources' ? 'ts-' : 'dp-'));
    const key = group === 'data_path_logic' ? 'name' : 'signalName';
    const selector = match[2];
    const named = /^(name|signal_name)=(.+)$/.exec(selector);
    if (named && named[1] !== (group === 'trigger_sources' ? 'signal_name' : 'name')) return null;
    const row = /^\d+$/.test(selector) ? list[Number(selector)] : list.find(r => r[key] && r[key] === (named?.[2] ?? selector));
    return row?.id ?? null;
  }
  if (field === 'constraints' || /^constraints\.(reset_behavior|reset_value|overflow_handling|clock_frequency_mhz|max_latency_cycles|additional_constraints)$/.test(field)) return state.constraints?.[0]?.id ?? 'constraints';
  if (field === 'control_data_flow') return 'control_data_flow';
  if (field === 'timing_fsm') return detailed ? 'timing_fsm' : 'timing_fsm_legacy';
  const scalar = /^timing_fsm\.([a-z_]+)$/.exec(field);
  if (scalar && fsmFields.has(scalar[1])) return detailed ? `fsm-${scalar[1]}` : (state.timingFSM?.[0]?.id ?? 'timing_fsm_legacy');
  const detail = /^timing_fsm\.(fsm_states|fsm_transitions)(?:\[([^\]]+)\])?(?:\.(.+))?$/.exec(field);
  if (!detail || !detailed) return null;
  const [, collection, selector, tail] = detail;
  if (selector === undefined) return tail ? null : 'timing_fsm';
  const list = fsm[collection] || [];
  const name = selector.replace(/^name=/, '');
  const index = /^\d+$/.test(selector) ? Number(selector) : collection === 'fsm_states' ? list.findIndex(s => s.name && s.name === name) : -1;
  if (!list[index]) return null;
  const base = collection === 'fsm_states' ? `fsm-state-${index}` : `fsm-transition-${index}`;
  if (!tail) return base;
  const allowed = collection === 'fsm_states' ? ['name', 'description', 'default_transition', 'outputs'] : ['from_state', 'to_state', 'condition'];
  if (allowed.includes(tail)) return base;
  const output = /^outputs\[(\d+)\](?:\.(signal_name|value|source_type))?$/.exec(tail);
  return collection === 'fsm_states' && output && list[index].outputs?.[Number(output[1])] ? `${base}-output-${Number(output[1])}` : null;
}

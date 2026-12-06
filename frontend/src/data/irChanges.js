const labels = {
  module_name: '模块名', interface_def: '接口', timing_fsm: '时序与状态',
  control_data_flow: '控制与数据流', constraints: '边界约束',
  name: '名称', width: '位宽', direction: '方向', signed: '符号类型 (signed)',
  cdc_flag: '跨时钟域', cdc_sync_mechanism: '同步机制', description: '说明',
  source_type: '信息来源', clock_name: '时钟信号', reset_name: '复位信号',
  pipeline_stages: '流水线级数', fsm_states: '状态', fsm_transitions: '状态迁移',
  from_state: '源状态', to_state: '目标状态', condition: '迁移条件',
  trigger_sources: '输出驱动', data_path_logic: '数据通路', signal_name: '信号名',
  trigger_condition: '触发条件', source_signals: '源信号', logic_description: '驱动逻辑',
  expression: '表达式', reset_behavior: '复位方式', reset_value: '复位初值',
  overflow_handling: '溢出处理', clock_frequency_mhz: '时钟频率 (MHz)',
  max_latency_cycles: '最大延迟 (周期)', arithmetic_type: '算术类型',
  additional_constraints: '附加约束', notes: '设计备注', exception_logic: '异常处理',
  behavior_summary: '行为摘要', registered: '寄存输出', initial_state: 'FSM 初态',
  initial_state_source_type: '初态来源', outputs: '状态输出', value: '输出值',
  default_transition: '默认转移', clock_edge: '时钟边沿', clock_source_type: '时钟来源', reset_source_type: '复位来源',
};

export function formatIRValue(value, field) {
  if (value === null || value === undefined) return '未指定';
  if (field === 'signed') return value === true ? '有符号 (true)' : value === false ? '无符号 (false)' : String(value);
  if (value === '') return '空值';
  if (typeof value === 'boolean') return value ? '是 (true)' : '否 (false)';
  if (typeof value === 'object') return JSON.stringify(value, null, 2);
  return String(value);
}

/** Compare actual canonical IR values, including fields not represented by the table. */
export function buildIRChanges(before, after) {
  const changes = [];
  const equal = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const keyOf = item => item?.name ?? item?.signal_name ??
    (item?.from_state !== undefined ? `${item.from_state} → ${item.to_state}` : null);
  function visit(a, b, path, title, rowId = null) {
    if (equal(a, b)) return;
    if (Array.isArray(a) && Array.isArray(b)) {
      const keyed = [...a, ...b].every(item => keyOf(item) !== null)
        && new Set(a.map(keyOf)).size === a.length && new Set(b.map(keyOf)).size === b.length;
      if (keyed) {
        for (const key of new Set([...a.map(keyOf), ...b.map(keyOf)])) {
          const index = b.findIndex(item => keyOf(item) === key);
          const prefix = path === 'interface_def' ? 'if' : path.endsWith('trigger_sources') ? 'ts'
            : path.endsWith('data_path_logic') ? 'dp' : path.endsWith('fsm_transitions') ? 'fsm' : null;
          visit(a.find(item => keyOf(item) === key), b[index], `${path}[${key}]`, `${title} · ${key}`,
            prefix && index >= 0 ? `${prefix}-${index + 1}` : rowId);
        }
        return;
      }
    } else if (a && b && typeof a === 'object' && typeof b === 'object'
      && !Array.isArray(a) && !Array.isArray(b)) {
      for (const key of new Set([...Object.keys(a), ...Object.keys(b)])) {
        visit(a[key], b[key], path ? `${path}.${key}` : key,
          title ? `${title} · ${labels[key] || key}` : labels[key] || key,
          key === 'constraints' ? 'con-1' : rowId);
      }
      return;
    }
    const field = path.split('.').at(-1);
    changes.push({ path, label: title, rowId,
      kind: a === undefined ? 'added' : b === undefined ? 'removed' : 'changed',
      before: a === undefined ? '不存在' : formatIRValue(a, field),
      after: b === undefined ? '已删除' : formatIRValue(b, field) });
  }
  visit(before, after, '', '');
  return changes;
}

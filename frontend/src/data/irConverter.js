/**
 * NexusRTL 前端→后端 数据格式转换工具
 *
 * 前端 IR 数据结构（扁平数组 + id）  ←→  后端 HardwareIR（嵌套对象）
 */

// ============================================================
// 前端 → 后端
// ============================================================

/**
 * 从前端 state 中提取 stateTransition 字符串里的 FSM 状态名
 * 例: "IDLE → CALC → DONE" → ["IDLE", "CALC", "DONE"]
 */
function parseStateNames(transitionStr) {
  if (!transitionStr) return [];
  return transitionStr
    .split(/→|->|=>/)
    .map(s => s.trim())
    .filter(Boolean);
}

export function frontendToBackendIR(state) {
  if (state.backendIR) return mergeEditedIR(state);
  const { interfaceDefs, timingFSM, controlDataFlow, constraints, notes, exceptionLogic } = state;

  const triggerSources = (controlDataFlow || []).filter(r => String(r.id || '').startsWith('ts-'));
  const dataPathLogic = (controlDataFlow || []).filter(r => String(r.id || '').startsWith('dp-'));

  // 收集所有 FSM 状态名
  const allStates = new Set();
  const transitions = [];
  timingFSM.forEach(row => {
    const states = parseStateNames(row.stateTransition);
    states.forEach(s => allStates.add(s));
    // 构建状态迁移
    for (let i = 0; i < states.length - 1; i++) {
      transitions.push({
        from_state: states[i],
        to_state: states[i + 1],
        condition: row.condition || '',
      });
    }
  });

  const pipelineStages = timingFSM.length > 0
    ? parseInt(timingFSM[0].pipelineStages) || 0
    : 0;

  return {
    module_name: state.moduleName || 'unnamed_module',
    interface_def: interfaceDefs.map(d => ({
      name: d.signalName,
      width: parseInt(d.bitWidth, 10) || 0,
      direction: d.direction || 'input',
      signed: d.signed ?? null,
      cdc_flag: !!(d.cdc && d.cdc !== '—' && d.cdc !== '同步域 A'),
      cdc_sync_mechanism: cdcMechanism(d.cdc),
      description: '',
    })),
    timing_fsm: {
      clock_name: '',
      reset_name: '',
      ...structuredClone(state.fsmDetails || {}),
      pipeline_stages: pipelineStages,
      fsm_states: state.fsmDetails?.fsm_states ?? [...allStates].map(name => ({ name, description: '' })),
      fsm_transitions: state.fsmDetails?.fsm_transitions ?? transitions,
    },
    control_data_flow: {
      trigger_sources: (triggerSources || []).map((ts, i) => ({
        signal_name: ts.signalName || `signal_${i}`,
        trigger_condition: ts.triggerCondition || '',
        source_signals: [],
        logic_description: ts.logicExpr || '',
      })),
      data_path_logic: (dataPathLogic || []).map((dp, i) => ({
        name: dp.name || `logic_${i}`,
        expression: dp.expression || '',
        description: dp.description || '',
      })),
    },
    constraints: {
      reset_behavior: 'unspecified',
      reset_value: constraints.length > 0 ? (constraints[0].resetValue === '未指定' ? '' : (constraints[0].resetValue || '0')) : '',
      overflow_handling: constraints.length > 0
        ? normalizeOverflow(constraints[0].overflowHandling)
        : 'unspecified',
      clock_frequency_mhz: null,
      max_latency_cycles: null,
      additional_constraints: constraints.map(c => c.edgeCase || '').filter(s => s.trim()),
    },
    notes: notes || '',
    exception_logic: exceptionLogic || '',
  };
}

function cdcMechanism(value) {
  return !value || ['—', '同步域 A', '跨时钟域'].includes(value) ? null : String(value);
}

function normalizeOverflow(value) {
  const aliases = { '未指定': 'unspecified', '饱和': 'saturate', '回绕': 'wrap', '进位输出': 'carry_out', '异常': 'trap' };
  // 未识别的编辑值交给后端校验，不能悄悄降级为 wrap。
  return aliases[value] ?? (value || 'unspecified');
}

/** 原始 IR 是事实源；表格不能显示的字段也必须随请求和导出保留。 */
function mergeEditedIR(state) {
  const ir = structuredClone(state.backendIR);
  const original = backendToFrontendIR(state.backendIR);
  if (state.moduleName !== undefined) ir.module_name = state.moduleName;
  if (state.fsmDetails) ir.timing_fsm = structuredClone(state.fsmDetails);
  const changed = (row, before, key) => row[key] !== undefined && row[key] !== before?.[key];
  const mergeRows = (rows, beforeRows, sourceRows, fields) => rows.map(row => {
    const index = beforeRows.findIndex(before => before.id === row.id);
    const before = beforeRows[index];
    const result = structuredClone(sourceRows[index] || {});
    for (const [viewKey, backendKey, convert = v => v] of fields) {
      if (changed(row, before, viewKey)) result[backendKey] = convert(row[viewKey]);
    }
    return result;
  });
  ir.interface_def = mergeRows(state.interfaceDefs, original.interfaceDefs, ir.interface_def || [], [
    ['signalName', 'name'], ['bitWidth', 'width', v => v === '未定义' || v === '' ? 0 : Number(v)],
    ['direction', 'direction'], ['signed', 'signed'],
    ['cdc', 'cdc_flag', v => !!v && !['—', '同步域 A'].includes(v)],
    ['cdc', 'cdc_sync_mechanism', cdcMechanism],
  ]);
  const timing = ir.timing_fsm ||= {};
  const originalStates = timing.fsm_states || [];
  if (JSON.stringify(state.timingFSM) !== JSON.stringify(original.timingFSM)) {
    const rows = state.timingFSM || [];
    if (rows.length && changed(rows[0], original.timingFSM[0], 'pipelineStages')) {
      timing.pipeline_stages = Number(rows[0].pipelineStages);
    }
    const transitions = [];
    const names = new Set();
    rows.forEach(row => {
      const states = parseStateNames(row.stateTransition);
      states.forEach(name => names.add(name));
      const index = original.timingFSM.findIndex(before => before.id === row.id);
      for (let i = 0; i < states.length - 1; i++) {
        transitions.push({ ...(timing.fsm_transitions?.[index] || {}),
          from_state: states[i], to_state: states[i + 1], condition: row.condition || '' });
      }
    });
    // 无迁移的状态也属于规格，不能因为表格只显示边就删除它们。
    timing.fsm_states = [...originalStates, ...[...names].filter(name => !originalStates.some(s => s.name === name))
      .map(name => ({ name, description: '' }))];
    if (!original.timingFSM.some(row => parseStateNames(row.stateTransition).length > 1)) {
      timing.fsm_states = rows.flatMap(row => parseStateNames(row.stateTransition).map(name => ({
        ...(originalStates.find(s => s.name === name) || {}), name,
        description: parseStateNames(row.stateTransition).length === 1 ? row.condition || '' : '',
      })));
    }
    timing.fsm_transitions = transitions;
  }
  const cdf = ir.control_data_flow ||= {};
  const rows = state.controlDataFlow ?? [...(state.triggerSources || []), ...(state.dataPathLogic || [])];
  cdf.trigger_sources = mergeRows(rows.filter(r => r.id.startsWith('ts-')), original.triggerSources, cdf.trigger_sources || [], [
    ['signalName', 'signal_name'], ['triggerCondition', 'trigger_condition'], ['logicExpr', 'logic_description'],
  ]);
  cdf.data_path_logic = mergeRows(rows.filter(r => r.id.startsWith('dp-')), original.dataPathLogic, cdf.data_path_logic || [], [
    ['name', 'name'], ['expression', 'expression'], ['description', 'description'],
  ]);
  const con = ir.constraints ||= {};
  const row = state.constraints?.[0];
  if (row) {
    if (changed(row, original.constraints[0], 'overflowHandling')) con.overflow_handling = normalizeOverflow(row.overflowHandling);
    if (changed(row, original.constraints[0], 'resetValue')) con.reset_value = row.resetValue === '未指定' ? '' : row.resetValue;
    if (JSON.stringify(state.constraints.map(c => c.edgeCase)) !== JSON.stringify(original.constraints.map(c => c.edgeCase))) {
      con.additional_constraints = state.constraints.map(c => c.edgeCase || '').filter(Boolean);
    }
  }
  if (state.notes !== undefined && state.notes !== original.notes) ir.notes = state.notes;
  if (state.exceptionLogic !== undefined && state.exceptionLogic !== original.exceptionLogic) ir.exception_logic = state.exceptionLogic;
  return ir;
}


// ============================================================
// 后端 → 前端
// ============================================================

export function backendToFrontendIR(ir) {
  const iface = ir.interface_def || [];
  const tfsm = ir.timing_fsm || {};
  const cdf = ir.control_data_flow || {};
  const con = ir.constraints || {};

  // ① 接口定义
  const interfaceDefs = iface.map((d, i) => ({
    id: `if-${i + 1}`,
    signalName: d.name || '',
    bitWidth: d.width === 0 ? '未定义' : String(d.width ?? 1),
    direction: d.direction || 'input',
    cdc: d.cdc_flag ? (d.cdc_sync_mechanism || '跨时钟域') : '—',
    signed: d.signed === true ? true : (d.signed === false ? false : null),
  }));

  // ② 时序 FSM
  const fsmTransitions = tfsm.fsm_transitions || [];
  const timingFSM = fsmTransitions.length > 0
    ? fsmTransitions.map((t, i) => ({
      id: `fsm-${i + 1}`,
      pipelineStages: i === 0 ? String(tfsm.pipeline_stages ?? 0) : '—',
      stateTransition: `${t.from_state || ''} → ${t.to_state || ''}`,
      condition: t.condition || '',
    }))
    : (tfsm.fsm_states || []).map((s, i) => ({
      id: `fsm-${i + 1}`,
      pipelineStages: i === 0 ? String(tfsm.pipeline_stages ?? 0) : '—',
      stateTransition: s.name || '',
      condition: s.description || '',
    }));

  // ③ 控制与数据流 — 拆分为 triggerSources + dataPathLogic
  const triggerSources = (cdf.trigger_sources || []).map((ts, i) => ({
    id: `ts-${i + 1}`,
    signalName: ts.signal_name || '',
    logicExpr: ts.logic_description || '',
    triggerCondition: ts.trigger_condition || '',
  }));

  const dataPathLogic = (cdf.data_path_logic || []).map((dp, i) => ({
    id: `dp-${i + 1}`,
    name: dp.name || '',
    expression: dp.expression || '',
    description: dp.description || '',
  }));

  // ④ 约束
  const constraints = [{
    id: 'con-1',
    overflowHandling: con.overflow_handling === 'unspecified' ? '未指定' : (con.overflow_handling || 'wrap'),
    resetValue: con.reset_value || '未指定',
    edgeCase: (con.additional_constraints || []).join('; ') || con.edgeCase || '',
  }];

  return {
    backendIR: structuredClone(ir),
    moduleName: ir.module_name || 'unnamed_module',
    fsmDetails: structuredClone(tfsm),
    interfaceDefs,
    timingFSM,
    triggerSources,
    dataPathLogic,
    controlDataFlow: [...triggerSources, ...dataPathLogic],
    constraints,
    notes: ir.notes || '',
    exceptionLogic: ir.exception_logic || '',
  };
}


// ============================================================
// Defects 转换 (后端 → 前端)
// ============================================================

export function backendDefectsToFrontend(defects) {
  return (defects || []).map((d, i) => ({
    id: d.related_field ? `def-${d.related_field}-${i}` : `def-${i + 1}`,
    type: d.type,
    title: d.title,
    description: d.description,
    clarificationQuestion: d.clarification_needed || d.title,
    options: d.suggestions?.length ? d.suggestions : [],
    multiSelect: false,
    relatedField: d.related_field || null,
  }));
}

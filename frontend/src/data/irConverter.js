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
  const { interfaceDefs, timingFSM, controlDataFlow, constraints, notes, exceptionLogic } = state;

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
    module_name: (state.nlInput || 'extracted_module').slice(0, 40).replace(/\s+/g, '_'),
    interface_def: interfaceDefs.map(d => ({
      name: d.signalName,
      width: parseInt(d.bitWidth, 10) || 0,
      direction: d.direction || 'input',
      cdc_flag: !!(d.cdc && d.cdc !== '—' && d.cdc !== '同步域 A'),
      cdc_sync_mechanism: (d.cdc && d.cdc !== '—' && d.cdc !== '同步域 A') ? String(d.cdc) : null,
      description: '',
    })),
    timing_fsm: {
      clock_name: 'clk',
      reset_name: 'rst_n',
      pipeline_stages: pipelineStages,
      fsm_states: [...allStates].map(name => ({ name, description: '' })),
      fsm_transitions: transitions,
    },
    control_data_flow: {
      trigger_sources: controlDataFlow
        .filter(d => d.id && !d.id.startsWith('cdf-dp-'))
        .map((d, i) => ({
          signal_name: d.triggerSource || `signal_${i}`,
          trigger_condition: '',
          source_signals: d.logicExpr ? [d.logicExpr] : [],
          logic_description: d.dataPath || d.logicExpr || '',
        })),
      data_path_logic: controlDataFlow
        .filter(d => d.id && d.id.startsWith('cdf-dp-'))
        .map((d, i) => ({
          name: d.triggerSource || `logic_${i}`,
          expression: d.logicExpr || '',
          description: d.dataPath || '',
        })),
    },
    constraints: {
      reset_behavior: 'async_active_low',
      reset_value: constraints.length > 0 ? (constraints[0].resetValue || '0') : '0',
      overflow_handling: constraints.length > 0
        ? (constraints[0].overflowHandling?.includes('饱和') ? 'saturate' : 'wrap')
        : 'wrap',
      clock_frequency_mhz: 50.0,
      max_latency_cycles: null,
      additional_constraints: constraints.map(c => `${c.overflowHandling || ''}; ${c.resetValue || ''}; ${c.edgeCase || ''}`).filter(s => s.replace(/;\s*/g, '').trim()),
    },
    notes: notes || '',
    exception_logic: exceptionLogic || '',
  };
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

  // ③ 控制与数据流
  const triggerSources = cdf.trigger_sources || [];
  const dataPathLogic = cdf.data_path_logic || [];
  const controlDataFlow = [];

  triggerSources.forEach((ts, i) => {
    controlDataFlow.push({
      id: `cdf-${i + 1}`,
      triggerSource: ts.signal_name || '',
      logicExpr: ts.logic_description || ts.source_signals?.join(', ') || '',
      dataPath: ts.trigger_condition || '',
    });
  });
  dataPathLogic.forEach((dp, i) => {
    // 避免重复
    const dup = controlDataFlow.find(
      d => d.triggerSource === dp.name && d.logicExpr === dp.expression
    );
    if (!dup) {
      controlDataFlow.push({
        id: `cdf-dp-${i + 1}`,
        triggerSource: dp.name || '',
        logicExpr: dp.expression || '',
        dataPath: dp.description || '',
      });
    }
  });

  // ④ 约束
  const constraints = [{
    id: 'con-1',
    overflowHandling: con.overflow_handling || 'wrap',
    resetValue: con.reset_value || '0',
    edgeCase: (con.additional_constraints || []).join('; ') || `时钟 ${con.clock_frequency_mhz || 50}MHz`,
  }];

  return {
    interfaceDefs,
    timingFSM,
    controlDataFlow,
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
    id: d.related_field ? `def-${d.related_field}` : `def-${i + 1}`,
    type: d.type,
    title: d.title,
    description: d.description,
    clarificationQuestion: d.clarification_needed || d.title,
    options: d.suggestions?.length ? d.suggestions : [],
    multiSelect: false,
    relatedField: d.related_field || null,
  }));
}

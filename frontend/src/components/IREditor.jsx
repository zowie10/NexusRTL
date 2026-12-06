import FSMDetails, { ModuleNameEditor } from './FSMDetails';
import CopyButton from './CopyButton';
import { useNexus } from '../context/NexusContext';
import { frontendToBackendIR } from '../data/irConverter.js';
import { resolveIRTarget } from '../data/irNavigation.js';
import useIRNavigation from './useIRNavigation';
import {
  Cable, Clock, ArrowLeftRight, Shield, StickyNote, AlertCircle, Download,
} from 'lucide-react';
import { useEffect, useRef, useState, useCallback } from 'react';

export default function IREditor() {
  const { state, updateInterface, updateTimingFSM, updateControlData, updateConstraint, setNotes, setExceptionLogic } = useNexus();
  const containerRef = useRef(null);
  const navigateIR = useIRNavigation(containerRef);

  const { interfaceDefs, timingFSM, controlDataFlow, constraints, notes, exceptionLogic, focusDefectId, highlightedCells } = state;

  const irData = frontendToBackendIR(state);

  // 从 controlDataFlow 拆出触发器 + 数据通路两个视图
  const triggerSources = (controlDataFlow || []).filter(r => String(r.id || '').startsWith('ts-'));
  const dataPathLogic = (controlDataFlow || []).filter(r => String(r.id || '').startsWith('dp-'));

  const handleExportIR = useCallback(() => {
    const blob = new Blob([JSON.stringify(irData, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = 'nexus_ir.json'; a.click();
    URL.revokeObjectURL(url);
  }, [irData]);

  // 区块框高亮 4 秒渐隐，但字段文字橙色永久保留
  const [sectionFlash, setSectionFlash] = useState({});
  useEffect(() => {
    const cells = highlightedCells || {};
    if (Object.keys(cells).length > 0) {
      // 文字橙色由 highlightedCells 直接驱动（持久）
      // 区块框高亮只闪 4 秒
      setSectionFlash(cells);
      const t = setTimeout(() => setSectionFlash({}), 4000);
      return () => clearTimeout(t);
    }
  }, [highlightedCells]);

  useEffect(() => {
    if (!focusDefectId) return;
    const defect = state.defects?.find(d => focusDefectId === d.id || focusDefectId.startsWith(`${d.id}-`));
    navigateIR(resolveIRTarget(defect?.relatedField, state));
  }, [focusDefectId, state, navigateIR]);

  return (
    <div ref={containerRef} className="h-full overflow-y-auto p-5 space-y-6 transition-shadow duration-300 rounded-xl">
      <div className="flex items-center gap-3">
        <div className="w-8 h-8 rounded-lg bg-accent-purple/20 flex items-center justify-center">
          <ArrowLeftRight className="w-4 h-4 text-accent-purple" />
        </div>
        <div className="flex-1">
          <h2 className="text-base font-semibold text-nexus-200">结构化需求 IR 模型</h2>
          <p className="text-xs text-nexus-600">可编辑四维度硬件描述 — 点击单元格直接修改</p>
        </div>
        <div className="flex items-center gap-1">
          <CopyButton getText={() => JSON.stringify(irData, null, 2)}
            className="p-1.5 rounded-lg text-nexus-500 hover:text-accent-blue hover:bg-accent-blue/10 transition-all"
            iconClassName="w-4 h-4" title="复制 IR JSON" />
          <button onClick={handleExportIR}
            className="p-1.5 rounded-lg text-nexus-500 hover:text-accent-blue hover:bg-accent-blue/10 transition-all"
            title="导出 JSON 文件">
            <Download className="w-4 h-4" />
          </button>
        </div>
      </div>

      <ModuleNameEditor />
      <DimensionSection
        icon={<Cable className="w-4 h-4 text-accent-blue" />}
        title="① 接口定义 (Interface)"
        id="ir-section-interface"
        color="blue"
        tooltip="这个模块有哪些输入/输出信号、每个信号多少位、方向是什么"
        columns={['信号名', '位宽', '方向', 'CDC/跨时钟域']}
        data={interfaceDefs}
        onUpdate={updateInterface}
        getRowValues={(row) => [row.signalName, row.bitWidth, row.direction, row.cdc]}
        getEditableFields={(row) => ({ signalName: row.signalName, bitWidth: row.bitWidth, direction: row.direction, cdc: row.cdc })}
        emptyHint="暂无接口定义"
        highlightedCells={highlightedCells} flashCells={sectionFlash}
      />

      <FSMDetails />
      {!(state.fsmDetails?.fsm_states?.length || state.fsmDetails?.fsm_transitions?.length) && <DimensionSection
        icon={<Clock className="w-4 h-4 text-accent-green" />}
        title="② 时序与状态迁移 (Timing & FSM)"
        id="ir-section-fsm"
        color="green"
        tooltip="这个模块有没有状态？在不同状态之间怎么切换？没有的话就不用填"
        columns={['流水线级数', '状态转移', '转移条件']}
        data={timingFSM}
        onUpdate={updateTimingFSM}
        getRowValues={(row) => [row.pipelineStages, row.stateTransition, row.condition]}
        getEditableFields={(row) => ({ pipelineStages: row.pipelineStages, stateTransition: row.stateTransition, condition: row.condition })}
        emptyHint="无需状态机"
        highlightedCells={highlightedCells} flashCells={sectionFlash}
      />}

      <DimensionSection
        icon={<ArrowLeftRight className="w-4 h-4 text-accent-yellow" />}
        title="③ 触发源 (Trigger Sources)"
        id="ir-section-trigger"
        color="yellow"
        tooltip="每个输出信号由什么触发驱动？"
        columns={['输出信号', '逻辑表达式', '触发条件']}
        data={triggerSources}
        onUpdate={updateControlData}
        getRowValues={(row) => [row.signalName, row.logicExpr, row.triggerCondition]}
        getEditableFields={(row) => ({ signalName: row.signalName, logicExpr: row.logicExpr, triggerCondition: row.triggerCondition })}
        emptyHint="暂无触发源"
        highlightedCells={highlightedCells} flashCells={sectionFlash}
      />

      <DimensionSection
        icon={<ArrowLeftRight className="w-4 h-4 text-accent-green" />}
        title="④ 数据通路 (Data Path Logic)"
        id="ir-section-datapath"
        color="green"
        tooltip="内部寄存器/变量怎么更新？"
        columns={['变量名', '更新表达式 (RHS)', '描述']}
        data={dataPathLogic}
        onUpdate={updateControlData}
        getRowValues={(row) => [row.name, row.expression, row.description]}
        getEditableFields={(row) => ({ name: row.name, expression: row.expression, description: row.description })}
        emptyHint="暂无数据通路"
        highlightedCells={highlightedCells} flashCells={sectionFlash}
      />

      <DimensionSection
        icon={<Shield className="w-4 h-4 text-accent-red" />}
        title="⑤ 边界约束条件 (Constraints)"
        id="ir-section-constraints"
        color="red"
        tooltip="超出最大值怎么办？复位后初始值是什么？有没有极限情况？"
        columns={['溢出处理', '复位初值', '极限情况']}
        data={constraints}
        onUpdate={updateConstraint}
        getRowValues={(row) => [row.overflowHandling, row.resetValue, row.edgeCase]}
        getEditableFields={(row) => ({ overflowHandling: row.overflowHandling, resetValue: row.resetValue, edgeCase: row.edgeCase })}
        emptyHint="暂无约束"
        highlightedCells={highlightedCells} flashCells={sectionFlash}
      />

      <div data-ir-target="notes" id="ir-section-notes" className={`rounded-xl border overflow-hidden transition-all ${sectionFlash?.__notes__ ? 'border-amber-400/60 bg-amber-400/5 ring-1 ring-amber-400/40' : 'border-nexus-700/50 bg-nexus-900/30'}`}>
        <div className="flex items-center gap-2 px-4 py-2.5 border-b border-nexus-800 bg-nexus-900/50">
          <StickyNote className="w-4 h-4 text-accent-purple" />
          <span className="text-sm font-medium text-nexus-300">📝 通用注释 (Notes)</span>
          <span className="relative group">
            <span className="text-xs text-nexus-600 cursor-help border border-nexus-700 rounded-full w-4 h-4 inline-flex items-center justify-center">?</span>
            <span className="absolute left-0 top-full mt-1 w-56 px-3 py-2 rounded-lg text-xs bg-nexus-800 border border-nexus-700 text-nexus-400 shadow-xl opacity-0 group-hover:opacity-100 pointer-events-none transition-opacity z-30">AI 发现的问题或补充说明会写在这里，你也可以自己加注释</span>
          </span>
        </div>
        <div className="p-4">
          <textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            rows={3}
            className="w-full px-3 py-2.5 bg-nexus-900 border border-nexus-700 rounded-lg
                       text-nexus-200 placeholder-nexus-600 text-sm resize-none
                       focus:border-accent-blue focus:outline-none input-glow transition-all duration-200"
            placeholder="添加通用设计注释..."
          />
        </div>
      </div>

      <div data-ir-target="exception_logic" id="ir-section-exception" className={`rounded-xl border overflow-hidden transition-all ${sectionFlash?.__exception__ ? 'border-amber-400/60 bg-amber-400/5 ring-1 ring-amber-400/40' : 'border-nexus-700/50 bg-nexus-900/30'}`}>
        <div className="flex items-center gap-2 px-4 py-2.5 border-b border-nexus-800 bg-nexus-900/50">
          <AlertCircle className="w-4 h-4 text-accent-yellow" />
          <span className="text-sm font-medium text-nexus-300">⚠️ 异常备选逻辑 (Exception Logic)</span>
          <span className="relative group">
            <span className="text-xs text-nexus-600 cursor-help border border-nexus-700 rounded-full w-4 h-4 inline-flex items-center justify-center">?</span>
            <span className="absolute left-0 top-full mt-1 w-56 px-3 py-2 rounded-lg text-xs bg-nexus-800 border border-nexus-700 text-nexus-400 shadow-xl opacity-0 group-hover:opacity-100 pointer-events-none transition-opacity z-30">出现异常情况时如何处理？比如计数溢出、意外输入等</span>
          </span>
        </div>
        <div className="p-4">
          <textarea
            value={exceptionLogic}
            onChange={(e) => setExceptionLogic(e.target.value)}
            rows={3}
            className="w-full px-3 py-2.5 bg-nexus-900 border border-nexus-700 rounded-lg
                       text-nexus-200 placeholder-nexus-600 text-sm resize-none
                       focus:border-accent-blue focus:outline-none input-glow transition-all duration-200"
            placeholder="添加异常备选逻辑..."
          />
        </div>
      </div>

      <div className="h-4" />
    </div>
  );
}

// ============================================
// DimensionSection
// ============================================

const colorAccentMap = {
  blue: 'border-accent-blue/20 bg-accent-blue/5',
  green: 'border-accent-green/20 bg-accent-green/5',
  yellow: 'border-accent-yellow/20 bg-accent-yellow/5',
  red: 'border-accent-red/20 bg-accent-red/5',
};

function DimensionSection({ icon, title, color, columns, data, onUpdate, getRowValues, getEditableFields, emptyHint, id, highlightedCells, flashCells, tooltip }) {
  return (
    <div data-ir-target={({ "ir-section-interface": "interface_def", "ir-section-fsm": "timing_fsm_legacy", "ir-section-trigger": "trigger_sources", "ir-section-datapath": "data_path_logic", "ir-section-constraints": "constraints" })[id]} id={id} className={`card-glow rounded-xl border overflow-hidden transition-all ${flashCells && Object.keys(flashCells).length > 0 ? 'ring-2 ring-amber-400/40' : ''} ${colorAccentMap[color] || colorAccentMap.blue}`}>
      <div className="flex items-center gap-2 px-4 py-2.5 border-b border-nexus-800 bg-nexus-900/50">
        {icon}
        <span className="text-sm font-medium text-nexus-300">{title}</span>
        {tooltip && (
          <span className="relative group">
            <span className="text-xs text-nexus-600 cursor-help border border-nexus-700 rounded-full w-4 h-4 inline-flex items-center justify-center">?</span>
            <span className="absolute left-0 top-full mt-1 w-56 px-3 py-2 rounded-lg text-xs bg-nexus-800 border border-nexus-700 text-nexus-400 shadow-xl opacity-0 group-hover:opacity-100 pointer-events-none transition-opacity z-30">{tooltip}</span>
          </span>
        )}
        <span className="ml-auto text-xs text-nexus-600">{data.length} 条记录</span>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-nexus-800">
              {columns.map((col, idx) => (
                <th key={idx} className="px-4 py-2.5 text-left text-xs font-semibold text-nexus-500 uppercase tracking-wider">
                  {col}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data.map((row) => {
              const values = getRowValues(row);
              const fields = getEditableFields(row);
              const fieldKeys = Object.keys(fields);
              return (
                <tr data-ir-target={row.id} key={row.id} className={`border-b border-nexus-800/50 hover:bg-nexus-900/30 transition-all duration-300 group ${flashCells?.[row.id] ? '!bg-amber-500/25 ring-2 ring-amber-400/60 shadow-[0_0_12px_rgba(251,191,36,0.3)]' : ''}`}>
                  {fieldKeys.map((key, colIdx) => (
                    <td key={colIdx} className="px-4 py-2">
                      <input
                        type="text"
                        value={values[colIdx]}
                        onChange={(e) => onUpdate(row.id, { [key]: e.target.value })}
                        className={`w-full bg-transparent text-sm rounded px-1.5 py-1
                                   border border-transparent hover:border-nexus-700 focus:border-accent-blue
                                   focus:bg-nexus-900/50 focus:outline-none transition-all duration-150 editable-cell
                                   ${highlightedCells?.[row.id]?.[key] ? '!text-amber-400 font-semibold' : 'text-nexus-300'}`}
                      />
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {data.length === 0 && (
        <div className="px-4 py-8 text-center text-xs text-nexus-600">
          {emptyHint || '暂无数据'}
        </div>
      )}
    </div>
  );
}

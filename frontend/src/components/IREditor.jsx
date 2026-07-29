import { useNexus } from '../context/NexusContext';
import {
  Cable, Clock, ArrowLeftRight, Shield, StickyNote, AlertCircle,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

export default function IREditor() {
  const { state, updateInterface, updateTimingFSM, updateControlData, updateConstraint, setNotes, setExceptionLogic } = useNexus();
  const containerRef = useRef(null);
  const highlightTimer = useRef(null);
  const [fadingHighlights, setFadingHighlights] = useState({});

  const { interfaceDefs, timingFSM, controlDataFlow, constraints, notes, exceptionLogic, focusDefectId, highlightedCells } = state;

  // 高亮 4 秒后消退（保留 old→new 映射用于显示）
  useEffect(() => {
    const cells = highlightedCells || {};
    if (Object.keys(cells).length > 0) {
      setFadingHighlights(cells);
      const t = setTimeout(() => setFadingHighlights({}), 4000);
      return () => clearTimeout(t);
    }
  }, [highlightedCells]);

  // 缺陷卡片点跳转
  useEffect(() => {
    if (focusDefectId && containerRef.current) {
      // 尝试定位到具体维度 section
      const rawId = String(focusDefectId).split('-').slice(0, -1).join('-') || focusDefectId;
      let sectionEl = null;
      if (rawId.includes('interface') || rawId.includes('if-')) sectionEl = document.getElementById('ir-section-interface');
      else if (rawId.includes('fsm') || rawId.includes('timing')) sectionEl = document.getElementById('ir-section-fsm');
      else if (rawId.includes('control') || rawId.includes('trigger') || rawId.includes('cdf')) sectionEl = document.getElementById('ir-section-control');
      else if (rawId.includes('constraint') || rawId.includes('reset') || rawId.includes('con-')) sectionEl = document.getElementById('ir-section-constraints');
      else sectionEl = containerRef.current;  // fallback

      if (sectionEl) {
        sectionEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
        sectionEl.style.boxShadow = '0 0 0 2px #60a5fa';
        sectionEl.style.borderRadius = '12px';
        if (highlightTimer.current) clearTimeout(highlightTimer.current);
        highlightTimer.current = setTimeout(() => {
          sectionEl.style.boxShadow = '';
          sectionEl.style.borderRadius = '';
        }, 2000);
      }
    }
  }, [focusDefectId]);

  return (
    <div ref={containerRef} className="h-full overflow-y-auto p-5 space-y-6 transition-shadow duration-300 rounded-xl">
      <div className="flex items-center gap-3">
        <div className="w-8 h-8 rounded-lg bg-accent-purple/20 flex items-center justify-center">
          <ArrowLeftRight className="w-4 h-4 text-accent-purple" />
        </div>
        <div>
          <h2 className="text-base font-semibold text-nexus-200">结构化需求 IR 模型</h2>
          <p className="text-xs text-nexus-600">可编辑四维度硬件描述 — 点击单元格直接修改</p>
        </div>
      </div>

      <DimensionSection
        icon={<Cable className="w-4 h-4 text-accent-blue" />}
        title="① 接口定义 (Interface)"
        id="ir-section-interface"
        color="blue"
        columns={['信号名', '位宽', '方向', 'CDC/跨时钟域']}
        data={interfaceDefs}
        onUpdate={updateInterface}
        getRowValues={(row) => [row.signalName, row.bitWidth, row.direction, row.cdc]}
        getEditableFields={(row) => ({ signalName: row.signalName, bitWidth: row.bitWidth, direction: row.direction, cdc: row.cdc })}
        emptyHint="暂无接口定义"
        highlightedCells={fadingHighlights}
      />

      <DimensionSection
        icon={<Clock className="w-4 h-4 text-accent-green" />}
        title="② 时序与状态迁移 (Timing & FSM)"
        id="ir-section-fsm"
        color="green"
        columns={['流水线级数', '状态转移', '转移条件']}
        data={timingFSM}
        onUpdate={updateTimingFSM}
        getRowValues={(row) => [row.pipelineStages, row.stateTransition, row.condition]}
        getEditableFields={(row) => ({ pipelineStages: row.pipelineStages, stateTransition: row.stateTransition, condition: row.condition })}
        emptyHint="无需状态机"
        highlightedCells={fadingHighlights}
      />

      <DimensionSection
        icon={<ArrowLeftRight className="w-4 h-4 text-accent-yellow" />}
        title="③ 控制与数据流逻辑 (Control & Data Flow)"
        id="ir-section-control"
        color="yellow"
        columns={['触发源', '逻辑表达式', '数据通路']}
        data={controlDataFlow}
        onUpdate={updateControlData}
        getRowValues={(row) => [row.triggerSource, row.logicExpr, row.dataPath]}
        getEditableFields={(row) => ({ triggerSource: row.triggerSource, logicExpr: row.logicExpr, dataPath: row.dataPath })}
        emptyHint="暂无数据"
        highlightedCells={fadingHighlights}
      />

      <DimensionSection
        icon={<Shield className="w-4 h-4 text-accent-red" />}
        title="④ 边界约束条件 (Constraints)"
        id="ir-section-constraints"
        color="red"
        columns={['溢出处理', '复位初值', '极限情况']}
        data={constraints}
        onUpdate={updateConstraint}
        getRowValues={(row) => [row.overflowHandling, row.resetValue, row.edgeCase]}
        getEditableFields={(row) => ({ overflowHandling: row.overflowHandling, resetValue: row.resetValue, edgeCase: row.edgeCase })}
        emptyHint="暂无约束"
        highlightedCells={fadingHighlights}
      />

      <div className="rounded-xl border border-nexus-700/50 bg-nexus-900/30 overflow-hidden">
        <div className="flex items-center gap-2 px-4 py-2.5 border-b border-nexus-800 bg-nexus-900/50">
          <StickyNote className="w-4 h-4 text-accent-purple" />
          <span className="text-sm font-medium text-nexus-300">📝 通用注释 (Notes)</span>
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

      <div className="rounded-xl border border-nexus-700/50 bg-nexus-900/30 overflow-hidden">
        <div className="flex items-center gap-2 px-4 py-2.5 border-b border-nexus-800 bg-nexus-900/50">
          <AlertCircle className="w-4 h-4 text-accent-yellow" />
          <span className="text-sm font-medium text-nexus-300">⚠️ 异常备选逻辑 (Exception Logic)</span>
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

function DimensionSection({ icon, title, color, columns, data, onUpdate, getRowValues, getEditableFields, emptyHint, id, highlightedCells }) {
  return (
    <div id={id} className={`card-glow rounded-xl border overflow-hidden ${colorAccentMap[color] || colorAccentMap.blue}`}>
      <div className="flex items-center gap-2 px-4 py-2.5 border-b border-nexus-800 bg-nexus-900/50">
        {icon}
        <span className="text-sm font-medium text-nexus-300">{title}</span>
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
                <tr key={row.id} className={`border-b border-nexus-800/50 hover:bg-nexus-900/30 transition-all duration-300 group ${highlightedCells?.[row.id] ? '!bg-amber-500/25 ring-2 ring-amber-400/60 shadow-[0_0_12px_rgba(251,191,36,0.3)]' : ''}`}>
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

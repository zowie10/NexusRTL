import { X, SplitSquareHorizontal, RefreshCw, AlertTriangle, Check } from 'lucide-react';
import { useState } from 'react';
import { useNexus } from '../context/NexusContext';

/**
 * DegradeDialog — Phase 2 超时降级选择弹窗（项目内自定义，非浏览器原生）
 * 方式 A：拆分模式（继续用当前模型分步推导）
 * 方式 B：换更强模型（保留端口，打开设置）
 * 两步交互：先选择方式 → 出现确认区 → 确认后执行
 *
 * 颜色说明：全部使用 nexus 主题变量（白天浅色 / 夜间深色自动切换），
 * 遮罩用 dark: 变体区分。
 */
export default function DegradeDialog() {
  const { state, closeDegradeDialog, runSplitMode, chooseSwitchModel } = useNexus();
  const dialog = state.degradeDialog;
  const [confirmMode, setConfirmMode] = useState(null);  // 'A' | 'B' | null
  if (!dialog) return null;

  const ifaceCount = dialog.interfaceDefs?.length || 0;
  // flash 等轻量模型对复杂需求（握手/FSM/饱和）能力不足，拆分也可能超时
  const isWeakModel = /flash|mini|tiny|lite/i.test(state.llmModelName || '');

  const handleConfirm = () => {
    if (confirmMode === 'A') runSplitMode();
    else if (confirmMode === 'B') chooseSwitchModel();
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/30 dark:bg-black/60">
      {/* 毛玻璃卡片 — 实色不透明（与 AuthModal 一致，遮罩只作背景衬托） */}
      <div className="w-full max-w-md rounded-2xl border border-nexus-700 bg-nexus-800
                      shadow-2xl shadow-black/40 animate-in fade-in zoom-in duration-300 overflow-hidden">
        {/* 头部 */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-nexus-700">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-accent-yellow/20 flex items-center justify-center">
              <AlertTriangle className="w-4.5 h-4.5 text-accent-yellow" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-nexus-100">IR 提取超时</h3>
              <p className="text-[11px] text-nexus-400">时序/数据流推导未能完成</p>
            </div>
          </div>
          <button onClick={closeDegradeDialog}
            className="p-1.5 rounded-lg text-nexus-400 hover:text-nexus-100 hover:bg-nexus-700 transition-all">
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* 内容 */}
        <div className="px-5 py-4 space-y-3">
          <p className="text-xs text-nexus-300 leading-relaxed">
            已成功提取 <span className="text-accent-blue font-semibold">{ifaceCount}</span> 个接口信号，
            但当前模型在推导状态机/数据流时超时。请选择降级方式继续：
          </p>

          {/* flash 模型能力不足警告 */}
          {isWeakModel && (
            <div className="rounded-xl border border-accent-red/40 bg-accent-red/10 p-3">
              <p className="text-xs font-semibold text-accent-red">⚠️ 当前模型（{state.llmModelName}）对复杂需求能力不足</p>
              <p className="text-[11px] text-nexus-300 mt-1 leading-relaxed">
                该需求包含握手/状态机/饱和运算等复杂逻辑，当前轻量模型推导会反复超时，
                拆分模式（方式 A）也可能失败。<span className="font-semibold text-accent-red">强烈建议直接选择方式 B 切换更强模型</span>（如 deepseek-v4-pro / deepseek-chat）。
              </p>
            </div>
          )}

          {/* 方式 A */}
          <button onClick={() => setConfirmMode('A')}
            className={`w-full text-left rounded-xl border p-4 transition-all group
              ${confirmMode === 'A'
                ? 'border-accent-blue bg-accent-blue/15 ring-2 ring-accent-blue/40'
                : 'border-nexus-600 bg-nexus-900 hover:border-accent-blue/60 hover:bg-accent-blue/10'}`}>
            <div className="flex items-center gap-2.5">
              <SplitSquareHorizontal className="w-4.5 h-4.5 text-accent-blue" />
              <span className="text-sm font-semibold text-nexus-100">方式 A · 拆分模式</span>
              {confirmMode === 'A' && (
                <span className="ml-auto text-[11px] font-bold text-accent-blue bg-accent-blue/20 px-2 py-0.5 rounded-full">已选择</span>
              )}
            </div>
            <p className="mt-1.5 text-xs text-nexus-300 leading-relaxed">
              继续用当前模型分步推导：先单独生成状态机（FSM），再逐个生成每个输出信号的数据流。
              {isWeakModel ? '当前轻量模型分步也可能超时，仅作为备选。' : '更慢，但无需换模型。'}
            </p>
            <p className="mt-1.5 text-[11px] text-accent-yellow leading-relaxed">
              ⚠️ 注意：拆分模式会拆成多次调用（FSM 一次 + 每个输出信号一次），
              <span className="text-accent-yellow font-semibold">消耗更多 Token、总耗时更长</span>；且分步结果仍需人工确认完整性。
            </p>
          </button>

          {/* 方式 B */}
          <button onClick={() => setConfirmMode('B')}
            className={`w-full text-left rounded-xl border p-4 transition-all group
              ${confirmMode === 'B'
                ? 'border-accent-purple bg-accent-purple/15 ring-2 ring-accent-purple/40'
                : 'border-nexus-600 bg-nexus-900 hover:border-accent-purple/60 hover:bg-accent-purple/10'}`}>
            <div className="flex items-center gap-2.5">
              <RefreshCw className="w-4.5 h-4.5 text-accent-purple" />
              <span className="text-sm font-semibold text-nexus-100">方式 B · 切换更强模型</span>
              {confirmMode === 'B' && (
                <span className="ml-auto text-[11px] font-bold text-accent-purple bg-accent-purple/20 px-2 py-0.5 rounded-full">已选择</span>
              )}
            </div>
            <p className="mt-1.5 text-xs text-nexus-300 leading-relaxed">
              保留已提取的 {ifaceCount} 个接口信号，打开设置切换更强模型
              （如 deepseek-flash / deepseek-v4-pro）后重新生成。
            </p>
            <p className="mt-1.5 text-[11px] text-accent-yellow leading-relaxed">
              ⚠️ 注意：需要手动操作一次（切换模型 + 重新输入需求）；
              <span className="text-accent-yellow font-semibold">强模型通常按更高单价计费</span>，但一次成功率高、总成本往往更低。
            </p>
          </button>

          {/* 确认区（选择后出现） */}
          {confirmMode && (
            <div className="rounded-xl border border-nexus-700 bg-nexus-950 p-3 animate-in fade-in slide-in-from-bottom-2 duration-200">
              <p className="text-xs text-nexus-300 mb-2.5">
                确认选择 <span className="font-bold text-accent-blue">方式 {confirmMode}</span>（
                {confirmMode === 'A' ? '拆分模式，分步推导' : '切换更强模型'}）？
              </p>
              <div className="flex gap-2">
                <button onClick={handleConfirm}
                  className="flex-1 px-3 py-2 rounded-lg text-sm font-semibold
                             bg-accent-blue/20 text-accent-blue border border-accent-blue/40
                             hover:bg-accent-blue/30 transition-all">
                  <Check className="w-3.5 h-3.5 inline mr-1" />确认执行
                </button>
                <button onClick={() => setConfirmMode(null)}
                  className="flex-1 px-3 py-2 rounded-lg text-sm font-medium
                             border border-nexus-600 text-nexus-300
                             hover:border-nexus-500 hover:text-nexus-100 transition-all">
                  重新选择
                </button>
              </div>
            </div>
          )}
        </div>

        {/* 底部提示 */}
        <div className="px-5 py-3 border-t border-nexus-700 bg-nexus-950/60">
          <p className="text-[11px] text-nexus-400">提示：复杂需求（握手机制 / 状态机 / 饱和运算）建议直接用更强模型，一次到位。</p>
        </div>
      </div>
    </div>
  );
}

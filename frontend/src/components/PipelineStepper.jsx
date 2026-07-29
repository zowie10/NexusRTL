import { useNexus } from '../context/NexusContext';
import { MessageSquare, Layers, ShieldCheck, Code2, ChevronRight } from 'lucide-react';

/** 阶段图标映射 */
const stageIcons = {
  MessageSquare: MessageSquare,
  Layers: Layers,
  ShieldCheck: ShieldCheck,
  Code2: Code2,
};

/**
 * PipelineStepper — 顶部流水线阶段指示器
 * 直观展示当前处于哪一个生成阶段。
 */
export default function PipelineStepper() {
  const { state, pipelineStages } = useNexus();
  const { currentStage } = state;

  return (
    <header className="h-14 bg-nexus-900 border-b border-nexus-800 flex items-center px-6 shrink-0 select-none">
      {/* Logo */}
      <div className="flex items-center gap-2.5 mr-8">
        <img src="/logo.png" alt="NexusRTL" className="w-7 h-7 rounded object-contain" />
        <span className="text-nexus-200 font-semibold text-sm tracking-wide">NexusRTL</span>
      </div>

      {/* 阶段步骤 */}
      <div className="flex items-center gap-0">
        {pipelineStages.map((stage, idx) => {
          const Icon = stageIcons[stage.icon];
          const isActive = currentStage === stage.step;
          const isCompleted = currentStage > stage.step;
          const isPending = currentStage < stage.step;

          return (
            <div key={stage.step} className="flex items-center">
              {/* 步骤节点 */}
              <button
                onClick={() => {
                  // 允许点击已完成的阶段回看，但不能跳过未完成
                  if (isCompleted || isActive) {
                    // noop for now — could trigger navigation
                  }
                }}
                className={`
                  flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium
                  transition-all duration-300 cursor-default
                  ${isActive
                    ? 'bg-accent-blue/10 border border-accent-blue/30 text-accent-blue shadow-glow-blue'
                    : isCompleted
                      ? 'text-nexus-400 hover:text-nexus-300'
                      : 'text-nexus-600'
                  }
                `}
              >
                <Icon
                  className={`w-3.5 h-3.5 ${
                    isActive
                      ? 'text-accent-blue'
                      : isCompleted
                        ? 'text-accent-green'
                        : 'text-nexus-600'
                  }`}
                />
                <span>{stage.label}</span>
              </button>

              {/* 连接线 */}
              {idx < pipelineStages.length - 1 && (
                <div className="flex items-center mx-1">
                  <div
                    className={`w-4 h-px ${
                      isCompleted ? 'bg-accent-green/50' : 'bg-nexus-800'
                    }`}
                  />
                  <ChevronRight
                    className={`w-3 h-3 ${
                      isCompleted ? 'text-accent-green/50' : 'text-nexus-700'
                    }`}
                  />
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* 右侧状态信息 */}
      <div className="ml-auto flex items-center gap-3">
        <div className="flex items-center gap-2 text-xs text-nexus-500">
          <div
            className={`w-2 h-2 rounded-full ${
              currentStage === 4
                ? 'bg-accent-green shadow-[0_0_6px_rgba(74,222,128,0.5)]'
                : currentStage === 3
                  ? 'bg-accent-yellow shadow-[0_0_6px_rgba(250,204,21,0.5)]'
                  : 'bg-accent-blue shadow-[0_0_6px_rgba(56,189,248,0.5)]'
            }`}
          />
          <span>阶段 {currentStage}/4</span>
        </div>
      </div>
    </header>
  );
}

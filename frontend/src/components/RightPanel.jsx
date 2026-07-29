import { useNexus } from '../context/NexusContext';
import IREditor from './IREditor';
import CodePreview from './CodePreview';
import { FileCode, Code2 } from 'lucide-react';

/** Tab 配置 */
const tabs = [
  { id: 'ir', label: '结构化需求 IR', icon: FileCode },
  { id: 'rtl', label: 'RTL 代码预览', icon: Code2 },
];

/**
 * RightPanel — 右侧工作区 (60%)
 * 包含两个 Tab：IR 编辑器 和 RTL 代码预览。
 */
export default function RightPanel() {
  const { state, activeTab, setActiveTab } = useNexus();
  const { hasGeneratedRTL } = state;

  return (
    <main className="flex flex-col h-full bg-nexus-950/70 backdrop-blur-sm">
      {/* Tab 导航 */}
      <div className="flex border-b border-nexus-800 shrink-0">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;

          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`
                flex items-center gap-2 px-5 py-3 text-sm font-medium
                transition-all duration-200 relative
                ${isActive
                  ? 'text-nexus-200'
                  : 'text-nexus-500 hover:text-nexus-400 hover:bg-nexus-900/30'
                }
              `}
            >
              <Icon className={`w-4 h-4 ${isActive ? 'text-accent-blue' : ''}`} />
              {tab.label}

              {/* RTL 已生成标记 */}
              {tab.id === 'rtl' && hasGeneratedRTL && (
                <span className="w-1.5 h-1.5 rounded-full bg-accent-green shadow-[0_0_6px_rgba(74,222,128,0.6)]" />
              )}

              {/* 活跃指示器 */}
              {isActive && (
                <div className="absolute bottom-0 left-4 right-4 h-0.5 bg-gradient-to-r from-accent-blue to-accent-cyan rounded-full" />
              )}
            </button>
          );
        })}
      </div>

      {/* Tab 内容 */}
      <div className="flex-1 overflow-hidden">
        {activeTab === 'ir' && <IREditor />}
        {activeTab === 'rtl' && <CodePreview />}
      </div>
    </main>
  );
}

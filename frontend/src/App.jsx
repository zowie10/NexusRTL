import { NexusProvider, useNexus } from './context/NexusContext';
import AuthModal from './components/AuthModal';
import PipelineStepper from './components/PipelineStepper';
import LeftPanel from './components/LeftPanel';
import RightPanel from './components/RightPanel';
import DemoBanner from './components/DemoBanner';
import ThemeToggle from './components/ThemeToggle';
import SplashScreen from './components/SplashScreen';
import ResizeHandle from './components/ResizeHandle';
import AIChatPanel from './components/AIChatPanel';
import { Settings, Play, Sparkles } from 'lucide-react';
import { useState } from 'react';

export default function App() {
  return (
    <NexusProvider>
      <AppContent />
    </NexusProvider>
  );
}

function AppContent() {
  const { state, openSettings, closeSettings, startDemo } = useNexus();
  const [isBooting, setIsBooting] = useState(true);
  const [chatOpen, setChatOpen] = useState(false);
  const [leftWidth, setLeftWidth] = useState(40); // 左侧百分比

  if (isBooting) {
    return <SplashScreen onDone={() => setIsBooting(false)} />;
  }

  // 设置弹窗（初始配置 或 手动打开）
  const showModal = !state.isAuthenticated || state.showSettings;

  if (showModal) {
    return (
      <div className="h-screen w-screen bg-nexus-950 flex flex-col items-center justify-center gap-6">
        <AuthModal />
        {!state.isAuthenticated && !state.isDemoMode && (
          <button onClick={startDemo}
            className="flex items-center gap-2 px-6 py-3 rounded-xl text-sm font-medium
                       bg-gradient-to-r from-accent-purple/20 to-accent-blue/20 border border-accent-purple/30
                       text-accent-blue hover:brightness-125 transition-all">
            <Play className="w-4 h-4" /> 观看演示（无需 API Key）
          </button>
        )}
        {state.showSettings && (
          <button onClick={closeSettings}
            className="text-xs text-nexus-600 hover:text-nexus-400 transition-colors">
            返回主界面
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="h-screen w-screen flex flex-col overflow-hidden bg-nexus-950">
      {/* 动态极光背景 */}
      <div className="fixed inset-0 pointer-events-none z-0 overflow-hidden">
        <div className="absolute w-[900px] h-[900px] rounded-full bg-blue-500/25 blur-[100px]"
          style={{top:'-25%',left:'-15%',animation:'drift 10s ease-in-out infinite'}} />
        <div className="absolute w-[800px] h-[800px] rounded-full bg-purple-500/25 blur-[100px]"
          style={{bottom:'-20%',right:'-15%',animation:'drift 12s ease-in-out 2s infinite reverse'}} />
        <div className="absolute w-[700px] h-[700px] rounded-full bg-cyan-400/20 blur-[90px]"
          style={{top:'30%',left:'55%',animation:'drift 11s ease-in-out 5s infinite'}} />
        <div className="absolute w-[600px] h-[600px] rounded-full bg-amber-400/20 blur-[90px]"
          style={{top:'55%',left:'5%',animation:'drift 14s ease-in-out 3s infinite reverse'}} />
        {/* 中小光球 */}
        <div className="absolute w-[350px] h-[350px] rounded-full bg-indigo-400/15 blur-[60px]"
          style={{top:'10%',left:'40%',animation:'drift 8s ease-in-out 1s infinite'}} />
        <div className="absolute w-[300px] h-[300px] rounded-full bg-rose-400/15 blur-[55px]"
          style={{bottom:'8%',left:'25%',animation:'drift 9s ease-in-out 4s infinite reverse'}} />
        <div className="absolute w-[250px] h-[250px] rounded-full bg-emerald-400/12 blur-[50px]"
          style={{top:'45%',right:'8%',animation:'drift 7s ease-in-out 6s infinite'}} />
        {/* 光点粒子 */}
        <div className="absolute w-[6px] h-[6px] rounded-full bg-blue-300/60" style={{top:'15%',left:'70%',animation:'float 5s ease-in-out infinite'}} />
        <div className="absolute w-[4px] h-[4px] rounded-full bg-purple-300/60" style={{top:'75%',left:'18%',animation:'float 6s ease-in-out 2s infinite'}} />
        <div className="absolute w-[4px] h-[4px] rounded-full bg-cyan-300/50" style={{top:'35%',left:'82%',animation:'float 4s ease-in-out 3s infinite'}} />
        <div className="absolute w-[5px] h-[5px] rounded-full bg-amber-300/50" style={{top:'65%',left:'72%',animation:'float 7s ease-in-out 1s infinite'}} />
        <div className="absolute w-[3px] h-[3px] rounded-full bg-rose-300/45" style={{top:'48%',left:'8%',animation:'float 5.5s ease-in-out 4s infinite'}} />
        <div className="absolute w-[3px] h-[3px] rounded-full bg-indigo-300/50" style={{top:'80%',left:'55%',animation:'float 6.5s ease-in-out 2.5s infinite'}} />
        <div className="absolute w-[2px] h-[2px] rounded-full bg-white/40" style={{top:'22%',left:'42%',animation:'float 4.5s ease-in-out 5s infinite'}} />
        <div className="absolute w-[2px] h-[2px] rounded-full bg-white/35" style={{top:'58%',left:'35%',animation:'float 5.8s ease-in-out 3.5s infinite'}} />
      </div>
      {/* 演示模式进度条 */}
      <DemoBanner />

      {/* 顶部状态条 */}
      <div className="flex items-center border-b border-nexus-800">
        <div className="flex-1">
          <PipelineStepper />
        </div>
        <ThemeToggle />
        <button onClick={() => setChatOpen(!chatOpen)}
          className={`px-3 py-2 transition-colors ${chatOpen ? 'text-accent-blue' : 'text-nexus-600 hover:text-nexus-400'}`}
          title="AI 助手">
          <Sparkles className="w-4 h-4" />
        </button>
        <button onClick={openSettings}
          className="px-3 py-2 text-nexus-600 hover:text-nexus-400 transition-colors"
          title="修改 API 配置">
          <Settings className="w-4 h-4" />
        </button>
      </div>

      {/* 主内容区 */}
      <div className="flex-1 flex overflow-hidden">
        <div style={{ width: `${leftWidth}%`, minWidth: 300, maxWidth: 600 }} className="h-full">
          <LeftPanel />
        </div>
        <ResizeHandle direction="horizontal" onResize={(dx) => {
          setLeftWidth(prev => {
            const containerWidth = window.innerWidth;
            const newPercent = prev + (dx / containerWidth) * 100;
            return Math.max(25, Math.min(55, newPercent));
          });
        }} />
        <div className="flex-1 h-full">
          <RightPanel />
        </div>
      </div>
      {/* AI Chat 面板 */}
      <AIChatPanel open={chatOpen} onClose={() => setChatOpen(false)} />
    </div>
  );
}

import { ArrowLeft } from 'lucide-react';

export default function DocsPage({ onBack }) {
  return (
    <div className="h-screen w-screen bg-white overflow-hidden relative">
      <button onClick={onBack}
        className="fixed top-5 left-6 z-[100] flex items-center gap-2 text-sm text-[#666666] hover:text-[#1A1A1A] transition-colors">
        <ArrowLeft className="w-4 h-4" />
        <span>返回首页</span>
      </button>
      <iframe src="/guide.html" className="w-full h-full border-0" title="使用文档" />
    </div>
  );
}

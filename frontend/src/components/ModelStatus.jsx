import { useState } from 'react';

export default function ModelStatus({ isAuthenticated, modelName }) {
  const [expanded, setExpanded] = useState(false);

  return (
    <div
      onClick={() => setExpanded(!expanded)}
      className={`fixed bottom-3 left-3 z-50 flex items-center gap-1.5 cursor-pointer
                  bg-white/65 backdrop-blur-sm border border-white/50 rounded-full shadow-sm
                  transition-all duration-300 ease-in-out overflow-hidden
                  ${expanded ? 'px-3 py-1.5' : 'px-2 py-1.5'}`}
    >
      <span className={`w-1.5 h-1.5 rounded-full shrink-0 transition-colors duration-300
                        ${isAuthenticated ? 'bg-[#16a34a]' : 'bg-[#94a3b8]'}`} />
      <span className={`text-[10px] text-[#666666] whitespace-nowrap transition-all duration-300 ease-in-out
                        ${expanded ? 'opacity-100 max-w-[180px]' : 'opacity-0 max-w-0'}`}>
        {isAuthenticated ? modelName : '未连接'}
      </span>
    </div>
  );
}
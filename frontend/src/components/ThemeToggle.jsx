import { useEffect, useState } from 'react';
import { Sun, Moon } from 'lucide-react';

/**
 * ThemeToggle — 工业级 Sun/Moon 双模切换按钮
 */
export default function ThemeToggle() {
  const [dark, setDark] = useState(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('theme') === 'dark' ||
        (!localStorage.getItem('theme') && window.matchMedia('(prefers-color-scheme: dark)').matches);
    }
    return true;
  });

  useEffect(() => {
    const root = document.documentElement;
    if (dark) {
      root.classList.add('dark');
      localStorage.setItem('theme', 'dark');
    } else {
      root.classList.remove('dark');
      localStorage.setItem('theme', 'light');
    }
  }, [dark]);

  return (
    <button
      onClick={() => setDark(!dark)}
      className="relative w-10 h-10 rounded-xl flex items-center justify-center
                 bg-nexus-800 border border-nexus-700 hover:border-nexus-600
                 text-nexus-400 hover:text-nexus-200
                 transition-all duration-300 group"
      title={dark ? '切换到白天模式' : '切换到夜间模式'}
    >
      <div className="absolute inset-0 rounded-xl bg-gradient-to-br opacity-0 group-hover:opacity-100 transition-opacity duration-300
                      ${dark ? 'from-blue-500/10 to-cyan-500/10' : 'from-amber-500/10 to-orange-500/10'}" />
      {dark ? (
        <Moon className="w-5 h-5 text-accent-blue relative z-10" />
      ) : (
        <Sun className="w-5 h-5 text-amber-500 relative z-10" />
      )}
    </button>
  );
}

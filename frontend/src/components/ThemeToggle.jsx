import { useEffect, useState } from 'react';
import { Sun, Moon } from 'lucide-react';

/**
 * ThemeToggle — 工业级 Sun/Moon 双模切换按钮
 */
export default function ThemeToggle() {
  const [dark, setDark] = useState(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('theme') === 'dark';
    }
    return false;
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
                 transition-all duration-300"
      title={dark ? '切换到白天模式' : '切换到夜间模式'}
    >
      {dark ? (
        <Moon className="w-5 h-5 text-accent-blue" />
      ) : (
        <Sun className="w-5 h-5 text-amber-500" />
      )}
    </button>
  );
}

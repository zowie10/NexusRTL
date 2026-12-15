import { useEffect, useState } from 'react';
import { GlassThemeToggle } from './liquid-glass/glass-theme-toggle';

/**
 * ThemeToggle — LeiBox 昼夜光带切换动画（WebGL 液态玻璃波纹扫屏）
 */
export default function ThemeToggle({ theme: controlledTheme, onThemeChange, className = '' }) {
  const [internalTheme, setInternalTheme] = useState(() => {
    if (typeof window !== 'undefined') {
      return document.documentElement.classList.contains('dark') || localStorage.getItem('theme') === 'dark'
        ? 'dark'
        : 'light';
    }
    return 'light';
  });

  const activeTheme = controlledTheme === 'dark' || controlledTheme === 'light'
    ? controlledTheme
    : internalTheme;

  useEffect(() => {
    if (controlledTheme !== undefined) return;
    const root = document.documentElement;
    if (internalTheme === 'dark') {
      root.classList.add('dark');
      localStorage.setItem('theme', 'dark');
    } else {
      root.classList.remove('dark');
      localStorage.setItem('theme', 'light');
    }
  }, [controlledTheme, internalTheme]);

  return (
    <GlassThemeToggle
      theme={activeTheme}
      className={className}
      onThemeChange={next => {
        if (onThemeChange) {
          onThemeChange(next);
        } else {
          setInternalTheme(next);
        }
      }}
    />
  );
}

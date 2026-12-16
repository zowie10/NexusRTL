"use client";

import type { ButtonHTMLAttributes } from "react";
import { Moon, Sun } from "lucide-react";
import { GlassLayer } from "./glass-layer";
import { turnGlassTheme, warmThemeSweep, type GlassTheme } from "../../lib/liquid-glass/theme-turn";

export type GlassThemeToggleProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, "onChange" | "onClick"> & {
  theme: GlassTheme;
  onThemeChange: (theme: GlassTheme) => void;
};

/** Liquid Glass theme button with prismatic day/night wave sweep transition. */
export function GlassThemeToggle({
  theme,
  onThemeChange,
  className = "",
  onPointerEnter,
  onFocus,
  ...props
}: GlassThemeToggleProps) {
  const dark = theme === "dark";
  return (
    <button
      type="button"
      data-glass-host=""
      data-theme-toggle=""
      aria-pressed={dark}
      aria-label={dark ? "切换到浅色模式" : "切换到深色模式"}
      title={dark ? "切换到白天模式" : "切换到夜间模式"}
      onPointerEnter={(event) => {
        warmThemeSweep();
        onPointerEnter?.(event);
      }}
      onFocus={(event) => {
        warmThemeSweep();
        onFocus?.(event);
      }}
      onClick={(event) => {
        const next: GlassTheme = dark ? "light" : "dark";
        turnGlassTheme(next, event.currentTarget, () => onThemeChange(next));
      }}
      className={`inline-grid size-8 shrink-0 cursor-pointer place-items-center rounded-full border border-black/10 bg-white/75 text-slate-700 shadow-sm backdrop-blur-md transition-[color,background-color,transform,border-color] duration-150 ease-out hover:bg-white hover:text-slate-950 active:scale-[0.94] dark:border-white/20 dark:bg-zinc-900/75 dark:text-sky-300 dark:hover:bg-zinc-800/90 dark:hover:text-sky-200 motion-reduce:transition-none ${className}`}
      {...props}
    >
      <GlassLayer material="clear" pull={false} />
      {dark ? <Moon className="size-4 text-sky-300" aria-hidden="true" /> : <Sun className="size-4 text-amber-500" aria-hidden="true" />}
    </button>
  );
}

export default GlassThemeToggle;

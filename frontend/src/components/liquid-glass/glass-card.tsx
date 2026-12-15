'use client'

// GlassCard — a card made of liquid glass (adapted for Tailwind v3 from bilalgursen/liquid-glass, MIT).
import { useMemo, type CSSProperties, type HTMLAttributes, type ReactNode } from 'react'

import { GlassLayer, type GlassMaterial, type GlassOptics } from './glass-layer'

export type GlassCardProps = {
  children?: ReactNode
  material?: GlassMaterial
  tint?: number
  blur?: number
  live?: boolean
  restHeight?: number
  optics?: GlassOptics
  className?: string
} & Omit<HTMLAttributes<HTMLDivElement>, 'children' | 'className'>

const CARD_OPTICS: GlassOptics = {
  bendMode: 'radial',
  borderColor: '#000000',
  borderAlpha: 0,
  borderWidth: 0.95,
  outlineColor: '#000000',
  outlineAlpha: 0,
  outlineWidth: 0.1,
  frostMix: 1,
  frostEdge: 1,
  saturation: 1.5,
  refraction: 1,
  bendDepth: 0.7,
  bendCurve: 12,
  dispersion: 0,
  magnify: 0,
  light: 0,
  cursorLight: false,
  shadow: 0,
}

const SHADOW = '0 20px 52px rgba(0, 0, 0, 0.14), 0 6px 20px rgba(0, 0, 0, 0.08)'
const TINT = 0.85
const DARK = {
  tintColor: '#282828',
  tint: 0.62,
  borderColor: '#ffffff',
  borderAlpha: 0.45,
  outlineColor: '#000000',
  outlineAlpha: 0.17,
}
const BLUR = 3

const fallback: Record<GlassMaterial, string> = {
  clear:
    'border border-black/[0.08] bg-white/80 text-neutral-900 backdrop-blur-xl backdrop-saturate-150 dark:border-white/25 dark:bg-neutral-900/75 dark:text-white data-[glass-tone=dark]:text-white data-[glass-tone=light]:text-neutral-900',
  tinted: '',
}

export function GlassCard({
  children,
  material = 'clear',
  tint,
  blur = BLUR,
  live = false,
  restHeight,
  optics,
  className = '',
  style,
  ...rest
}: GlassCardProps) {
  const corners = /(^|\s)!?rounded-/.test(className) ? '' : 'rounded-[28px]'
  const look = {
    '--glass-card-tint': `${Math.min(1, Math.max(0, tint ?? TINT)) * 100}%`,
    '--glass-card-tint-dark': `${Math.min(1, Math.max(0, tint ?? DARK.tint)) * 100}%`,
    '--glass-card-blur': `${Math.max(0, blur)}px`,
  } as CSSProperties

  const glass = useMemo<GlassOptics>(
    () => ({
      ...CARD_OPTICS,
      ...optics,
      dark: {
        tintColor: DARK.tintColor,
        tint: tint ?? DARK.tint,
        borderColor: optics?.borderColor ?? DARK.borderColor,
        borderAlpha: optics?.borderAlpha ?? DARK.borderAlpha,
        outlineColor: optics?.outlineColor ?? DARK.outlineColor,
        outlineAlpha: optics?.outlineAlpha ?? DARK.outlineAlpha,
        ...optics?.dark,
      },
    }),
    [optics, tint],
  )

  return (
    <div
      data-glass-host=""
      className={`relative ${corners} ${fallback[material]} ${className}`}
      style={{ ...look, ...style }}
      {...rest}
    >
      <GlassLayer material={material} tint={tint ?? TINT} blur={blur} live={live} restHeight={restHeight} swell={false} optics={glass} />
      <span
        aria-hidden
        className="pointer-events-none absolute inset-0 rounded-[inherit]"
        style={{ zIndex: -2, boxShadow: SHADOW }}
      />
      {children}
    </div>
  )
}

export default GlassCard

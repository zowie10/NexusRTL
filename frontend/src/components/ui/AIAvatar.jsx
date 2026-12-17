import { useId } from 'react';
import './AIAvatar.css';

const PRESETS = {
  blue: {
    gradient: 'radial-gradient(circle at 50% 45%, #0d4d9a 0%, #3d7dd8 40%, #6fb3ff 68%, #e0eeff 100%)',
    boxShadow: '0 0 4px 0px rgba(20,102,216,.35), 0 0 16px 6px rgba(20,102,216,.18), inset 0 0 0 1px rgba(255,255,255,.12)',
    iris: 'linear-gradient(135deg, #ffffff 0%, #d4ecff 100%)',
    shine: 'radial-gradient(ellipse at 30% 24%, rgba(255,255,255,.78) 0%, rgba(255,255,255,.12) 50%, transparent 70%)',
  },
  turquoise: {
    gradient: 'radial-gradient(circle at 50% 45%, #1a5555 0%, #0d9488 40%, #2dd4bf 68%, #ccfbf1 100%)',
    boxShadow: '0 0 4px 0px rgba(13,148,136,.35), 0 0 16px 6px rgba(13,148,136,.18), inset 0 0 0 1px rgba(255,255,255,.12)',
    iris: 'linear-gradient(135deg, #ffffff 0%, #c0fdf5 100%)',
    shine: 'radial-gradient(ellipse at 30% 24%, rgba(255,255,255,.78) 0%, rgba(255,255,255,.12) 50%, transparent 70%)',
  },
  cyan: {
    gradient: 'radial-gradient(circle at 50% 45%, #003d66 0%, #0a8fb5 40%, #5dd4ff 68%, #cdf5ff 100%)',
    boxShadow: '0 0 4px 0px rgba(10,143,181,.35), 0 0 16px 6px rgba(10,143,181,.18), inset 0 0 0 1px rgba(255,255,255,.12)',
    iris: 'linear-gradient(135deg, #ffffff 0%, #d0f0ff 100%)',
    shine: 'radial-gradient(ellipse at 30% 24%, rgba(255,255,255,.78) 0%, rgba(255,255,255,.12) 50%, transparent 70%)',
  },
  indigo: {
    gradient: 'radial-gradient(circle at 50% 45%, #2d157a 0%, #4f46e5 40%, #8b7eff 68%, #ddd6ff 100%)',
    boxShadow: '0 0 4px 0px rgba(79,70,229,.35), 0 0 16px 6px rgba(79,70,229,.18), inset 0 0 0 1px rgba(255,255,255,.12)',
    iris: 'linear-gradient(135deg, #ffffff 0%, #e0d9ff 100%)',
    shine: 'radial-gradient(ellipse at 30% 24%, rgba(255,255,255,.78) 0%, rgba(255,255,255,.12) 50%, transparent 70%)',
  },
  violet: {
    gradient: 'radial-gradient(circle at 50% 45%, #4a2a7a 0%, #a855f7 40%, #d8b4fe 68%, #f3e8ff 100%)',
    boxShadow: '0 0 4px 0px rgba(168,85,247,.35), 0 0 16px 6px rgba(168,85,247,.18), inset 0 0 0 1px rgba(255,255,255,.12)',
    iris: 'linear-gradient(135deg, #ffffff 0%, #ede9fe 100%)',
    shine: 'radial-gradient(ellipse at 30% 24%, rgba(255,255,255,.78) 0%, rgba(255,255,255,.12) 50%, transparent 70%)',
  },
};

const SIZE_MAP = {
  xs: { orb: 'w-[18px] h-[18px]', eye: 'w-[2.5px] h-[4.5px]', eyeGap: 'gap-[3px]', eyeY: '-translate-y-[0.5px]' },
  sm: { orb: 'w-7 h-7', eye: 'w-[3.5px] h-[6px]', eyeGap: 'gap-[4.5px]', eyeY: '-translate-y-[0.5px]' },
  md: { orb: 'w-10 h-10', eye: 'w-[5px] h-[8.5px]', eyeGap: 'gap-[7px]', eyeY: '-translate-y-[0.5px]' },
  lg: { orb: 'w-14 h-14', eye: 'w-[7px] h-[11px]', eyeGap: 'gap-[10px]', eyeY: '-translate-y-[1px]' },
};

const SHAPE_RADIUS = {
  circle: 'rounded-full',
  square: 'rounded-none',
  squircle: 'rounded-[40%]',
};

export default function AIAvatar({
  blinking = true,
  thinking = false,
  color = 'blue',
  size = 'md',
  shape = 'circle',
  rimmed = true,
  className = '',
}) {
  const uid = useId().replace(/\W/g, '');
  const noiseId = `av-n-${uid}`;
  const grainId = `av-g-${uid}`;
  const preset = PRESETS[color] || PRESETS.blue;
  const dims = SIZE_MAP[size] || SIZE_MAP.md;

  return (
    <span
      aria-label="AI Avatar"
      role="img"
      className={[
        'ai-orb-avatar relative inline-flex shrink-0 cursor-pointer items-center justify-center overflow-hidden select-none',
        dims.orb,
        SHAPE_RADIUS[shape] || SHAPE_RADIUS.circle,
        rimmed ? 'ai-orb-rimmed' : '',
        thinking ? 'is-thinking' : '',
        className,
      ].filter(Boolean).join(' ')}
      style={{
        background: preset.gradient,
        boxShadow: preset.boxShadow,
      }}
    >
      {/* Fractal noise texture */}
      <svg aria-hidden="true" className="pointer-events-none absolute inset-0 opacity-[0.2] mix-blend-overlay" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <filter id={noiseId} x="0%" y="0%" width="100%" height="100%">
            <feTurbulence type="fractalNoise" baseFrequency="0.72" numOctaves="4" stitchTiles="stitch" />
            <feColorMatrix type="saturate" values="0" />
          </filter>
        </defs>
        <rect width="100%" height="100%" filter={`url(#${noiseId})`} />
      </svg>

      {/* Fine optical grain */}
      <svg aria-hidden="true" className="pointer-events-none absolute inset-0 opacity-[0.18] mix-blend-overlay" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <filter id={grainId} x="0%" y="0%" width="100%" height="100%">
            <feTurbulence type="fractalNoise" baseFrequency="3.2" numOctaves="1" stitchTiles="stitch" />
            <feColorMatrix type="saturate" values="0" />
          </filter>
        </defs>
        <rect width="100%" height="100%" filter={`url(#${grainId})`} />
      </svg>

      {/* Top-left specular shine */}
      <span aria-hidden="true" className="pointer-events-none absolute inset-0" style={{ background: preset.shine }} />

      {/* Bottom-right spherical depth shade */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{ background: 'radial-gradient(circle at 62% 68%, rgba(0,0,0,0.18) 0%, transparent 55%)' }}
      />

      {/* Luminous blinking eyes */}
      <span className={`relative z-10 flex items-center ${dims.eyeGap} ${dims.eyeY}`}>
        <span
          className={`ai-orb-eye rounded-full ${dims.eye} ${blinking ? 'is-blinking' : ''}`}
          style={{ background: preset.iris, animationDelay: '0ms' }}
        />
        <span
          className={`ai-orb-eye rounded-full ${dims.eye} ${blinking ? 'is-blinking' : ''}`}
          style={{ background: preset.iris, animationDelay: '60ms' }}
        />
      </span>
    </span>
  );
}

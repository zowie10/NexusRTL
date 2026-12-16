import { useMemo } from 'react';

/**
 * KineticHeroTitle — Silicon Shard Assembly + Luminous Gradient Reveal
 * Works seamlessly for both Chinese (per-character) and English (per-word/letter, preserving spaces).
 * Pure GPU transform/opacity/filter keyframes, zero external dependencies, honors prefers-reduced-motion.
 */
export default function KineticHeroTitle({ title, subtitle, lang = 'zh' }) {
  const tokens = useMemo(() => {
    const str = String(title || '');
    const isAscii = /^[\x00-\x7F\s.,!?'"—–-]+$/.test(str);
    if (isAscii) {
      // Split English into words + spaces so words never break awkwardly mid-word
      return str.split(/(\s+)/).filter(Boolean).map((part, idx) => ({
        text: part,
        isSpace: /^\s+$/.test(part),
        idx,
      }));
    }
    return Array.from(str).map((char, idx) => ({
      text: char,
      isSpace: /^\s+$/.test(char),
      idx,
    }));
  }, [title]);

  let animIndex = 0;

  return (
    <div key={`${lang}-${title}`} className="mb-9 text-center ws-hero-header ws-kinetic-hero">
      <h2 className="ws-hero-title ws-kinetic-title" aria-label={title}>
        {tokens.map(token => {
          if (token.isSpace) {
            return <span key={token.idx} className="ws-kinetic-space" aria-hidden="true">{token.text}</span>;
          }
          const i = animIndex++;
          // Deterministic micro-shard scatter vectors (subtle, architectural, never chaotic)
          const angle = ((i * 137.5) % 360) * (Math.PI / 180);
          const dist = 14 + (i % 4) * 5;
          const sx = (Math.cos(angle) * dist).toFixed(1);
          const sy = (Math.sin(angle) * dist - 10).toFixed(1);
          const sr = (((i % 5) - 2) * 5.5).toFixed(1);
          const delayMs = Math.min(i * 42, 560);
          return (
            <span
              key={token.idx}
              aria-hidden="true"
              className="ws-kinetic-shard"
              style={{
                '--sx': `${sx}px`,
                '--sy': `${sy}px`,
                '--sr': `${sr}deg`,
                '--shard-delay': `${delayMs}ms`,
              }}
            >
              {token.text}
            </span>
          );
        })}
      </h2>
      {subtitle && (
        <p className="ws-hero-subtitle ws-kinetic-subtitle max-w-md mx-auto">
          {subtitle}
        </p>
      )}
    </div>
  );
}

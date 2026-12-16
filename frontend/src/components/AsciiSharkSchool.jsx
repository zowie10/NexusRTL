import { useEffect, useRef } from 'react';

const FISH_RIGHT = ['><>', '°>', '=>', '><º>'];
const FISH_LEFT = ['<><', '<°', '<=', '<º><'];
const RIPPLE_CHARS = ['·', '~', ':', '.'];

const SHARK_RIGHT = [
  '          /\\',
  '     ____/  \\____',
  '><===(    __    o\\',
  '      \\__/  \\____/',
  '          \\/',
];

const SHARK_LEFT = [
  '      /\\',
  '  ___/  \\____',
  '/o    __    )===<>',
  '\\____/  \\__/',
  '      \\/',
];

export default function AsciiSharkSchool({ dark = false }) {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let width = 0;
    let height = 0;
    let rafId = 0;
    let lastDraw = 0;
    let hidden = document.hidden;

    const pointer = { x: -9999, y: -9999, active: false };

    const resize = () => {
      const parent = canvas.parentElement;
      const rect = parent?.getBoundingClientRect();
      width = Math.max(320, Math.round(rect?.width || window.innerWidth));
      height = Math.max(260, Math.round(rect?.height || window.innerHeight));
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    // Lightweight school of ~32 ASCII fish
    const fishCount = 32;
    const fishes = Array.from({ length: fishCount }, (_, i) => {
      const angle = (i / fishCount) * Math.PI * 2;
      return {
        x: Math.random() * width,
        y: Math.random() * height,
        vx: Math.cos(angle) * (0.9 + Math.random() * 0.6),
        vy: Math.sin(angle) * (0.5 + Math.random() * 0.4),
        glyphIdx: i % FISH_RIGHT.length,
        scale: 0.9 + (i % 3) * 0.08,
        phase: Math.random() * Math.PI * 2,
      };
    });

    // Subtle ambient ASCII water current particles
    const ripples = Array.from({ length: 26 }, (_, i) => ({
      x: Math.random() * width,
      y: Math.random() * height,
      vx: 0.16 + (i % 4) * 0.05,
      char: RIPPLE_CHARS[i % RIPPLE_CHARS.length],
      alpha: 0.06 + (i % 3) * 0.03,
    }));

    const shark = {
      x: width * 0.25,
      y: height * 0.22,
      vx: 1.15,
      vy: 0.18,
      t: 0,
    };

    const onPointerMove = e => {
      const rect = canvas.getBoundingClientRect();
      pointer.x = e.clientX - rect.left;
      pointer.y = e.clientY - rect.top;
      pointer.active = pointer.x >= 0 && pointer.x <= width && pointer.y >= 0 && pointer.y <= height;
    };
    const onPointerLeave = () => { pointer.active = false; };
    const onVisibility = () => {
      hidden = document.hidden;
      if (!hidden && !reducedMotion && !rafId) {
        lastDraw = performance.now();
        rafId = requestAnimationFrame(loop);
      }
    };

    const ro = new ResizeObserver(resize);
    if (canvas.parentElement) ro.observe(canvas.parentElement);
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerleave', onPointerLeave);
    document.addEventListener('visibilitychange', onVisibility);

    const drawFrame = (now) => {
      ctx.clearRect(0, 0, width, height);

      const sharkColor = dark ? 'rgba(147, 197, 253, 0.24)' : 'rgba(30, 58, 95, 0.20)';
      const fishColor = dark ? 'rgba(148, 163, 184, 0.26)' : 'rgba(51, 65, 85, 0.20)';
      const rippleColor = dark ? 'rgba(148, 163, 184, 0.16)' : 'rgba(100, 116, 139, 0.14)';

      // 1. Update & draw subtle ocean current ripples
      ctx.font = '11px "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = rippleColor;
      for (const r of ripples) {
        if (!reducedMotion) {
          r.x += r.vx;
          if (r.x > width + 16) {
            r.x = -16;
            r.y = Math.random() * height;
          }
        }
        ctx.fillText(r.char, r.x, r.y);
      }

      // 2. Update & draw articulated ASCII Shark (graceful figure-8 patrol)
      if (!reducedMotion) {
        shark.t += 0.0085;
        const targetX = width * 0.5 + Math.cos(shark.t) * (width * 0.36);
        const targetY = height * 0.5 + Math.sin(shark.t * 2) * (height * 0.32);
        const dx = targetX - shark.x;
        const dy = targetY - shark.y;
        shark.vx = shark.vx * 0.92 + dx * 0.012;
        shark.vy = shark.vy * 0.92 + dy * 0.012;
        const spd = Math.hypot(shark.vx, shark.vy) || 1;
        const maxSpd = 1.85;
        if (spd > maxSpd) {
          shark.vx = (shark.vx / spd) * maxSpd;
          shark.vy = (shark.vy / spd) * maxSpd;
        }
        shark.x += shark.vx;
        shark.y += shark.vy;
      }

      const sharkFacingRight = shark.vx >= 0;
      const sharkLines = sharkFacingRight ? SHARK_RIGHT : SHARK_LEFT;
      const sway = Math.sin(now * 0.0045) * 2.2;
      ctx.save();
      ctx.translate(shark.x, shark.y);
      const tilt = Math.max(-0.22, Math.min(0.22, Math.atan2(shark.vy, Math.abs(shark.vx) + 0.5)));
      ctx.rotate(sharkFacingRight ? tilt : -tilt);
      ctx.font = '600 12px "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillStyle = sharkColor;
      const lineH = 12.5;
      const startY = -((sharkLines.length - 1) * lineH) / 2;
      for (let i = 0; i < sharkLines.length; i += 1) {
        const waveOffset = Math.sin(now * 0.005 + i * 0.7) * 1.4;
        ctx.fillText(sharkLines[i], -62 + waveOffset, startY + i * lineH + sway * 0.35);
      }
      ctx.restore();

      // 3. Update & draw lightweight Boids fish school
      ctx.font = '11.5px "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillStyle = fishColor;
      for (let i = 0; i < fishes.length; i += 1) {
        const f = fishes[i];
        if (!reducedMotion) {
          let sepX = 0, sepY = 0, aliX = 0, aliY = 0, cohX = 0, cohY = 0, count = 0;
          for (let j = 0; j < fishes.length; j += 1) {
            if (i === j) continue;
            const o = fishes[j];
            const dx = o.x - f.x;
            const dy = o.y - f.y;
            const d2 = dx * dx + dy * dy;
            if (d2 < 6400 && d2 > 1) {
              count += 1;
              aliX += o.vx;
              aliY += o.vy;
              cohX += o.x;
              cohY += o.y;
              if (d2 < 900) {
                sepX -= dx / d2;
                sepY -= dy / d2;
              }
            }
          }
          if (count > 0) {
            f.vx += (aliX / count - f.vx) * 0.025 + ((cohX / count - f.x) * 0.0005) + sepX * 1.8;
            f.vy += (aliY / count - f.vy) * 0.025 + ((cohY / count - f.y) * 0.0005) + sepY * 1.8;
          }

          // Gently part around the patrolling shark
          const sdx = f.x - shark.x;
          const sdy = f.y - shark.y;
          const sd2 = sdx * sdx + sdy * sdy;
          if (sd2 < 19600 && sd2 > 1) {
            const sd = Math.sqrt(sd2);
            const push = (140 - sd) * 0.0038;
            f.vx += (sdx / sd) * push;
            f.vy += (sdy / sd) * push;
          }

          // Subtle response to pointer
          if (pointer.active) {
            const pdx = f.x - pointer.x;
            const pdy = f.y - pointer.y;
            const pd2 = pdx * pdx + pdy * pdy;
            if (pd2 < 10000 && pd2 > 1) {
              const pd = Math.sqrt(pd2);
              const push = (100 - pd) * 0.0022;
              f.vx += (pdx / pd) * push;
              f.vy += (pdy / pd) * push;
            }
          }

          // Soft boundary turn
          const margin = 44;
          if (f.x < margin) f.vx += 0.08;
          if (f.x > width - margin) f.vx -= 0.08;
          if (f.y < margin) f.vy += 0.08;
          if (f.y > height - margin) f.vy -= 0.08;

          // Clamp speed
          const speed = Math.hypot(f.vx, f.vy) || 1;
          const minS = 0.65;
          const maxS = 1.95;
          if (speed > maxS) {
            f.vx = (f.vx / speed) * maxS;
            f.vy = (f.vy / speed) * maxS;
          } else if (speed < minS) {
            f.vx = (f.vx / speed) * minS;
            f.vy = (f.vy / speed) * minS;
          }

          f.x += f.vx;
          f.y += f.vy + Math.sin(now * 0.003 + f.phase) * 0.14;
        }

        const glyph = f.vx >= 0 ? FISH_RIGHT[f.glyphIdx] : FISH_LEFT[f.glyphIdx];
        ctx.fillText(glyph, f.x, f.y);
      }
    };

    const loop = (now) => {
      rafId = 0;
      if (hidden) return;
      // Throttle to ~28fps for ultra-low CPU & buttery smooth UI
      if (now - lastDraw >= 34) {
        lastDraw = now;
        drawFrame(now);
      }
      if (!reducedMotion) {
        rafId = requestAnimationFrame(loop);
      }
    };

    drawFrame(performance.now());
    if (!reducedMotion) {
      lastDraw = performance.now();
      rafId = requestAnimationFrame(loop);
    }

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      ro.disconnect();
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerleave', onPointerLeave);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [dark]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="ws-ascii-shark-bg"
    />
  );
}

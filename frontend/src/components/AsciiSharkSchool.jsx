import { useEffect, useRef } from 'react';

const FISH_RIGHT = ['><>', '°>', '=>', '><º>', '>))°>', '><)))°>'];
const FISH_LEFT = ['<><', '<°', '<=', '<º><', '<°((<', '<°(((><'];
const RIPPLE_CHARS = ['·', '~', ':', '≈', '.'];
const BUBBLE_CHARS = ['.', '°', 'o', 'O'];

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

const MANTA_RIGHT = [
  '    .-^-._',
  '~~~(  ·  _)>',
  "    '-v-'",
];

const MANTA_LEFT = [
  '   _.-^-.',
  '<(_  ·  )~~~',
  "    '-v-'",
];

const JELLY_BELL_OPEN = ['  .---.  ', ' (  °  ) '];
const JELLY_BELL_PULSE = ['   .-.   ', '  ( ° )  '];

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
    let kelpColumns = [];

    const buildKelp = () => {
      const count = Math.max(8, Math.min(18, Math.floor(width / 95)));
      kelpColumns = Array.from({ length: count }, (_, i) => {
        // Cluster slightly more near left/right edges so center stays airy
        const ratio = (i + 0.5) / count;
        const jitter = ((i * 37) % 19) - 9;
        const edgeBoost = Math.abs(ratio - 0.5) * 2; // 0 at center, 1 at edges
        return {
          x: ratio * width + jitter,
          segments: Math.round(4 + edgeBoost * 5 + (i % 3)),
          phase: i * 1.15,
          speed: 0.0016 + (i % 4) * 0.0003,
          deep: i % 2 === 0,
        };
      });
    };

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
      buildKelp();
    };
    resize();

    // Layered Boids fish school (46 fish across 2 depth planes)
    const fishCount = 46;
    const fishes = Array.from({ length: fishCount }, (_, i) => {
      const angle = (i / fishCount) * Math.PI * 2;
      const depth = i % 3 === 0 ? 0 : 1; // 0 = far, 1 = near
      return {
        x: Math.random() * width,
        y: Math.random() * height,
        vx: Math.cos(angle) * (0.85 + Math.random() * 0.65),
        vy: Math.sin(angle) * (0.45 + Math.random() * 0.4),
        glyphIdx: i % FISH_RIGHT.length,
        depth,
        phase: Math.random() * Math.PI * 2,
      };
    });

    // Ambient water current particles
    const ripples = Array.from({ length: 34 }, (_, i) => ({
      x: Math.random() * width,
      y: Math.random() * height,
      vx: 0.16 + (i % 4) * 0.06,
      char: RIPPLE_CHARS[i % RIPPLE_CHARS.length],
      phase: i * 0.8,
    }));

    // Gently rising ASCII bubbles
    const bubbles = Array.from({ length: 24 }, (_, i) => ({
      x: Math.random() * width,
      y: Math.random() * height,
      vy: 0.35 + (i % 5) * 0.12,
      wobble: Math.random() * Math.PI * 2,
      char: BUBBLE_CHARS[i % BUBBLE_CHARS.length],
    }));

    // Interactive click/move water rings
    const pointerRings = [];

    // 2 graceful drifting ASCII jellyfish near margins
    const jellies = [
      { x: width * 0.14, y: height * 0.68, vy: -0.22, phase: 0.4 },
      { x: width * 0.87, y: height * 0.36, vy: -0.18, phase: 3.1 },
    ];

    // Primary patrolling ASCII Shark
    const shark = {
      x: width * 0.24,
      y: height * 0.22,
      vx: 1.15,
      vy: 0.18,
      t: 0,
    };

    // Secondary gliding Manta Ray on counter-phase orbit
    const manta = {
      x: width * 0.78,
      y: height * 0.76,
      vx: -0.95,
      vy: -0.15,
      t: Math.PI * 0.85,
    };

    let lastRingAt = 0;
    const onPointerMove = (e) => {
      const rect = canvas.getBoundingClientRect();
      pointer.x = e.clientX - rect.left;
      pointer.y = e.clientY - rect.top;
      pointer.active = pointer.x >= 0 && pointer.x <= width && pointer.y >= 0 && pointer.y <= height;
      const now = performance.now();
      if (pointer.active && !reducedMotion && now - lastRingAt > 240) {
        lastRingAt = now;
        pointerRings.push({ x: pointer.x, y: pointer.y, r: 8, maxR: 46, alpha: 0.32 });
        if (pointerRings.length > 6) pointerRings.shift();
      }
    };

    const onPointerDown = (e) => {
      const rect = canvas.getBoundingClientRect();
      const px = e.clientX - rect.left;
      const py = e.clientY - rect.top;
      if (px < 0 || px > width || py < 0 || py > height || reducedMotion) return;
      pointerRings.push({ x: px, y: py, r: 10, maxR: 72, alpha: 0.44 });
      for (let k = 0; k < 4; k += 1) {
        bubbles.push({
          x: px + (Math.random() - 0.5) * 28,
          y: py + (Math.random() - 0.5) * 14,
          vy: 0.55 + Math.random() * 0.45,
          wobble: Math.random() * Math.PI * 2,
          char: BUBBLE_CHARS[Math.min(BUBBLE_CHARS.length - 1, 1 + (k % 3))],
          ephemeral: true,
        });
      }
      if (bubbles.length > 42) bubbles.splice(24, bubbles.length - 42);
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
    window.addEventListener('pointerdown', onPointerDown, { passive: true });
    window.addEventListener('pointerleave', onPointerLeave);
    document.addEventListener('visibilitychange', onVisibility);

    const drawFrame = (now) => {
      ctx.clearRect(0, 0, width, height);

      // Palette: refined deep-sea slate-teal & cerulean ink
      const rayColorA = dark ? 'rgba(56, 189, 248, 0.045)' : 'rgba(14, 116, 144, 0.036)';
      const rayColorB = dark ? 'rgba(56, 189, 248, 0)' : 'rgba(14, 116, 144, 0)';
      const kelpNear = dark ? 'rgba(45, 212, 191, 0.22)' : 'rgba(15, 118, 110, 0.17)';
      const kelpFar = dark ? 'rgba(94, 234, 212, 0.12)' : 'rgba(20, 140, 130, 0.10)';
      const sharkColor = dark ? 'rgba(125, 211, 252, 0.28)' : 'rgba(22, 58, 95, 0.24)';
      const mantaColor = dark ? 'rgba(165, 180, 252, 0.24)' : 'rgba(44, 72, 112, 0.19)';
      const jellyColor = dark ? 'rgba(192, 132, 252, 0.26)' : 'rgba(99, 102, 181, 0.22)';
      const fishNearColor = dark ? 'rgba(148, 197, 238, 0.28)' : 'rgba(38, 72, 104, 0.22)';
      const fishFarColor = dark ? 'rgba(148, 163, 184, 0.15)' : 'rgba(100, 116, 139, 0.13)';
      const bubbleColor = dark ? 'rgba(186, 230, 253, 0.28)' : 'rgba(14, 116, 144, 0.22)';
      const rippleColor = dark ? 'rgba(148, 163, 184, 0.18)' : 'rgba(100, 116, 139, 0.16)';

      // 0. Soft caustic underwater sunbeams from surface
      ctx.save();
      for (let r = 0; r < 3; r += 1) {
        const swayX = Math.sin(now * 0.00045 + r * 2.1) * 34;
        const baseX = width * (0.18 + r * 0.32) + swayX;
        const grad = ctx.createLinearGradient(baseX, 0, baseX - 90, height * 0.85);
        grad.addColorStop(0, rayColorA);
        grad.addColorStop(1, rayColorB);
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(baseX - 55, 0);
        ctx.lineTo(baseX + 55, 0);
        ctx.lineTo(baseX - 18, height * 0.88);
        ctx.lineTo(baseX - 165, height * 0.88);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();

      ctx.textBaseline = 'middle';

      // 1. Subtle swaying bottom ASCII kelp forest
      ctx.font = '12px "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace';
      for (const k of kelpColumns) {
        ctx.fillStyle = k.deep ? kelpFar : kelpNear;
        for (let s = 0; s < k.segments; s += 1) {
          const sway = Math.sin(now * k.speed + k.phase + s * 0.55) * (2.5 + s * 1.15);
          const ch = s === k.segments - 1 ? '^' : (s % 2 === 0 ? '(' : ')');
          ctx.fillText(ch, k.x + sway, height - 10 - s * 13);
        }
      }

      // 2. Ambient ocean current ripples
      ctx.font = '11px "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillStyle = rippleColor;
      for (const r of ripples) {
        if (!reducedMotion) {
          r.x += r.vx;
          if (r.x > width + 16) {
            r.x = -16;
            r.y = Math.random() * height;
          }
        }
        const bob = Math.sin(now * 0.002 + r.phase) * 2;
        ctx.fillText(r.char, r.x, r.y + bob);
      }

      // 3. Rising ASCII bubbles
      ctx.font = '11px "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillStyle = bubbleColor;
      for (let i = bubbles.length - 1; i >= 0; i -= 1) {
        const b = bubbles[i];
        if (!reducedMotion) {
          b.y -= b.vy;
          b.x += Math.sin(now * 0.0025 + b.wobble) * 0.25;
          if (b.y < -14) {
            if (b.ephemeral) {
              bubbles.splice(i, 1);
              continue;
            }
            b.y = height + 14;
            b.x = Math.random() * width;
          }
        }
        ctx.fillText(b.char, b.x, b.y);
      }

      // 4. Expanding pointer ripple rings
      for (let i = pointerRings.length - 1; i >= 0; i -= 1) {
        const pr = pointerRings[i];
        pr.r += 1.35;
        const life = 1 - pr.r / pr.maxR;
        if (life <= 0) {
          pointerRings.splice(i, 1);
          continue;
        }
        ctx.strokeStyle = dark
          ? `rgba(125, 211, 252, ${(pr.alpha * life).toFixed(3)})`
          : `rgba(14, 116, 144, ${(pr.alpha * life).toFixed(3)})`;
        ctx.lineWidth = 0.9;
        ctx.setLineDash([3, 4]);
        ctx.beginPath();
        ctx.arc(pr.x, pr.y, pr.r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      // 5. Drifting ASCII Jellyfish
      ctx.font = '11px "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillStyle = jellyColor;
      for (const j of jellies) {
        const pulse = Math.sin(now * 0.0032 + j.phase);
        if (!reducedMotion) {
          j.y += j.vy * (0.7 + (pulse + 1) * 0.45);
          j.x += Math.sin(now * 0.0009 + j.phase) * 0.22;
          if (j.y < -48) {
            j.y = height + 44;
          }
        }
        const bell = pulse > 0.15 ? JELLY_BELL_PULSE : JELLY_BELL_OPEN;
        ctx.fillText(bell[0], j.x - 24, j.y - 12);
        ctx.fillText(bell[1], j.x - 24, j.y);
        const t1 = Math.sin(now * 0.0045 + j.phase) * 2.5;
        const t2 = Math.sin(now * 0.0045 + j.phase + 1.2) * 3.2;
        ctx.fillText('  | : |  ', j.x - 24 + t1 * 0.5, j.y + 11);
        ctx.fillText('  ~ . ~  ', j.x - 24 + t2 * 0.8, j.y + 22);
      }

      // 6. Articulated ASCII Shark (figure-8 patrol)
      if (!reducedMotion) {
        shark.t += 0.0085;
        const targetX = width * 0.5 + Math.cos(shark.t) * (width * 0.37);
        const targetY = height * 0.5 + Math.sin(shark.t * 2) * (height * 0.33);
        const dx = targetX - shark.x;
        const dy = targetY - shark.y;
        shark.vx = shark.vx * 0.92 + dx * 0.012;
        shark.vy = shark.vy * 0.92 + dy * 0.012;
        const spd = Math.hypot(shark.vx, shark.vy) || 1;
        if (spd > 1.85) {
          shark.vx = (shark.vx / spd) * 1.85;
          shark.vy = (shark.vy / spd) * 1.85;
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

      // 7. Secondary gliding Manta Ray
      if (!reducedMotion) {
        manta.t += 0.0062;
        const mTargetX = width * 0.5 + Math.cos(manta.t) * (width * 0.41);
        const mTargetY = height * 0.52 + Math.sin(manta.t * 1.5) * (height * 0.34);
        manta.vx = manta.vx * 0.93 + (mTargetX - manta.x) * 0.009;
        manta.vy = manta.vy * 0.93 + (mTargetY - manta.y) * 0.009;
        const mSpd = Math.hypot(manta.vx, manta.vy) || 1;
        if (mSpd > 1.45) {
          manta.vx = (manta.vx / mSpd) * 1.45;
          manta.vy = (manta.vy / mSpd) * 1.45;
        }
        manta.x += manta.vx;
        manta.y += manta.vy;
      }

      const mantaRight = manta.vx >= 0;
      const mantaLines = mantaRight ? MANTA_RIGHT : MANTA_LEFT;
      ctx.save();
      ctx.translate(manta.x, manta.y);
      const mTilt = Math.max(-0.18, Math.min(0.18, Math.atan2(manta.vy, Math.abs(manta.vx) + 0.5)));
      ctx.rotate(mantaRight ? mTilt : -mTilt);
      ctx.font = '500 11.5px "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillStyle = mantaColor;
      for (let i = 0; i < mantaLines.length; i += 1) {
        const flap = Math.sin(now * 0.0055 + i * 0.9) * 1.5;
        ctx.fillText(mantaLines[i], -38, (i - 1) * 11 + flap);
      }
      ctx.restore();

      // 8. Layered Boids fish school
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
            if (d2 < 6800 && d2 > 1) {
              count += 1;
              aliX += o.vx;
              aliY += o.vy;
              cohX += o.x;
              cohY += o.y;
              if (d2 < 950) {
                sepX -= dx / d2;
                sepY -= dy / d2;
              }
            }
          }
          if (count > 0) {
            f.vx += (aliX / count - f.vx) * 0.025 + ((cohX / count - f.x) * 0.0005) + sepX * 1.85;
            f.vy += (aliY / count - f.vy) * 0.025 + ((cohY / count - f.y) * 0.0005) + sepY * 1.85;
          }

          // Part around shark
          const sdx = f.x - shark.x;
          const sdy = f.y - shark.y;
          const sd2 = sdx * sdx + sdy * sdy;
          if (sd2 < 20000 && sd2 > 1) {
            const sd = Math.sqrt(sd2);
            const push = (142 - sd) * 0.004;
            f.vx += (sdx / sd) * push;
            f.vy += (sdy / sd) * push;
          }

          // Gently part around manta ray
          const mdx = f.x - manta.x;
          const mdy = f.y - manta.y;
          const md2 = mdx * mdx + mdy * mdy;
          if (md2 < 10000 && md2 > 1) {
            const md = Math.sqrt(md2);
            const push = (100 - md) * 0.0024;
            f.vx += (mdx / md) * push;
            f.vy += (mdy / md) * push;
          }

          // Interactive scatter from pointer
          if (pointer.active) {
            const pdx = f.x - pointer.x;
            const pdy = f.y - pointer.y;
            const pd2 = pdx * pdx + pdy * pdy;
            if (pd2 < 14400 && pd2 > 1) {
              const pd = Math.sqrt(pd2);
              const push = (120 - pd) * 0.003;
              f.vx += (pdx / pd) * push;
              f.vy += (pdy / pd) * push;
            }
          }

          // Soft boundary turn
          const margin = 40;
          if (f.x < margin) f.vx += 0.08;
          if (f.x > width - margin) f.vx -= 0.08;
          if (f.y < margin) f.vy += 0.08;
          if (f.y > height - margin) f.vy -= 0.08;

          const speed = Math.hypot(f.vx, f.vy) || 1;
          const minS = f.depth ? 0.72 : 0.52;
          const maxS = f.depth ? 2.05 : 1.45;
          if (speed > maxS) {
            f.vx = (f.vx / speed) * maxS;
            f.vy = (f.vy / speed) * maxS;
          } else if (speed < minS) {
            f.vx = (f.vx / speed) * minS;
            f.vy = (f.vy / speed) * minS;
          }

          f.x += f.vx;
          f.y += f.vy + Math.sin(now * 0.003 + f.phase) * 0.16;
        }

        ctx.font = f.depth
          ? '12px "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace'
          : '10px "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace';
        ctx.fillStyle = f.depth ? fishNearColor : fishFarColor;
        const glyph = f.vx >= 0 ? FISH_RIGHT[f.glyphIdx] : FISH_LEFT[f.glyphIdx];
        ctx.fillText(glyph, f.x, f.y);
      }
    };

    const loop = (now) => {
      rafId = 0;
      if (hidden) return;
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
      window.removeEventListener('pointerdown', onPointerDown);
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

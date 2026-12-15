import { useEffect, useState } from 'react';
import brandLogo from '../assets/LOGO3.png';
import { BlueFlutedGlass } from './leibox/blue-fluted-glass/BlueFlutedGlass';
import './SplashScreen.css';

const SPLASH_FLUTED_OPTIONS = {
  palette: 'champagne',
  hideLogo: true,
  interactive: false,
};

const BOOT_STEPS = [
  { code: '01', label: '初始化四维 Hardware IR 引擎' },
  { code: '02', label: '挂载静态检查与自愈门控' },
  { code: '03', label: '工作区已就绪' },
];

export default function SplashScreen({ onDone, ready = false }) {
  const [minimumElapsed, setMinimumElapsed] = useState(false);
  const [pct, setPct] = useState(0);
  const leaving = ready && minimumElapsed;

  useEffect(() => {
    const start = performance.now();
    const duration = 2850;
    let rafId;
    const tick = (now) => {
      const progress = Math.min(1, (now - start) / duration);
      // 电影感前快后缓指数曲线（首次启动留足从容呼吸感）
      const eased = 1 - Math.pow(1 - progress, 2.75);
      setPct(Math.min(98, Math.round(eased * 98)));
      if (progress < 1) {
        rafId = requestAnimationFrame(tick);
      }
    };
    rafId = requestAnimationFrame(tick);
    const timer = setTimeout(() => setMinimumElapsed(true), 3050);
    return () => {
      cancelAnimationFrame(rafId);
      clearTimeout(timer);
    };
  }, []);

  useEffect(() => {
    if (!leaving) return;
    const timer = setTimeout(onDone, 620);
    return () => clearTimeout(timer);
  }, [leaving, onDone]);

  const displayPct = leaving ? 100 : pct;
  const activeStep = leaving ? BOOT_STEPS[2] : displayPct < 48 ? BOOT_STEPS[0] : BOOT_STEPS[1];

  return (
    <div
      className={`nexus-splash ${leaving ? 'is-leaving' : ''}`}
      onDragStartCapture={event => event.preventDefault()}
      onMouseDown={event => event.preventDefault()}
      style={{ userSelect: 'none', WebkitUserSelect: 'none' }}
      role="status"
      aria-live="polite"
      aria-label={leaving ? '工作区已就绪' : '正在打开工作区'}
    >
      {/* LeiBox 棱纹流动折射背景（重绘为 NexusRTL 香槟金 / 象牙硅光配色） */}
      <BlueFlutedGlass className="nexus-splash-fluted-bg" options={SPLASH_FLUTED_OPTIONS} />
      <div className="nexus-splash-readability-veil" aria-hidden="true" />
      <div className="nexus-splash-vignette" aria-hidden="true" />

      {/* 中心旋转晶圆光刻刻度盘 SVG */}
      <svg className="nexus-splash-astrolabe" viewBox="0 0 640 640" aria-hidden="true">
        <g className="nexus-splash-ring-outer">
          <circle cx="320" cy="320" r="276" fill="none" stroke="rgba(181, 145, 84, 0.22)" strokeWidth="0.95" strokeDasharray="36 16 6 16" />
          <circle cx="320" cy="320" r="244" fill="none" stroke="rgba(20, 20, 19, 0.08)" strokeWidth="0.75" />
        </g>
        <g className="nexus-splash-ring-inner">
          <circle cx="320" cy="320" r="196" fill="none" stroke="rgba(181, 145, 84, 0.28)" strokeWidth="1" strokeDasharray="2 11" />
        </g>
        <g stroke="rgba(181, 145, 84, 0.34)" strokeWidth="1">
          <line x1="320" y1="22" x2="320" y2="42" />
          <line x1="320" y1="598" x2="320" y2="618" />
          <line x1="22" y1="320" x2="42" y2="320" />
          <line x1="598" y1="320" x2="618" y2="320" />
        </g>
      </svg>

      {/* 四角光刻对准光学框（Fiducial Corner Brackets） */}
      <div className="nexus-splash-frame" aria-hidden="true">
        <span className="nexus-splash-corner is-tl" />
        <span className="nexus-splash-corner is-tr" />
        <span className="nexus-splash-corner is-bl" />
        <span className="nexus-splash-corner is-br" />
        <span className="nexus-splash-meta is-top-left">NEXUSRTL // SILICON ENGINE</span>
        <span className="nexus-splash-meta is-top-right">SV-2017 · 4D IR</span>
      </div>

      {/* 居中主视觉：品牌光刻曝光显影 */}
      <div className="nexus-splash-center">
        <div className="nexus-splash-brand">
          <img
            src={brandLogo}
            alt="NexusRTL"
            width="2000"
            height="395"
            draggable={false}
            style={{ userSelect: 'none', WebkitUserDrag: 'none', pointerEvents: 'none' }}
          />
          <span className="nexus-splash-sheen" aria-hidden="true" />
        </div>
        <div className="nexus-splash-divider" aria-hidden="true" />
        <p className="nexus-splash-tagline">从设计意图，到电路实现</p>
      </div>

      {/* 底部精密遥测启动进度条 */}
      <div className="nexus-splash-footer">
        <div className="nexus-splash-telemetry">
          <div className="nexus-splash-loading">
            <span className={`nexus-splash-pulse ${leaving ? 'is-ready' : ''}`} aria-hidden="true" />
            <span className="nexus-splash-step-code">{activeStep.code}</span>
            <span>{activeStep.label}</span>
          </div>
          <span className="nexus-splash-pct">{String(displayPct).padStart(2, '0')}%</span>
        </div>
        <div className={`nexus-splash-progress ${leaving ? 'is-ready' : ''}`} aria-hidden="true">
          <span style={{ transform: `scaleX(${displayPct / 100})` }} />
        </div>
      </div>
    </div>
  );
}

import { useEffect, useState } from 'react';
import brandLogo from '../../../phtot/LOGO3.png';
import './SplashScreen.css';

export default function SplashScreen({ onDone, ready = false }) {
  const [minimumElapsed, setMinimumElapsed] = useState(false);
  const leaving = ready && minimumElapsed;

  useEffect(() => {
    const timer = setTimeout(() => setMinimumElapsed(true), 1900);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (!leaving) return;
    const timer = setTimeout(onDone, 480);
    return () => clearTimeout(timer);
  }, [leaving, onDone]);

  return <div className={`nexus-splash ${leaving ? 'is-leaving' : ''}`} onDragStartCapture={event => event.preventDefault()} onMouseDown={event => event.preventDefault()} style={{ userSelect: 'none', WebkitUserSelect: 'none' }} role="status" aria-live="polite" aria-label={leaving ? '工作区已就绪' : '正在打开工作区'}>
    <div className="nexus-splash-grid" aria-hidden="true" />
    <div className="nexus-splash-center">
      <div className="nexus-splash-brand">
        <img src={brandLogo} alt="NexusRTL" width="2000" height="395" draggable={false} style={{ userSelect: 'none', WebkitUserDrag: 'none', pointerEvents: 'none' }} />
      </div>
      <p className="nexus-splash-tagline">从设计意图，到电路实现</p>
    </div>
    <div className="nexus-splash-footer">
      <div className="nexus-splash-loading"><span className="nexus-splash-pulse" aria-hidden="true" /><span>{leaving ? '已就绪' : '正在加载'}</span></div>
      <div className={`nexus-splash-progress ${leaving ? 'is-ready' : ''}`} aria-hidden="true"><span /></div>
    </div>
  </div>;
}

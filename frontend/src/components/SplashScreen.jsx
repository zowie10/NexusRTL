import { useEffect, useState, useRef } from 'react';

export default function SplashScreen({ onDone }) {
  const [phase, setPhase] = useState(0);
  const timers = useRef([]);

  useEffect(() => {
    const skip = () => {
      timers.current.forEach(clearTimeout);
      onDone();
    };
    window.addEventListener('dblclick', skip);

    timers.current.push(setTimeout(() => setPhase(1), 200));
    timers.current.push(setTimeout(() => setPhase(2), 1800));
    timers.current.push(setTimeout(() => {
      setPhase(3);
      timers.current.push(setTimeout(onDone, 500));
    }, 2300));

    return () => {
      timers.current.forEach(clearTimeout);
      window.removeEventListener('dblclick', skip);
    };
  }, [onDone]);

  if (phase === 3) return null;

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-nexus-950"
      style={{ opacity: phase === 2 ? 0 : 1, transition: 'opacity 0.5s ease', willChange: 'opacity' }}>
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute w-[600px] h-[600px] rounded-full bg-blue-500/15 dark:bg-blue-500/15 blur-[120px]"
          style={{top:'-20%',left:'-10%',animation:'drift 10s ease-in-out infinite'}} />
        <div className="absolute w-[500px] h-[500px] rounded-full bg-purple-500/15 dark:bg-purple-500/15 blur-[100px]"
          style={{bottom:'-15%',right:'-10%',animation:'drift 12s ease-in-out 3s infinite reverse'}} />
      </div>
      <div className="relative z-10 flex items-center justify-center gap-6"
        style={{
          opacity: phase >= 1 ? 1 : 0,
          transform: phase >= 1 ? 'scale(1)' : 'scale(0.95)',
          transition: 'all 1s cubic-bezier(0.25,1,0.5,1)',
          willChange: 'transform, opacity',
        }}>
        <img src="/LOGO1.png" alt="" className="h-32 w-auto object-contain drop-shadow-[0_0_30px_rgba(56,189,248,0.4)]" />
        <img src="/LOGO2.png" alt="" className="h-20 w-auto object-contain drop-shadow-[0_0_30px_rgba(192,132,252,0.4)]" />
      </div>
      <div className="absolute bottom-16 left-1/2 -translate-x-1/2 w-32 h-0.5 rounded-full overflow-hidden bg-nexus-800">
        <div className="h-full bg-gradient-to-r from-accent-blue to-accent-cyan rounded-full transition-all duration-[1800ms] ease-out"
          style={{ width: phase === 0 ? '0%' : '100%' }} />
      </div>
    </div>
  );
}

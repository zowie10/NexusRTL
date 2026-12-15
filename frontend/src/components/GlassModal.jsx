import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { GlassCard } from './liquid-glass/glass-card';
import './AuthModal.css';
import './GlassModal.css';

export default function GlassModal({ title, description, onClose, children, lang = 'zh' }) {
  const id = useId();
  const ref = useRef(null);
  const timer = useRef(null);
  const [closing, setClosing] = useState(false);
  useEffect(() => {
    const dialog = ref.current;
    const trigger = document.activeElement;
    const overflow = document.body.style.overflow;
    dialog.showModal();
    const input = dialog.querySelector('input');
    if (input) input.focus();
    else dialog.focus({ preventScroll: true });
    document.body.style.overflow = 'hidden';
    // Re-measure optical refraction right after the modal pop scale settles so refracted backdrop aligns 1:1.
    const poke = () => dialog.querySelector('[data-glass-host]')?.dispatchEvent(new Event('glass-measure'));
    const measure1 = setTimeout(poke, 80);
    const measure2 = setTimeout(poke, 390);
    return () => {
      clearTimeout(measure1);
      clearTimeout(measure2);
      clearTimeout(timer.current);
      dialog.close();
      document.body.style.overflow = overflow;
      if (trigger?.isConnected) trigger.focus();
    };
  }, []);
  function close() {
    if (timer.current) return;
    const dialog = ref.current;
    const style = getComputedStyle(dialog);
    dialog.style.setProperty('--config-exit-opacity', style.opacity);
    dialog.style.setProperty('--config-exit-transform', style.transform);
    dialog.style.setProperty('--config-exit-dim', getComputedStyle(dialog, '::backdrop').backgroundColor);
    setClosing(true);
    timer.current = setTimeout(onClose, matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 220);
  }
  return createPortal(<dialog ref={ref} tabIndex={-1} data-glass-skip="" className={`model-config glass-modal ${closing ? 'is-closing' : ''}`}
    aria-labelledby={`${id}-title`} aria-describedby={`${id}-description`}
    onCancel={e => { e.preventDefault(); close(); }}
    onClick={e => {
      if (e.target !== e.currentTarget) return;
      const b = e.currentTarget.getBoundingClientRect();
      if (e.clientX < b.left || e.clientX > b.right || e.clientY < b.top || e.clientY > b.bottom) close();
    }} onKeyDown={e => {
      if (e.key !== 'Tab') return;
      const controls = [...e.currentTarget.querySelectorAll('button, input, select, [tabindex="0"]')].filter(el => !el.matches(':disabled') && el.getClientRects().length);
      const first = controls[0], last = controls.at(-1);
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last?.focus(); }
      if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first?.focus(); }
    }}>
    <GlassCard
      tint={0.6}
      blur={11}
      restHeight={64}
      optics={{
        bendMode: 'edge',
        refraction: 1.45,
        bendDepth: 1.0,
        bendCurve: 2.2,
        dispersion: 0.32,
        frostMix: 0.96,
        frostEdge: 1.15,
        saturation: 1.5,
        light: 0.92,
        rim: 1.1,
        inner: 0.42,
        reflection: 0.25,
        caustic: 0.4,
        mirror: 0.5,
        cursorLight: true,
        borderColor: '#ffffff',
        borderAlpha: 0.62,
        borderWidth: 0.85,
        outlineColor: '#000000',
        outlineAlpha: 0.1,
        outlineWidth: 0.8,
        shadow: 0,
        dark: {
          tint: 0.68,
          tintColor: '#12151e',
          borderColor: '#ffffff',
          borderAlpha: 0.38,
          outlineColor: '#000000',
          outlineAlpha: 0.28,
        },
      }}
      className="ws-liquid-modal-card rounded-[28px]"
    >
      <header className="model-config-header ws-glass-modal-header">
        <div><h2 id={`${id}-title`}>{title}</h2><p id={`${id}-description`}>{description}</p></div>
        <button type="button" className="model-config-icon ws-settings-close" aria-label={lang === 'en' ? 'Close dialog' : '关闭弹窗'} onClick={close}><X size={16} /></button>
      </header>
      {/* The render prop attaches close to events; it never calls close while rendering. */}
      {/* eslint-disable-next-line react-hooks/refs */}
      {typeof children === 'function' ? children(close) : children}
    </GlassCard>
  </dialog>, document.body);
}

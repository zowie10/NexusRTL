import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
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
    return () => {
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
  return createPortal(<dialog ref={ref} tabIndex={-1} className={`model-config glass-modal ${closing ? 'is-closing' : ''}`}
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
    <header className="model-config-header ws-glass-modal-header">
      <div><h2 id={`${id}-title`}>{title}</h2><p id={`${id}-description`}>{description}</p></div>
      <button type="button" className="model-config-icon ws-settings-close" aria-label={lang === 'en' ? 'Close dialog' : '关闭弹窗'} onClick={close}><X size={16} /></button>
    </header>
    {/* The render prop attaches close to events; it never calls close while rendering. */}
    {/* eslint-disable-next-line react-hooks/refs */}
    {typeof children === 'function' ? children(close) : children}
  </dialog>, document.body);
}

import { useCallback, useEffect, useRef } from 'react';

const highlightClasses = ['ws-ir-locate-highlight', '!bg-amber-500/20', 'ring-2', 'ring-amber-400'];

export default function useIRNavigation(containerRef) {
  const active = useRef(null);
  const timer = useRef(null);
  const frame = useRef(null);
  const clear = useCallback(() => {
    clearTimeout(timer.current);
    cancelAnimationFrame(frame.current);
    active.current?.classList.remove(...highlightClasses);
    active.current = null;
  }, []);
  useEffect(() => clear, [clear]);
  return useCallback(target => {
    clear();
    if (!target) return;
    frame.current = requestAnimationFrame(() => {
      const elements = [...(containerRef.current?.querySelectorAll('[data-ir-target]') || [])];
      const element = elements.find(el => el.dataset.irTarget === target)
        ?? (['trigger_sources', 'data_path_logic'].includes(target) ? elements.find(el => el.dataset.irTarget === 'control_data_flow') : null)
        ?? (target === 'timing_fsm' ? elements.find(el => el.dataset.irTarget === 'timing_fsm_legacy') : null);
      if (!element) return;
      active.current = element;
      element.classList.add(...highlightClasses);
      const container = containerRef.current;
      if (container) {
        const containerRect = container.getBoundingClientRect();
        const elementRect = element.getBoundingClientRect();
        const targetTop = container.scrollTop + (elementRect.top - containerRect.top) - (container.clientHeight - elementRect.height) / 2;
        container.scrollTo({ top: Math.max(0, targetTop), behavior: 'smooth' });
      }
      const focusable = element.querySelector('input, textarea, select');
      if (focusable && typeof focusable.focus === 'function') {
        focusable.focus({ preventScroll: true });
      }
      timer.current = setTimeout(clear, 3200);
    });
  }, [clear, containerRef]);
}

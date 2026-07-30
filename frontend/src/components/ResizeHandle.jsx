import { useEffect, useRef } from 'react';

export default function ResizeHandle({ direction = 'horizontal', onResize }) {
  const ref = useRef(null);
  const onResizeRef = useRef(onResize);
  onResizeRef.current = onResize;

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    let startX = 0, startY = 0;

    const onMouseDown = (e) => {
      e.preventDefault();
      startX = e.clientX;
      startY = e.clientY;

      const onMouseMove = (ev) => {
        const dx = ev.clientX - startX;
        const dy = ev.clientY - startY;
        startX = ev.clientX;
        startY = ev.clientY;
        onResizeRef.current?.(direction === 'horizontal' ? dx : dy);
      };

      const onMouseUp = () => {
        document.removeEventListener('mousemove', onMouseMove);
        document.removeEventListener('mouseup', onMouseUp);
        document.body.style.cursor = '';
        document.body.style.userSelect = '';
      };

      document.body.style.cursor = direction === 'horizontal' ? 'col-resize' : 'row-resize';
      document.body.style.userSelect = 'none';
      document.addEventListener('mousemove', onMouseMove);
      document.addEventListener('mouseup', onMouseUp);
    };

    el.addEventListener('mousedown', onMouseDown);
    return () => el.removeEventListener('mousedown', onMouseDown);
  }, [direction]);

  return (
    <div
      ref={ref}
      className={`shrink-0 bg-transparent ${direction === 'horizontal'
        ? 'w-3 -mx-1 cursor-col-resize hover:bg-accent-blue/40 active:bg-accent-blue/60'
        : 'h-3 -my-1 cursor-row-resize hover:bg-accent-blue/40 active:bg-accent-blue/60'
      } transition-colors rounded-full`}
    />
  );
}

import { useEffect, useId, useRef, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import './GlassSelect.css';

export default function GlassSelect({ id, label, value, options, onChange, disabled = false, className = '' }) {
  const listId = useId();
  const button = useRef(null);
  const menu = useRef(null);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const selected = options.findIndex(option => option.value === value);

  function show() {
    const bounds = button.current.getBoundingClientRect();
    const width = Math.min(Math.max(bounds.width, 144), window.innerWidth - 20);
    const below = window.innerHeight - bounds.bottom;
    const above = below < Math.min(options.length * 36 + 24, 240) && bounds.top > below;
    Object.assign(menu.current.style, {
      left: `${Math.max(10, Math.min(bounds.left, window.innerWidth - width - 10))}px`,
      width: `${width}px`,
      top: above ? 'auto' : `${bounds.bottom + 6}px`,
      bottom: above ? `${window.innerHeight - bounds.top + 6}px` : 'auto',
      maxHeight: `${Math.min(280, (above ? bounds.top : below) - 12)}px`,
    });
    setActive(Math.max(0, selected));
    menu.current.showPopover();
    setOpen(true);
  }

  function close() {
    if (menu.current.matches(':popover-open')) menu.current.hidePopover();
    setOpen(false);
  }

  function choose(index) {
    close();
    onChange(options[index].value);
    button.current?.focus();
  }

  useEffect(() => {
    if (!open) return;
    const hide = event => {
      const popup = menu.current;
      if (popup && !popup.contains(event.target) && popup.matches(':popover-open')) popup.hidePopover();
    };
    window.addEventListener('resize', hide);
    window.addEventListener('scroll', hide, true);
    return () => {
      window.removeEventListener('resize', hide);
      window.removeEventListener('scroll', hide, true);
    };
  }, [open]);

  return <div className={`glass-select ${className}`}>
    <button ref={button} id={id} type="button" className="glass-select-trigger" role="combobox" aria-label={label} aria-haspopup="listbox" aria-expanded={open} aria-controls={listId} aria-activedescendant={open ? `${listId}-${active}` : undefined} disabled={disabled}
      onClick={() => open ? close() : show()} onBlur={close} onKeyDown={event => {
        if (event.key === 'Escape' && open) { event.preventDefault(); event.stopPropagation(); close(); return; }
        if (event.key === 'Tab') { close(); return; }
        if (!['ArrowDown', 'ArrowUp', 'Home', 'End', 'Enter', ' '].includes(event.key)) return;
        event.preventDefault();
        if (!open) { show(); return; }
        if (event.key === 'Enter' || event.key === ' ') { choose(active); return; }
        const next = event.key === 'Home' ? 0 : event.key === 'End' ? options.length - 1 : (active + (event.key === 'ArrowDown' ? 1 : -1) + options.length) % options.length;
        setActive(next);
        menu.current.children[next]?.scrollIntoView({ block: 'nearest' });
      }}><span>{options[selected]?.label}</span><ChevronDown size={14} aria-hidden="true" /></button>
    <div ref={menu} popover="auto" id={listId} role="listbox" aria-label={label} className="glass-select-menu glass-dropdown-surface" onToggle={event => setOpen(event.newState === 'open')}>
      {options.map((option, index) => <div key={option.value} id={`${listId}-${index}`} role="option" aria-selected={index === selected} className={index === active ? 'is-highlighted' : ''} onMouseDown={event => event.preventDefault()} onClick={() => choose(index)}>
        <span>{option.label}</span>{index === selected && <Check size={15} aria-hidden="true" />}
      </div>)}
    </div>
  </div>;
}

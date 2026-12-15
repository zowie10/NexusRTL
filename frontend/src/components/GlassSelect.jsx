import { useEffect, useId, useRef, useState } from 'react';
import { Select, SelectContent, SelectItem, SelectList, SelectTrigger, SelectValue } from '@ui-sdk/react/select';
import { Check, ChevronDown } from 'lucide-react';
import { GlassPopupAnchor, GlassPopupSurface, useGlassPopup } from './liquid-glass/glass-popup';
import './GlassSelect.css';

function PlainSelect({ id, label, value, options, onChange, disabled = false, className = '' }) {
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
    if (menu.current?.matches(':popover-open')) menu.current.hidePopover();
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

  return (
    <div className={`glass-select ${className}`}>
      <button
        ref={button}
        id={id}
        type="button"
        className="glass-select-trigger"
        role="combobox"
        aria-label={label}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        aria-activedescendant={open ? `${listId}-${active}` : undefined}
        disabled={disabled}
        onClick={() => (open ? close() : show())}
        onBlur={close}
        onKeyDown={event => {
          if (event.key === 'Escape' && open) { event.preventDefault(); event.stopPropagation(); close(); return; }
          if (event.key === 'Tab') { close(); return; }
          if (!['ArrowDown', 'ArrowUp', 'Home', 'End', 'Enter', ' '].includes(event.key)) return;
          event.preventDefault();
          if (!open) { show(); return; }
          if (event.key === 'Enter' || event.key === ' ') { choose(active); return; }
          const next = event.key === 'Home' ? 0 : event.key === 'End' ? options.length - 1 : (active + (event.key === 'ArrowDown' ? 1 : -1) + options.length) % options.length;
          setActive(next);
          menu.current.children[next]?.scrollIntoView({ block: 'nearest' });
        }}
      >
        <span>{options[selected]?.label}</span>
        <ChevronDown size={14} aria-hidden="true" />
      </button>
      <div
        ref={menu}
        popover="auto"
        id={listId}
        role="listbox"
        aria-label={label}
        className="glass-select-menu glass-dropdown-surface"
        onToggle={event => setOpen(event.newState === 'open')}
      >
        {options.map((option, index) => (
          <div
            key={option.value}
            id={`${listId}-${index}`}
            role="option"
            aria-selected={index === selected}
            className={index === active ? 'is-highlighted' : ''}
            onMouseDown={event => event.preventDefault()}
            onClick={() => choose(index)}
          >
            <span>{option.label}</span>
            {index === selected && <Check size={15} aria-hidden="true" />}
          </div>
        ))}
      </div>
    </div>
  );
}

function LiquidSelect({ id, label, value, options, onChange, disabled = false, className = '', tempo = 'default' }) {
  const popup = useGlassPopup({ matchWidth: false, tempo });
  const selected = options.find(option => option.value === value);

  return (
    <div className={`inline-flex ${className}`}>
      <Select
        value={value}
        onValueChange={next => {
          if (next != null && next !== value) onChange?.(next);
        }}
        disabled={disabled}
      >
        <SelectTrigger
          id={id}
          aria-label={label}
          data-glass-host=""
          className="inline-flex h-8 cursor-pointer items-center justify-between gap-1.5 rounded-full border border-black/10 bg-white/70 px-3 text-[12.5px] font-medium text-neutral-900 outline-none select-none focus-visible:ring-2 focus-visible:ring-[#3291FF] disabled:cursor-not-allowed disabled:opacity-40 dark:border-white/15 dark:bg-white/10 dark:text-white data-[glass-tone=dark]:text-white data-[glass-tone=light]:text-neutral-900"
        >
          <GlassPopupAnchor popup={popup} />
          <span className="truncate"><SelectValue>{selected?.label}</SelectValue></span>
          <ChevronDown size={13.5} className="shrink-0 opacity-60" aria-hidden="true" />
        </SelectTrigger>
        <SelectContent
          data-glass-popup=""
          data-glass-skip=""
          sideOffset={12}
          align="center"
          className="min-w-[156px] rounded-3xl p-1.5 text-[13.5px] text-neutral-900 outline-none dark:text-white data-[glass-tone=dark]:text-white data-[glass-tone=light]:text-neutral-900"
        >
          <GlassPopupSurface popup={popup} />
          <SelectList className="max-h-72 overflow-y-auto rounded-[18px] outline-none">
            {options.map((option, index) => (
              <SelectItem
                key={option.value}
                value={option.value}
                disabled={option.disabled}
                style={{ '--glass-i': index }}
                className="relative flex h-9 cursor-pointer items-center justify-between gap-3 rounded-2xl px-3 font-medium whitespace-nowrap outline-none select-none data-[disabled]:cursor-not-allowed data-[disabled]:opacity-40 data-[highlighted]:bg-black/[0.08] data-[selected]:font-semibold dark:data-[highlighted]:bg-white/[0.12]"
              >
                <span>{option.label}</span>
                {option.value === value && <Check size={14} className="shrink-0 text-blue-500" aria-hidden="true" />}
              </SelectItem>
            ))}
          </SelectList>
        </SelectContent>
      </Select>
    </div>
  );
}

export default function GlassSelect({ plain = false, ...props }) {
  return plain ? <PlainSelect {...props} /> : <LiquidSelect {...props} />;
}

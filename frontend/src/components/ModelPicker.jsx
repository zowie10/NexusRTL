import { useId, useRef, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';

/** Explicit combobox: opening always shows all models, typing filters them. */
export default function ModelPicker({ id, value, onChange, models, placeholder, describedBy, copy, disabled }) {
  const listId = useId();
  const inputRef = useRef(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(-1);
  const filtered = models.filter(model => model.toLowerCase().includes(query.toLowerCase()));
  const activeIndex = active < filtered.length ? active : -1;

  function select(model) {
    if (disabled) return;
    onChange(model);
    setOpen(false);
    setQuery('');
    setActive(-1);
    inputRef.current?.focus();
  }

  function move(index) {
    setActive(index);
    document.getElementById(`${listId}-${index}`)?.scrollIntoView({ block: 'nearest' });
  }

  return <div className="model-config-picker" onBlur={e => {
    if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false);
  }}>
    <div className="model-config-picker-input">
      <input ref={inputRef} id={id} role="combobox" aria-autocomplete="list" aria-expanded={open}
        aria-controls={open ? listId : undefined} aria-activedescendant={open && activeIndex >= 0 ? `${listId}-${activeIndex}` : undefined}
        aria-describedby={describedBy} value={value} placeholder={placeholder} required disabled={disabled} autoComplete="off" spellCheck={false}
        onChange={e => { onChange(e.target.value); setQuery(e.target.value); setOpen(true); setActive(-1); }}
        onKeyDown={e => {
          if (e.nativeEvent.isComposing) return;
          if (e.key === 'Escape' && open) { e.preventDefault(); e.stopPropagation(); setOpen(false); }
          if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault();
            if (!open) { setQuery(''); setOpen(true); setActive(-1); }
            else if (filtered.length) move(e.key === 'ArrowDown' ? (activeIndex + 1) % filtered.length : (activeIndex <= 0 ? filtered.length - 1 : activeIndex - 1));
          }
          if (e.key === 'Enter' && open) {
            e.preventDefault();
            if (activeIndex >= 0) select(filtered[activeIndex]);
            else setOpen(false);
          }
          if (e.key === 'Tab') setOpen(false);
        }} />
      <button type="button" disabled={disabled} className="model-config-icon" aria-label={open ? copy.collapseModels : copy.expandModels}
        aria-expanded={open} aria-controls={open ? listId : undefined}
        onMouseDown={e => e.preventDefault()} onClick={() => {
          setQuery(''); setActive(-1); setOpen(!open); inputRef.current?.focus();
        }}><ChevronDown size={17} className={open ? 'is-open' : ''} /></button>
    </div>
    {open && !disabled && <div className="model-config-options glass-dropdown-surface">
      <div id={listId} role="listbox" aria-label={copy.availableModels}>
        {filtered.map((model, index) => <div id={`${listId}-${index}`} key={model} role="option"
          aria-selected={model === value} className={index === activeIndex ? 'is-active' : ''}
          onMouseDown={e => e.preventDefault()} onClick={() => select(model)}>
          <span>{model}</span>{model === value && <Check size={14} aria-hidden="true" />}
        </div>)}
      </div>
      {!filtered.length && <p role="status">{models.length ? copy.noMatch : copy.noOptions}</p>}
    </div>}
  </div>;
}

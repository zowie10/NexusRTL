import { useState, useRef, useEffect, useId } from 'react';
import { Check, ChevronDown, Plus } from 'lucide-react';
import { useNexus } from '../context/NexusContext';
import './ProviderModelPicker.css';

export default function ProviderModelPicker({ onConfigure, onSelect, disabled = false, designFlow = false, selectedProviderId = null, selectedModel = null, standalone = false, lang }) {
  const { providers, activeProviderId, selectProviderModel, state } = useNexus();
  const [open, setOpen] = useState(false);
  const [menuPosition, setMenuPosition] = useState({});
  const root = useRef(null);
  const id = useId();
  const zh = lang ? lang !== 'en' : localStorage.getItem('nexus_lang') !== 'en';
  const locked = designFlow ? state.workspaceUI?.designModel : null;
  const shownProviderId = locked?.providerId || (standalone ? (selectedProviderId || activeProviderId) : activeProviderId);
  const shownModel = locked?.model || (standalone ? (selectedModel || state.llmModelName) : state.llmModelName);
  const active = providers.find(provider => provider.id === shownProviderId);
  const hasModel = Boolean(active?.apiUrl && active?.apiKey && active?.models.includes(shownModel));
  const selectionDisabled = disabled || Boolean(locked);
  useEffect(() => {
    if (!open) return;
    const dismiss = event => { if (!root.current?.contains(event.target)) setOpen(false); };
    document.addEventListener('pointerdown', dismiss);
    return () => document.removeEventListener('pointerdown', dismiss);
  }, [open]);
  return <div className="provider-model-picker" ref={root} onKeyDown={event => {
    if (event.key === 'Escape') { setOpen(false); root.current?.querySelector('button')?.focus(); }
  }}>
    <button type="button" className="provider-model-trigger" aria-label={zh ? '选择供应商与模型' : 'Select provider and model'} aria-expanded={open} aria-controls={id} onClick={() => {
      const bounds = root.current.getBoundingClientRect();
      const width = Math.min(300, window.innerWidth - 48);
      const left = Math.max(12, Math.min(bounds.right - width, window.innerWidth - width - 12));
      setMenuPosition({ width, right: bounds.right - left - width });
      setOpen(value => !value);
    }}>
      <span>{hasModel ? `${active.name} · ${shownModel}` : zh ? '未配置模型' : 'No model configured'}</span><ChevronDown size={13} />
    </button>
    {open && <div className="provider-model-menu glass-dropdown-surface" style={menuPosition} id={id} aria-label={zh ? '供应商与模型' : 'Providers and models'}>
      <div className="provider-model-groups">
        {providers.map(provider => <section key={provider.id} aria-label={provider.name}>
          <h4>{provider.name}</h4>
          {provider.models.map(model => <button type="button" key={model} disabled={selectionDisabled || !provider.apiUrl || !provider.apiKey} aria-pressed={shownProviderId === provider.id && shownModel === model} onClick={() => {
            if (!standalone) selectProviderModel(provider.id, model);
            setOpen(false);
            onSelect?.(provider.id, model);
          }}><span>{model}</span>{shownProviderId === provider.id && shownModel === model && <Check size={13} />}</button>)}
        </section>)}
        {!providers.length && <p>{zh ? '尚未配置供应商' : 'No providers configured'}</p>}
      </div>
      <button type="button" className="provider-model-configure" onClick={() => { setOpen(false); onConfigure?.(); }}><Plus size={14} />{zh ? '添加 / 管理供应商' : 'Add / manage providers'}</button>
    </div>}
  </div>;
}

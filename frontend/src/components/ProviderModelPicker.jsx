import { Check, ChevronDown, Plus } from 'lucide-react';
import { useNexus } from '../context/NexusContext';
import {
  GlassDropdownMenu,
  GlassDropdownMenuContent,
  GlassDropdownMenuItem,
  GlassDropdownMenuSeparator,
  GlassDropdownMenuTrigger,
} from './liquid-glass/glass-dropdown-menu';

export default function ProviderModelPicker({
  onConfigure,
  onSelect,
  disabled = false,
  designFlow = false,
  selectedProviderId = null,
  selectedModel = null,
  standalone = false,
  lang,
}) {
  const { providers, activeProviderId, selectProviderModel, state } = useNexus();
  const zh = lang ? lang !== 'en' : localStorage.getItem('nexus_lang') !== 'en';
  const locked = designFlow ? state.workspaceUI?.designModel : null;
  const shownProviderId = locked?.providerId || (standalone ? (selectedProviderId || activeProviderId) : activeProviderId);
  const shownModel = locked?.model || (standalone ? (selectedModel || state.llmModelName) : state.llmModelName);
  const active = providers.find(provider => provider.id === shownProviderId);
  const hasModel = Boolean(active?.apiUrl && active?.apiKey && active?.models.includes(shownModel));
  const selectionDisabled = disabled || Boolean(locked);

  return (
    <div className="inline-flex min-w-0">
      <GlassDropdownMenu>
        <GlassDropdownMenuTrigger
          className="!h-8 !px-3 !text-[12.5px] !font-medium !gap-1.5 max-w-full"
          aria-label={zh ? '选择供应商与模型' : 'Select provider and model'}
        >
          <span className="max-w-[156px] truncate">
            {hasModel ? `${active.name} · ${shownModel}` : zh ? '未配置模型' : 'No model configured'}
          </span>
          <ChevronDown size={13} className="shrink-0 opacity-60" />
        </GlassDropdownMenuTrigger>
        <GlassDropdownMenuContent
          align="center"
          sideOffset={12}
          className="min-w-[230px] max-w-[300px]"
          aria-label={zh ? '供应商与模型' : 'Providers and models'}
        >
          {providers.flatMap((provider, pIdx) => {
            const items = [];
            if (pIdx > 0) items.push(<GlassDropdownMenuSeparator key={`sep-${provider.id}`} />);
            items.push(
              <div
                key={`hdr-${provider.id}`}
                data-glass-item=""
                className="px-3.5 pt-1.5 pb-1 text-[11px] font-semibold tracking-wide text-slate-500 dark:text-slate-400 select-none"
              >
                {provider.name}
              </div>
            );
            for (const model of provider.models) {
              const isSelected = shownProviderId === provider.id && shownModel === model;
              items.push(
                <GlassDropdownMenuItem
                  key={`${provider.id}::${model}`}
                  disabled={selectionDisabled || !provider.apiUrl || !provider.apiKey}
                  className="justify-between"
                  onSelect={() => {
                    if (!standalone) selectProviderModel(provider.id, model);
                    onSelect?.(provider.id, model);
                  }}
                >
                  <span className="truncate">{model}</span>
                  {isSelected && <Check size={14} className="shrink-0 text-blue-500" />}
                </GlassDropdownMenuItem>
              );
            }
            return items;
          })}
          {!providers.length && (
            <div data-glass-item="" className="px-3.5 py-2 text-xs text-slate-500 dark:text-slate-400">
              {zh ? '尚未配置供应商' : 'No providers configured'}
            </div>
          )}
          <GlassDropdownMenuSeparator />
          <GlassDropdownMenuItem
            className="text-blue-600 dark:text-blue-400"
            onSelect={() => onConfigure?.()}
          >
            <Plus size={14} />
            <span>{zh ? '添加 / 管理供应商' : 'Add / manage providers'}</span>
          </GlassDropdownMenuItem>
        </GlassDropdownMenuContent>
      </GlassDropdownMenu>
    </div>
  );
}

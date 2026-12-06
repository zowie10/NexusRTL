import { useId } from 'react';
import { FolderOpen, Search, X } from 'lucide-react';
import GlassModal from './GlassModal';
import { workspaceCopy, localizeSessionName } from './workspaceCopy.js';

export default function ProjectSearchModal({ projects, query, onQueryChange, onClose, onSelect, lang = 'zh' }) {
  const copy = workspaceCopy(lang);
  const id = useId();
  const needle = query.trim().toLowerCase();
  const results = projects.filter(p => {
    const localized = localizeSessionName(p.name, lang);
    return p.name.toLowerCase().includes(needle) || localized.toLowerCase().includes(needle);
  });
  return <GlassModal lang={lang} title={copy('搜索项目', 'Search projects')} description={copy('按名称查找当前工作区中的项目。', 'Find projects in this workspace by name.')} onClose={onClose}>
    {close => <>
      <div className="glass-modal-content">
        <div className="model-config-field">
          <label htmlFor={id}>{copy('项目名称', 'Project name')}</label>
          <div className="glass-modal-search">
            <Search size={16} aria-hidden="true" />
            <input id={id} value={query} onChange={e => onQueryChange(e.target.value)} placeholder={copy('输入项目名称…', 'Enter project name…')} autoComplete="off" />
            {query && <button type="button" className="model-config-icon" aria-label={copy('清空搜索', 'Clear search')} onClick={() => onQueryChange('')}><X size={16} /></button>}
          </div>
        </div>
        <p className="glass-modal-count" role="status">{copy(`${results.length} 个项目`, `${results.length} ${results.length === 1 ? 'project' : 'projects'}`)}</p>
        {results.length ? <ul className="glass-modal-results">{results.map(p => <li key={p.sessionId || `${p.path}-${p.name}`}>
          <button type="button" className="glass-modal-result" onClick={() => { onSelect(p); close(); }}>
            <FolderOpen size={19} aria-hidden="true" /><span><strong>{localizeSessionName(p.name, lang)}</strong><small>{p.path}</small></span>
          </button>
        </li>)}</ul> : <div className="glass-modal-empty">
          <FolderOpen size={28} aria-hidden="true" />
          <strong>{projects.length ? copy('未找到匹配项目', 'No matching projects') : copy('还没有项目', 'No projects yet')}</strong>
          <p>{projects.length ? copy('试试其他名称，或清空搜索查看全部项目。', 'Try another name, or clear the search to view all projects.') : copy('创建第一个项目后，就可以在这里快速查找。', 'Create your first project to search it here.')}</p>
        </div>}
      </div>
      <footer className="model-config-footer"><div className="model-config-actions">
        <button type="button" className="model-config-cancel" onClick={close}>{copy('关闭', 'Close')}</button>
      </div></footer>
    </>}
  </GlassModal>;
}

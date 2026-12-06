import { useId, useState } from 'react';
import { FolderOpen } from 'lucide-react';
import GlassModal from './GlassModal';
import { createLocalProject } from '../data/localProjects';
import { workspaceCopy, localizeWorkspaceStatus } from './workspaceCopy.js';

export default function ProjectModal({ onClose, onCreate, onTemporary, lang = 'zh' }) {
  const copy = workspaceCopy(lang);
  const id = useId();
  const [name, setName] = useState('');
  const [directory, setDirectory] = useState(null);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState('');
  const validName = /^[a-zA-Z0-9_-]+$/.test(name.trim());
  const fullPath = directory ? `${directory.name}/${name.trim()}` : '';
  async function browse() {
    if (!window.showDirectoryPicker) { setError(copy('此浏览器不支持文件夹保存，请用 Chrome 或 Edge 打开本地应用后重试。', 'This browser does not support folder access. Open the app in Chrome or Edge and try again.')); return; }
    try {
      const dir = await window.showDirectoryPicker({ mode: 'readwrite', id: 'nexusrtl-projects' });
      setDirectory(dir);
      setError('');
    } catch (error) {
      if (error.name !== 'AbortError') setError(copy('无法访问该文件夹，请重新选择并允许读写。', 'Unable to access this folder. Choose it again and allow read/write access.'));
    }
  }
  return <GlassModal lang={lang} title={copy('新建项目', 'New project')} description={copy('可创建浏览器文件夹项目，也可直接开始临时会话。', 'Create a local folder project or start a temporary session.')} onClose={onClose}>
    {close => <form onSubmit={async e => {
      e.preventDefault();
      if (creating) return;
      setCreating(true);
      setError('');
      try {
        const project = await createLocalProject(directory, name.trim());
        if (await onCreate?.(project) !== false) close();
      } catch (error) { setError(error.name === 'NotAllowedError' ? copy('没有文件夹写入权限，请重新浏览并授权。', 'Write permission denied. Browse again and grant folder access.') : localizeWorkspaceStatus(error.message, lang)); }
      finally { setCreating(false); }
    }}>
      <div className="glass-modal-content">
        <div className="model-config-field">
          <label htmlFor={`${id}-name`}>{copy('项目名称', 'Project name')}</label>
          <input id={`${id}-name`} required value={name} onChange={e => { setName(e.target.value); setError(''); }}
            placeholder={copy('例如：alu_16bit', 'e.g. alu_16bit')} autoComplete="off" pattern="[a-zA-Z0-9_\-]+" aria-describedby={`${id}-name-hint`} />
          <p id={`${id}-name-hint`}>{copy('使用字母、数字、下划线或连字符。', 'Use letters, numbers, underscores, or hyphens.')}</p>
        </div>
        <div className="model-config-field">
          <label htmlFor={`${id}-path`}>{copy('保存位置', 'Save location')}</label>
          <div className="glass-modal-path">
            <input id={`${id}-path`} readOnly value={directory?.name || ''} placeholder={copy('点击浏览，选择保存文件夹', 'Click Browse to choose a folder')} />
            <button type="button" disabled={creating} className="glass-modal-secondary" onClick={browse}><FolderOpen size={14} /><span>{copy('浏览…', 'Browse…')}</span></button>
          </div>
          {directory && <p>{copy('已选中保存文件夹，无需手动填写路径。', 'Folder selected. No manual path needed.')}</p>}
          {validName && directory && <div className="glass-modal-preview">{copy('将在所选文件夹内创建', 'Will be created inside the selected folder')}<strong>{fullPath}</strong><p>{copy('包含 src、ir、tb 文件夹和项目配置文件。', 'Includes src, ir, tb folders and project config.')}</p></div>}
        </div>
        {error && <p className="model-config-error" role="alert">{error}</p>}
      </div>
      <footer className="model-config-footer glass-modal-footer-split">
        {onTemporary ? <button type="button" className="glass-modal-link-btn" disabled={creating} onClick={async () => { if (await onTemporary() !== false) close(); }}>{copy('仅开始临时会话', 'Start temporary session')}</button> : <span />}
        <div className="model-config-actions">
          <button type="button" className="model-config-cancel" onClick={close}>{copy('取消', 'Cancel')}</button>
          <button type="submit" className="model-config-save" disabled={creating || !validName || !directory}>{creating ? copy('正在创建…', 'Creating…') : copy('创建项目', 'Create project')}</button>
        </div>
      </footer>
    </form>}
  </GlassModal>;
}

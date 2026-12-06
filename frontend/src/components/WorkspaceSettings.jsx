import { useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Home, Settings, X, SlidersHorizontal, Palette, Cpu, Bell, Volume2, FolderOpen, Check, Sun, Moon, Monitor, ChevronUp, Trash2, RotateCcw, MessageSquare } from 'lucide-react';
import { SettingsModelsPane } from './AuthModal';
import GlassSelect from './GlassSelect';
import { useNexus } from '../context/NexusContext';
import { formatRelativeTime, sessionConversationTitle, sessionUsedAt } from '../data/designSessions';
import { storageRequest } from '../data/sessionStorage';
import { loadNotificationPrefs, saveNotificationPrefs, requestDesktopNotificationPermission, playCompletionChime } from '../data/notifications';
import './GlassModal.css';
import './WorkspaceNavigation.css';

function StorageSettings({ zh, apiUrl, storageConfig, storageError, onStorageChange }) {
  const id = useId();
  const [draft, setDraft] = useState(null);
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState('');
  const path = draft ?? storageConfig?.root ?? '';

  async function browse() {
    setBusy('browse');
    setError('');
    try {
      const result = await storageRequest(apiUrl, '/pick-directory', undefined, 'POST');
      if (result.path) setDraft(result.path);
    } catch (failure) {
      setError(failure.message === 'Failed to fetch'
        ? (zh ? '无法连接后端，请手动输入路径。' : 'Cannot reach the backend. Enter the path manually.')
        : failure.message);
    } finally {
      setBusy(null);
    }
  }

  async function save(event) {
    event.preventDefault();
    setBusy('save');
    setError('');
    try {
      onStorageChange(await storageRequest(apiUrl, '/config', { root: path.trim() }, 'PUT'));
      setDraft(null);
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(null);
    }
  }

  return <form className="ws-settings-card workspace-storage-settings model-config-field" onSubmit={save}>
    <div className="ws-settings-card-head">
      <label htmlFor={id}>{zh ? '默认保存位置' : 'Default save location'}</label>
      <p id={`${id}-hint`}>{zh ? '请输入运行后端的电脑或服务器上的绝对路径。Docker 环境中请使用容器内路径。' : 'Enter the absolute path on the machine running the backend. For Docker, use a path inside the container.'}</p>
    </div>
    <div className="glass-modal-path">
      <input id={id} value={path} onChange={event => setDraft(event.target.value)} required disabled={busy === 'save'} aria-describedby={`${id}-hint`} />
      <button type="button" className="glass-modal-secondary ws-settings-browse" disabled={Boolean(busy)} onClick={browse}>
        <FolderOpen size={14} />
        <span>{busy === 'browse' ? (zh ? '选择中…' : 'Selecting…') : (zh ? '浏览…' : 'Browse…')}</span>
      </button>
    </div>
    {(error || storageError) && <p className="model-config-error" role="alert">{error || storageError}</p>}
    <div className="ws-settings-card-actions">
      <button type="submit" className="ws-settings-save-btn" disabled={Boolean(busy) || !path.trim() || path.trim() === storageConfig?.root}>{busy === 'save' ? (zh ? '保存中…' : 'Saving…') : (zh ? '保存位置' : 'Save location')}</button>
    </div>
  </form>;
}

function NotificationSettings({ zh }) {
  const [prefs, setPrefs] = useState(() => loadNotificationPrefs());
  const [permission, setPermission] = useState(() => (typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'unsupported'));

  const update = patch => {
    setPrefs(saveNotificationPrefs(patch));
  };

  async function toggleDesktop() {
    const next = !prefs.desktopEnabled;
    if (next) {
      const result = await requestDesktopNotificationPermission();
      setPermission(result);
    }
    update({ desktopEnabled: next });
  }

  const volumePercent = Math.round(prefs.volume * 100);

  return <div className="ws-settings-pane">
    <div>
      <h3>{zh ? '通知设置' : 'Notifications'}</h3>
      <p className="ws-settings-hint">{zh ? '管理您的后台完成弹窗与提示音偏好设置。' : 'Manage background system alerts and completion chime preferences.'}</p>
    </div>

    <div className="ws-settings-group-label">{zh ? '通用' : 'General'}</div>
    <div className="ws-settings-card">
      <div className="workspace-settings-section">
        <div>
          <label htmlFor="ws-notify-desktop">{zh ? '启用后台系统通知' : 'Enable desktop notifications'}</label>
          <p className="ws-settings-hint">
            {zh ? '当您在后台切换窗口、任务完成或异常时弹出系统通知。' : 'Show a system notification when a task finishes while in the background.'}
          </p>
          {prefs.desktopEnabled && permission === 'denied' && (
            <p className="ws-settings-warn">{zh ? '浏览器已拦截通知权限，请在浏览器地址栏设置中允许通知。' : 'Notifications are blocked by the browser. Allow them in site settings.'}</p>
          )}
          {prefs.desktopEnabled && permission === 'default' && (
            <button type="button" className="ws-settings-perm-btn" onClick={async () => setPermission(await requestDesktopNotificationPermission())}>
              {zh ? '点击授权浏览器通知' : 'Grant browser permission'}
            </button>
          )}
        </div>
        <button id="ws-notify-desktop" type="button" role="switch" aria-checked={prefs.desktopEnabled} onClick={toggleDesktop} className={`ws-switch ${prefs.desktopEnabled ? 'is-on' : ''}`}>
          <span className="ws-switch-thumb" />
        </button>
      </div>
    </div>

    <div className="ws-settings-group-label">{zh ? '声音' : 'Sound'}</div>
    <div className="ws-settings-card ws-settings-card-stack">
      <div className="workspace-settings-section">
        <div>
          <label htmlFor="ws-notify-sound">{zh ? '启用完成提示音' : 'Enable completion sound'}</label>
          <p className="ws-settings-hint">{zh ? '当生成、检查或仿真完成时播放轻柔提示音。' : 'Play a gentle chime when generation, check, or simulation completes.'}</p>
        </div>
        <button id="ws-notify-sound" type="button" role="switch" aria-checked={prefs.soundEnabled} onClick={() => update({ soundEnabled: !prefs.soundEnabled })} className={`ws-switch ${prefs.soundEnabled ? 'is-on' : ''}`}>
          <span className="ws-switch-thumb" />
        </button>
      </div>

      <div className="ws-settings-divider" />

      <div className="workspace-settings-section">
        <div>
          <label htmlFor="ws-notify-volume">{zh ? '音量' : 'Volume'}</label>
          <p className="ws-settings-hint">{zh ? '设置完成提示音的音量大小。' : 'Adjust the completion chime volume.'}</p>
        </div>
        <div className="ws-volume-control">
          <input id="ws-notify-volume" type="range" min="0" max="100" step="5" value={volumePercent}
            disabled={!prefs.soundEnabled}
            onChange={e => update({ volume: Number(e.target.value) / 100 })}
            className="ws-volume-slider" />
          <span className="ws-volume-value">{volumePercent}%</span>
          <button type="button" className="ws-volume-preview" disabled={!prefs.soundEnabled || volumePercent === 0}
            onClick={() => playCompletionChime(prefs.volume, 'complete')} title={zh ? '试听提示音' : 'Preview sound'}>
            <Volume2 size={13} /><span>{zh ? '试听' : 'Test'}</span>
          </button>
        </div>
      </div>
    </div>
  </div>;
}

function RecentlyDeletedPane({ zh, lang, onClose }) {
  const { sessions, updateSessions, purgeSessions, switchSession } = useNexus();
  const [busyId, setBusyId] = useState(null);
  const [confirmClear, setConfirmClear] = useState(false);

  const deletedRows = [...sessions]
    .filter(row => row.hidden)
    .sort((a, b) => (b.deletedAt || sessionUsedAt(b)) - (a.deletedAt || sessionUsedAt(a)));

  async function restoreOne(target, openAfter = false) {
    if (busyId) return;
    setBusyId(target.sessionId);
    setConfirmClear(false);
    try {
      const restored = { ...target, hidden: false, deletedAt: undefined };
      const ok = await updateSessions(sessions.map(row => row.sessionId === target.sessionId ? restored : row));
      if (ok && openAfter) {
        await switchSession(restored, { acknowledge: true });
        onClose?.();
      }
    } finally {
      setBusyId(null);
    }
  }

  async function restoreAll() {
    if (busyId || !deletedRows.length) return;
    setBusyId('__all');
    setConfirmClear(false);
    try {
      await updateSessions(sessions.map(row => row.hidden ? { ...row, hidden: false, deletedAt: undefined } : row));
    } finally {
      setBusyId(null);
    }
  }

  async function purgeOne(target) {
    if (busyId) return;
    setBusyId(target.sessionId);
    setConfirmClear(false);
    try {
      await purgeSessions([target.sessionId]);
    } finally {
      setBusyId(null);
    }
  }

  async function clearAll() {
    if (busyId || !deletedRows.length) return;
    if (!confirmClear) {
      setConfirmClear(true);
      return;
    }
    setBusyId('__clear');
    try {
      await purgeSessions(deletedRows.map(row => row.sessionId));
      setConfirmClear(false);
    } finally {
      setBusyId(null);
    }
  }

  return <div className="ws-settings-pane">
    <div className="ws-trash-header">
      <div>
        <h3>{zh ? '最近删除' : 'Recently deleted'}</h3>
        <p className="ws-settings-hint">
          {zh ? '这里暂存了从侧边栏移除的对话记录，可随时一键恢复；彻底删除仅清理本地浏览器记录，不影响磁盘代码文件。' : 'Conversations removed from the sidebar are kept here so you can restore them anytime. Permanent deletion only clears local browser history.'}
        </p>
      </div>
      {deletedRows.length > 0 && (
        <div className="ws-trash-toolbar">
          <button type="button" className="ws-trash-btn" disabled={Boolean(busyId)} onClick={restoreAll}>
            <RotateCcw size={13} />
            <span>{zh ? '全部恢复' : 'Restore all'}</span>
          </button>
          <button
            type="button"
            className={`ws-trash-btn is-danger ${confirmClear ? 'is-confirming' : ''}`}
            disabled={Boolean(busyId)}
            onClick={clearAll}
            onBlur={() => setConfirmClear(false)}
          >
            <Trash2 size={13} />
            <span>{confirmClear ? (zh ? '确认清空？' : 'Confirm empty?') : (zh ? '清空全部' : 'Empty all')}</span>
          </button>
        </div>
      )}
    </div>

    {deletedRows.length === 0 ? (
      <div className="ws-settings-card ws-trash-empty">
        <span className="ws-trash-empty-icon"><Trash2 size={20} /></span>
        <strong>{zh ? '暂无最近删除的对话' : 'No recently deleted conversations'}</strong>
        <p>{zh ? '从左侧边栏移除的对话或项目记录会保留在这里，方便误删后快速找回。' : 'Conversations removed from the sidebar will appear here for quick recovery.'}</p>
      </div>
    ) : (
      <div className="ws-trash-list">
        {deletedRows.map(row => {
          const title = sessionConversationTitle(row, lang);
          const timeText = formatRelativeTime(row.deletedAt || sessionUsedAt(row), lang);
          const isRowBusy = busyId === row.sessionId || busyId === '__all' || busyId === '__clear';
          return (
            <div className="ws-trash-item" key={row.sessionId}>
              <span className={`ws-trash-item-icon ${row.project ? 'is-project' : ''}`}>
                {row.project ? <FolderOpen size={15} /> : <MessageSquare size={15} />}
              </span>
              <div className="ws-trash-item-body">
                <div className="ws-trash-item-title" title={title}>{title}</div>
                <div className="ws-trash-item-meta">
                  <span>{row.project ? row.project.name : (zh ? '临时对话' : 'Temporary')}</span>
                  {timeText && <>
                    <span className="ws-trash-dot">·</span>
                    <span>{row.deletedAt ? (zh ? `${timeText}删除` : `Deleted ${timeText}`) : (zh ? `最后使用 ${timeText}` : `Used ${timeText}`)}</span>
                  </>}
                </div>
              </div>
              <div className="ws-trash-item-actions">
                <button
                  type="button"
                  className="ws-trash-restore-btn"
                  disabled={isRowBusy}
                  onClick={() => void restoreOne(row, true)}
                  title={zh ? '恢复到侧边栏并打开' : 'Restore and open'}
                >
                  <RotateCcw size={13} />
                  <span>{zh ? '恢复' : 'Restore'}</span>
                </button>
                <button
                  type="button"
                  className="ws-trash-purge-btn"
                  disabled={isRowBusy}
                  aria-label={zh ? `彻底删除 ${title}` : `Permanently delete ${title}`}
                  title={zh ? '彻底删除此记录' : 'Delete permanently'}
                  onClick={() => void purgeOne(row)}
                >
                  <Trash2 size={13.5} />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    )}
  </div>;
}

export function SettingsModal({ initialTab = 'general', lang, onLanguage, theme, onTheme, onClose, ...storage }) {
  const id = useId();
  const dialog = useRef(null);
  const [tab, setTab] = useState(initialTab);
  const { sessions } = useNexus();
  const deletedCount = sessions.filter(row => row.hidden).length;
  const zh = lang === 'zh';
  const navItems = [
    { id: 'general', label: zh ? '常规' : 'General', Icon: SlidersHorizontal },
    { id: 'appearance', label: zh ? '外观' : 'Appearance', Icon: Palette },
    { id: 'notifications', label: zh ? '通知' : 'Notifications', Icon: Bell },
    { id: 'models', label: zh ? '模型与供应商' : 'Models & providers', Icon: Cpu },
    { id: 'trash', label: zh ? '最近删除' : 'Recently deleted', Icon: Trash2, badge: deletedCount },
  ];
  const labels = Object.fromEntries(navItems.map(item => [item.id, item.label]));
  const themeCards = [
    { value: 'light', label: zh ? '浅色' : 'Light', desc: zh ? '通透明亮' : 'Bright & crisp', Icon: Sun },
    { value: 'dark', label: zh ? '深色' : 'Dark', desc: zh ? '沉浸护眼' : 'Focused dark', Icon: Moon },
    { value: 'system', label: zh ? '跟随系统' : 'System', desc: zh ? '自动适配' : 'Match OS', Icon: Monitor },
  ];

  useLayoutEffect(() => {
    const element = dialog.current;
    const previousOverflow = document.body.style.overflow;
    element.showModal();
    element.focus({ preventScroll: true });
    document.body.style.overflow = 'hidden';
    return () => {
      element.close();
      document.body.style.overflow = previousOverflow;
    };
  }, []);

  return createPortal(<dialog ref={dialog} tabIndex={-1} className="model-config workspace-settings-modal" aria-labelledby={`${id}-title`}
    onCancel={event => { event.preventDefault(); onClose(); }}
    onClick={event => { if (event.target === dialog.current) onClose(); }}>
    <header className="model-config-header ws-settings-header">
      <h2 id={`${id}-title`}>{zh ? '设置' : 'Settings'}</h2>
      <button type="button" className="model-config-icon ws-settings-close" onClick={onClose} aria-label={zh ? '关闭设置' : 'Close settings'}><X size={16} /></button>
    </header>
    <div className="workspace-settings-layout">
      <nav className="workspace-settings-nav" aria-label={zh ? '设置分类' : 'Settings sections'}>
        {navItems.map(({ id: item, label, Icon, badge }) => (
          <button key={item} type="button" aria-current={tab === item ? 'true' : undefined} onClick={() => setTab(item)}>
            <span className="ws-settings-nav-icon"><Icon size={14} /></span>
            <span className="ws-settings-nav-label">{label}</span>
            {badge > 0 && <span className="ws-settings-nav-badge">{badge}</span>}
          </button>
        ))}
      </nav>
      <section className="workspace-settings-content" aria-label={labels[tab]}>
        {tab === 'general' && <div className="ws-settings-pane">
          <h3>{labels.general}</h3>
          <div className="ws-settings-card">
            <div className="workspace-settings-section">
              <div>
                <label htmlFor={`${id}-language`}>{zh ? '界面语言' : 'Language'}</label>
                <p className="ws-settings-hint">{zh ? '切换工作区与提示文案的显示语言。' : 'Choose the display language for the workspace.'}</p>
              </div>
              <GlassSelect id={`${id}-language`} label={zh ? '语言' : 'Language'} value={lang} onChange={onLanguage} options={[{ value: 'zh', label: '简体中文' }, { value: 'en', label: 'English' }]} />
            </div>
          </div>
          <StorageSettings zh={zh} {...storage} />
        </div>}
        {tab === 'appearance' && <div className="ws-settings-pane">
          <h3>{labels.appearance}</h3>
          <div className="ws-settings-card">
            <div className="ws-settings-card-head">
              <label>{zh ? '主题外观' : 'Theme'}</label>
              <p>{zh ? '选择适合当前工作环境的浅色或深色界面。' : 'Select a light, dark, or system-matched appearance.'}</p>
            </div>
            <div className="ws-theme-grid" role="radiogroup" aria-label={zh ? '主题' : 'Theme'}>
              {themeCards.map(({ value, label, desc, Icon }) => {
                const active = theme === value;
                return (
                  <button key={value} type="button" role="radio" aria-checked={active} onClick={() => onTheme(value)} className={`ws-theme-card ${active ? 'is-active' : ''}`}>
                    <span className="ws-theme-card-icon"><Icon size={16} /></span>
                    <span className="ws-theme-card-label">{label}</span>
                    <span className="ws-theme-card-desc">{desc}</span>
                    {active && <span className="ws-theme-card-check"><Check size={12} strokeWidth={2.5} /></span>}
                  </button>
                );
              })}
            </div>
          </div>
        </div>}
        {tab === 'notifications' && <NotificationSettings zh={zh} />}
        {tab === 'models' && <SettingsModelsPane embedded lang={lang} />}
        {tab === 'trash' && <RecentlyDeletedPane zh={zh} lang={lang} onClose={onClose} />}
      </section>
    </div>
  </dialog>, document.body);
}

export default function WorkspaceSettings({ expanded = false, onHome, lang, onOpenSettings }) {
  const id = useId();
  const popup = useRef(null);
  const trigger = useRef(null);
  const [open, setOpen] = useState(false);
  const zh = lang === 'zh';

  function positionPopover(target) {
    if (!target || !popup.current) return;
    const rect = target.getBoundingClientRect();
    const menuWidth = expanded ? Math.max(rect.width, 212) : 204;
    const clampedWidth = Math.min(menuWidth, window.innerWidth - 24);
    const maxLeft = Math.max(9, window.innerWidth - clampedWidth - 12);
    popup.current.style.width = `${clampedWidth}px`;
    popup.current.style.left = `${Math.max(9, Math.min(rect.left, maxLeft))}px`;
    popup.current.style.bottom = `${window.innerHeight - rect.top + 8}px`;
  }

  function openSettings() {
    popup.current?.hidePopover();
    onOpenSettings('general');
  }

  return <>
    <button
      ref={trigger}
      type="button"
      className={`workspace-settings-trigger ${expanded ? 'is-expanded' : 'is-collapsed'}`}
      aria-label={zh ? '工作区菜单' : 'Workspace menu'}
      title={expanded ? undefined : (zh ? '设置' : 'Settings')}
      aria-expanded={open}
      aria-controls={id}
      popoverTarget={id}
      onClick={event => positionPopover(event.currentTarget)}
    >
      <span className="ws-settings-trigger-slot">
        <span className="ws-settings-trigger-icon"><Settings size={15} /></span>
      </span>
      <span className="ws-settings-trigger-label ws-sidebar-label" aria-hidden={!expanded}>{zh ? '设置' : 'Settings'}</span>
      <span className="ws-settings-trigger-tail" aria-hidden={!expanded}>
        <ChevronUp size={14} className="ws-settings-trigger-chevron" />
      </span>
    </button>
    <div
      ref={popup}
      id={id}
      popover="auto"
      role="menu"
      aria-label={zh ? '工作区菜单' : 'Workspace menu'}
      onToggle={event => {
        const nextOpen = event.newState === 'open';
        if (nextOpen) positionPopover(trigger.current);
        setOpen(nextOpen);
      }}
      className="ws-settings-popover"
    >
      <div className="ws-settings-popover-list">
        <button
          type="button"
          role="menuitem"
          className="ws-settings-popover-item"
          aria-haspopup="dialog"
          onClick={openSettings}
        >
          <span className="ws-settings-popover-icon"><SlidersHorizontal size={14} /></span>
          <span className="ws-settings-popover-text">{zh ? '偏好设置' : 'Preferences'}</span>
        </button>
        <div className="ws-settings-popover-sep" role="separator" />
        <button
          type="button"
          role="menuitem"
          className="ws-settings-popover-item"
          onClick={() => { popup.current?.hidePopover(); onHome(); }}
        >
          <span className="ws-settings-popover-icon"><Home size={14} /></span>
          <span className="ws-settings-popover-text">{zh ? '返回主页' : 'Back to home'}</span>
        </button>
      </div>
    </div>
  </>;
}

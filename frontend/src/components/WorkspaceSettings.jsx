import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Home, Settings, X, SlidersHorizontal, Palette, Cpu, Bell, Volume2, FolderOpen, Check, Sun, Moon, Monitor, ChevronsUpDown, Trash2, RotateCcw, MessageSquare, Layers, Sparkles, FileCode2, Activity, Keyboard, ShieldCheck, Download } from 'lucide-react';
import { SettingsModelsPane } from './AuthModal';
import GlassSelect from './GlassSelect';
import { useUiSurface, setUiSurface } from '../lib/uiSurface';
import { useWorkspacePrefs, updateWorkspacePrefs, resetWorkspacePrefs } from '../lib/workspacePrefs';
import {
  GlassDropdownMenu,
  GlassDropdownMenuContent,
  GlassDropdownMenuItem,
  GlassDropdownMenuSeparator,
  GlassDropdownMenuTrigger,
} from './liquid-glass/glass-dropdown-menu';
import { turnGlassTheme, warmThemeSweep } from '../lib/liquid-glass/theme-turn';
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

export function SettingsModal({ initialTab = 'general', modelsOnly = false, lang, onLanguage, theme, onTheme, onClose, ...storage }) {
  const id = useId();
  const dialog = useRef(null);
  const [tab, setTab] = useState(modelsOnly ? 'models' : initialTab);
  const { state, sessions, setWorkspaceUI } = useNexus();
  const uiSurface = useUiSurface();
  const prefs = useWorkspacePrefs();
  const [simInfo, setSimInfo] = useState(null);
  const deletedCount = sessions.filter(row => row.hidden).length;
  const zh = lang === 'zh';
  const activeTab = modelsOnly ? 'models' : tab;

  useEffect(() => {
    if (activeTab !== 'simulation') return undefined;
    let cancelled = false;
    const base = String(state?.apiUrl || '/api').replace(/\/+$/, '');
    fetch(`${base}/sim-check`)
      .then(res => (res.ok ? res.json() : null))
      .then(data => { if (!cancelled && data?.simulators) setSimInfo(data.simulators); })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [activeTab, state?.apiUrl]);
  const navItems = [
    { id: 'general', label: zh ? '常规' : 'General', Icon: SlidersHorizontal },
    { id: 'appearance', label: zh ? '外观' : 'Appearance', Icon: Palette },
    { id: 'hardware', label: zh ? '硬件与流程' : 'Hardware & RTL', Icon: FileCode2 },
    { id: 'simulation', label: zh ? '仿真与波形' : 'Simulation', Icon: Activity },
    { id: 'shortcuts', label: zh ? '快捷键' : 'Shortcuts', Icon: Keyboard },
    { id: 'notifications', label: zh ? '通知' : 'Notifications', Icon: Bell },
    { id: 'models', label: zh ? '模型与供应商' : 'Models & providers', Icon: Cpu },
    { id: 'privacy', label: zh ? '数据与隐私' : 'Data & privacy', Icon: ShieldCheck },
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

  useEffect(() => {
    const onKeyDown = event => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  return createPortal(<dialog ref={dialog} tabIndex={-1} className={`model-config workspace-settings-modal ${modelsOnly ? 'is-models-only' : ''}`} aria-labelledby={`${id}-title`}
    onCancel={event => { event.preventDefault(); onClose(); }}
    onClick={event => { if (event.target === dialog.current) onClose(); }}>
    <header className="model-config-header ws-settings-header">
      <h2 id={`${id}-title`}>{modelsOnly ? (zh ? '配置 API' : 'Configure API') : (zh ? '设置' : 'Settings')}</h2>
      <button type="button" className="model-config-icon ws-settings-close" onClick={onClose} aria-label={zh ? '关闭设置' : 'Close settings'}><X size={16} /></button>
    </header>
    <div className={`workspace-settings-layout ${modelsOnly ? 'is-models-only' : ''}`}>
      {!modelsOnly && (
        <nav className="workspace-settings-nav" aria-label={zh ? '设置分类' : 'Settings sections'}>
          {navItems.map(({ id: item, label, Icon, badge }) => (
            <button key={item} type="button" aria-current={activeTab === item ? 'true' : undefined} onClick={() => setTab(item)}>
              <span className="ws-settings-nav-icon"><Icon size={14} /></span>
              <span className="ws-settings-nav-label">{label}</span>
              {badge > 0 && <span className="ws-settings-nav-badge">{badge}</span>}
            </button>
          ))}
        </nav>
      )}
      <section className="workspace-settings-content" aria-label={labels[activeTab]}>
        {activeTab === 'general' && <div className="ws-settings-pane">
          <h3>{labels.general}</h3>
          <div className="ws-settings-card">
            <div className="workspace-settings-section">
              <div>
                <label htmlFor={`${id}-language`}>{zh ? '界面语言' : 'Language'}</label>
                <p className="ws-settings-hint">{zh ? '切换工作区与提示文案的显示语言。' : 'Choose the display language for the workspace.'}</p>
              </div>
              <GlassSelect plain id={`${id}-language`} label={zh ? '语言' : 'Language'} value={lang} onChange={onLanguage} options={[{ value: 'zh', label: '简体中文' }, { value: 'en', label: 'English' }]} />
            </div>
            <div className="workspace-settings-section" style={{ marginTop: 14, paddingTop: 14, borderTop: '1px solid rgba(148, 163, 184, 0.18)' }}>
              <div>
                <label htmlFor={`${id}-send-key`}>{zh ? '快捷键发送' : 'Send shortcut'}</label>
                <p className="ws-settings-hint">{zh ? '输入长规格描述时可改为 Ctrl+Enter 发送，防止回车误触。' : 'Switch to Ctrl+Enter to avoid accidental sends while writing multi-line specs.'}</p>
              </div>
              <GlassSelect
                plain
                id={`${id}-send-key`}
                label={zh ? '发送快捷键' : 'Send shortcut'}
                value={prefs.sendKey}
                onChange={val => updateWorkspacePrefs({ sendKey: val })}
                options={[
                  { value: 'enter', label: zh ? 'Enter 发送' : 'Enter to send' },
                  { value: 'ctrl_enter', label: zh ? 'Ctrl+Enter 发送' : 'Ctrl+Enter to send' },
                ]}
              />
            </div>
          </div>
          <StorageSettings zh={zh} {...storage} />
          <div className="ws-settings-card">
            <div className="workspace-settings-section">
              <div>
                <label>{zh ? '恢复默认偏好' : 'Reset preferences'}</label>
                <p className="ws-settings-hint">{zh ? '重置界面质感、字号与硬件流程偏好，不会删除项目和 API 密钥。' : 'Reset surface, font size, and workflow preferences without touching projects or API keys.'}</p>
              </div>
              <button
                type="button"
                className="ws-settings-reset-btn"
                onClick={() => {
                  resetWorkspacePrefs();
                  setUiSurface('solid');
                }}
              >
                <RotateCcw size={13} />
                <span>{zh ? '恢复默认' : 'Reset'}</span>
              </button>
            </div>
          </div>
        </div>}
        {activeTab === 'appearance' && <div className="ws-settings-pane">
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
                  <button
                    key={value}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onPointerEnter={() => warmThemeSweep()}
                    onClick={event => {
                      const nextResolved = value === 'system'
                        ? (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')
                        : value;
                      const currentDark = document.documentElement.classList.contains('dark');
                      if ((nextResolved === 'dark') !== currentDark) {
                        turnGlassTheme(nextResolved, event.currentTarget, () => onTheme(value));
                      } else {
                        onTheme(value);
                      }
                    }}
                    className={`ws-theme-card ${active ? 'is-active' : ''}`}
                  >
                    <span className="ws-theme-card-icon"><Icon size={16} /></span>
                    <span className="ws-theme-card-label">{label}</span>
                    <span className="ws-theme-card-desc">{desc}</span>
                    {active && <span className="ws-theme-card-check"><Check size={12} strokeWidth={2.5} /></span>}
                  </button>
                );
              })}
            </div>
          </div>
          <div className="ws-settings-card">
            <div className="ws-settings-card-head">
              <label>{zh ? '界面质感' : 'Surface style'}</label>
              <p>{zh ? '默认使用纯色实底的基础工程风格；也可切换为精密硅晶蚀刻质感或液态玻璃。' : 'Default solid engineering UI, or switch to Precision Silicon or Liquid Glass.'}</p>
            </div>
            <div className="ws-theme-grid" style={{ gridTemplateColumns: 'repeat(3, minmax(0, 1fr))' }} role="radiogroup" aria-label={zh ? '界面质感' : 'Surface style'}>
              {[
                { value: 'solid', label: zh ? '基础工程' : 'Pure Solid', desc: zh ? '纯色实底 · 零延迟' : 'Crisp solid · fast', Icon: Layers },
                { value: 'silicon', label: zh ? '精密硅晶' : 'Precision Silicon', desc: zh ? '晶圆网格 · 蚀刻极简' : 'Wafer grid · lab', Icon: Cpu },
                { value: 'glass', label: zh ? '液态玻璃' : 'Liquid Glass', desc: zh ? '轻量毛玻璃折射' : 'Translucent glass', Icon: Sparkles },
              ].map(({ value, label, desc, Icon }) => {
                const active = uiSurface === value;
                return (
                  <button
                    key={value}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => setUiSurface(value)}
                    className={`ws-theme-card ${active ? 'is-active' : ''}`}
                  >
                    <span className="ws-theme-card-icon"><Icon size={16} /></span>
                    <span className="ws-theme-card-label">{label}</span>
                    <span className="ws-theme-card-desc">{desc}</span>
                    {active && <span className="ws-theme-card-check"><Check size={12} strokeWidth={2.5} /></span>}
                  </button>
                );
              })}
            </div>
          </div>
          <div className="ws-settings-card">
            <div className="workspace-settings-section">
              <div>
                <label htmlFor={`${id}-code-size`}>{zh ? '代码与 IR 表格字号' : 'Code & IR font size'}</label>
                <p className="ws-settings-hint">{zh ? '调节 RTL 代码块、Testbench 与四维 IR 表格的阅读字号。' : 'Adjust font size for RTL code blocks, Testbench, and Hardware IR tables.'}</p>
              </div>
              <GlassSelect
                plain
                id={`${id}-code-size`}
                label={zh ? '字号' : 'Font size'}
                value={prefs.codeFontSize}
                onChange={val => updateWorkspacePrefs({ codeFontSize: val })}
                options={[
                  { value: 'sm', label: zh ? '紧凑 (12px)' : 'Compact (12px)' },
                  { value: 'md', label: zh ? '标准 (13px)' : 'Standard (13px)' },
                  { value: 'lg', label: zh ? '舒适 (14.5px)' : 'Comfortable (14.5px)' },
                ]}
              />
            </div>
            <div className="workspace-settings-section" style={{ marginTop: 14, paddingTop: 14, borderTop: '1px solid rgba(148, 163, 184, 0.18)' }}>
              <div>
                <label>{zh ? '字符海底世界背景' : 'ASCII Ocean background'}</label>
                <p className="ws-settings-hint">{zh ? '在空会话欢迎界面展示轻量字符鲨鱼、水母与鱼群生态动画。' : 'Show the lightweight ASCII shark, jellyfish, and fish shoal on empty workspaces.'}</p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={prefs.oceanBg}
                onClick={() => updateWorkspacePrefs({ oceanBg: !prefs.oceanBg })}
                className={`ws-toggle-switch ${prefs.oceanBg ? 'is-on' : ''}`}
              >
                <span className="ws-toggle-thumb" />
              </button>
            </div>
            <div className="workspace-settings-section" style={{ marginTop: 14, paddingTop: 14, borderTop: '1px solid rgba(148, 163, 184, 0.18)' }}>
              <div>
                <label>{zh ? '减弱界面动效' : 'Reduce motion'}</label>
                <p className="ws-settings-hint">{zh ? '关闭多余的过渡动画与微动效，追求极致零延迟交互。' : 'Minimize transitions and micro-animations for instant low-latency feel.'}</p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={prefs.reduceMotion}
                onClick={() => updateWorkspacePrefs({ reduceMotion: !prefs.reduceMotion })}
                className={`ws-toggle-switch ${prefs.reduceMotion ? 'is-on' : ''}`}
              >
                <span className="ws-toggle-thumb" />
              </button>
            </div>
          </div>
        </div>}
        {activeTab === 'hardware' && <div className="ws-settings-pane">
          <h3>{labels.hardware}</h3>
          <div className="ws-settings-card">
            <div className="workspace-settings-section">
              <div>
                <label htmlFor={`${id}-rtl-lang`}>{zh ? '默认目标 HDL 语言' : 'Default HDL language'}</label>
                <p className="ws-settings-hint">{zh ? '新建设计或生成代码时默认选用的硬件描述语言标准。' : 'Default hardware description standard for new designs and RTL emission.'}</p>
              </div>
              <GlassSelect
                plain
                id={`${id}-rtl-lang`}
                label={zh ? 'HDL 语言' : 'HDL language'}
                value={prefs.defaultRtlLang}
                onChange={val => {
                  updateWorkspacePrefs({ defaultRtlLang: val });
                  setWorkspaceUI?.({ rtlLanguage: val });
                }}
                options={[
                  { value: 'systemverilog', label: 'SystemVerilog (SV-2017)' },
                  { value: 'verilog', label: 'Verilog-2001 (.v)' },
                ]}
              />
            </div>
            <div className="workspace-settings-section" style={{ marginTop: 14, paddingTop: 14, borderTop: '1px solid rgba(148, 163, 184, 0.18)' }}>
              <div>
                <label htmlFor={`${id}-flow-mode`}>{zh ? '默认设计工作流' : 'Default workflow mode'}</label>
                <p className="ws-settings-hint">{zh ? '推荐使用 Nexus 四维 IR 闭环以在写码前拦截位宽与锁存器隐患。' : 'Nexus 4D IR loop intercepts width and latch defects before emitting RTL.'}</p>
              </div>
              <GlassSelect
                plain
                id={`${id}-flow-mode`}
                label={zh ? '工作流模式' : 'Workflow mode'}
                value={prefs.defaultFlowMode}
                onChange={val => updateWorkspacePrefs({ defaultFlowMode: val })}
                options={[
                  { value: 'nexus', label: zh ? 'Nexus 四维 IR 闭环' : 'Nexus 4D IR Flow' },
                  { value: 'direct', label: zh ? '直出 RTL 对比模式' : 'Direct RTL Mode' },
                ]}
              />
            </div>
            <div className="workspace-settings-section" style={{ marginTop: 14, paddingTop: 14, borderTop: '1px solid rgba(148, 163, 184, 0.18)' }}>
              <div>
                <label>{zh ? '生成 IR 后自动展开右侧面板' : 'Auto-open IR panel on generation'}</label>
                <p className="ws-settings-hint">{zh ? '四维结构化 IR 提取完毕后，自动展开右侧可视化检查与编辑面板。' : 'Automatically reveal the right-hand 4D Hardware IR inspector once extracted.'}</p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={prefs.autoOpenIr}
                onClick={() => updateWorkspacePrefs({ autoOpenIr: !prefs.autoOpenIr })}
                className={`ws-toggle-switch ${prefs.autoOpenIr ? 'is-on' : ''}`}
              >
                <span className="ws-toggle-thumb" />
              </button>
            </div>
          </div>
        </div>}
        {activeTab === 'simulation' && <div className="ws-settings-pane">
          <h3>{labels.simulation}</h3>
          <div className="ws-settings-card">
            <div className="workspace-settings-section">
              <div>
                <label htmlFor={`${id}-sim-engine`}>{zh ? '首选仿真器引擎' : 'Preferred simulator'}</label>
                <p className="ws-settings-hint">{zh ? '云端默认使用服务器端 Icarus Verilog (iverilog)；本地运行若安装了 Questa/ModelSim 也可自动调用或手动切换。' : 'Uses server-side Icarus Verilog by default; switches to Questa/ModelSim when available locally.'}</p>
              </div>
              <GlassSelect
                plain
                id={`${id}-sim-engine`}
                label={zh ? '仿真器引擎' : 'Simulator'}
                value={prefs.preferredSimulator === 'questa' ? 'questa' : 'auto'}
                onChange={val => updateWorkspacePrefs({ preferredSimulator: val })}
                options={[
                  {
                    value: 'auto',
                    label: zh
                      ? `Icarus Verilog（默认${simInfo ? (simInfo.iverilog?.available ? ' · 已就绪' : ' · 本地自动回退') : ''}）`
                      : `Icarus Verilog (Default${simInfo ? (simInfo.iverilog?.available ? ' · Ready' : ' · Local fallback') : ''})`,
                  },
                  {
                    value: 'questa',
                    label: `Questa / ModelSim${simInfo ? (simInfo.questa?.available ? (zh ? ' · 已就绪' : ' · Ready') : (zh ? ' · 未安装' : ' · Missing')) : ''}`,
                  },
                ]}
              />
            </div>
            <div className="workspace-settings-section" style={{ marginTop: 14, paddingTop: 14, borderTop: '1px solid rgba(148, 163, 184, 0.18)' }}>
              <div>
                <label htmlFor={`${id}-wave-radix`}>{zh ? '默认波形总线进制' : 'Default waveform radix'}</label>
                <p className="ws-settings-hint">{zh ? '逻辑分析仪展示多比特信号总线时默认采用的数值格式。' : 'Default numeric radix for multi-bit bus values in the logic analyzer.'}</p>
              </div>
              <GlassSelect
                plain
                id={`${id}-wave-radix`}
                label={zh ? '总线进制' : 'Bus radix'}
                value={prefs.waveformRadix}
                onChange={val => updateWorkspacePrefs({ waveformRadix: val })}
                options={[
                  { value: 'hex', label: zh ? '十六进制 (Hex)' : 'Hexadecimal' },
                  { value: 'dec', label: zh ? '十进制 (Dec)' : 'Decimal' },
                  { value: 'bin', label: zh ? '二进制 (Bin)' : 'Binary' },
                ]}
              />
            </div>
            <div className="workspace-settings-section" style={{ marginTop: 14, paddingTop: 14, borderTop: '1px solid rgba(148, 163, 184, 0.18)' }}>
              <div>
                <label htmlFor={`${id}-sim-std`}>{zh ? '默认仿真编译标准' : 'Default simulation standard'}</label>
                <p className="ws-settings-hint">{zh ? '调用 Icarus Verilog / ModelSim 编译 Testbench 时采用的语言标准。' : 'HDL compilation standard passed to Icarus Verilog / ModelSim.'}</p>
              </div>
              <GlassSelect
                plain
                id={`${id}-sim-std`}
                label={zh ? '编译标准' : 'Standard'}
                value={prefs.simStandard}
                onChange={val => updateWorkspacePrefs({ simStandard: val })}
                options={[
                  { value: 'auto', label: zh ? '自动跟随 RTL 语言' : 'Auto match RTL' },
                  { value: 'sv2012', label: 'SystemVerilog (-g2012)' },
                  { value: 'v2005', label: 'Verilog-2001/2005 (-g2005)' },
                ]}
              />
            </div>
            <div className="workspace-settings-section" style={{ marginTop: 14, paddingTop: 14, borderTop: '1px solid rgba(148, 163, 184, 0.18)' }}>
              <div>
                <label>{zh ? '仿真完成后自动展开波形图' : 'Auto-expand waveform after simulation'}</label>
                <p className="ws-settings-hint">{zh ? '运行仿真拿到 VCD 采样后自动呈现交互式逻辑分析仪波形。' : 'Automatically display the interactive logic analyzer once VCD samples arrive.'}</p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={prefs.autoExpandWave}
                onClick={() => updateWorkspacePrefs({ autoExpandWave: !prefs.autoExpandWave })}
                className={`ws-toggle-switch ${prefs.autoExpandWave ? 'is-on' : ''}`}
              >
                <span className="ws-toggle-thumb" />
              </button>
            </div>
          </div>
        </div>}
        {activeTab === 'shortcuts' && <div className="ws-settings-pane">
          <h3>{labels.shortcuts}</h3>
          <div className="ws-settings-card">
            <div className="ws-shortcut-list">
              {[
                { label: zh ? '发送硬件设计需求' : 'Send design prompt', keys: prefs.sendKey === 'ctrl_enter' ? ['Ctrl', 'Enter'] : ['Enter'] },
                { label: zh ? '输入框内换行' : 'Insert newline in prompt', keys: prefs.sendKey === 'ctrl_enter' ? ['Enter'] : ['Shift', 'Enter'] },
                { label: zh ? '批量修复已选静态检查项' : 'Batch fix selected check items', keys: ['Enter'] },
                { label: zh ? '关闭设置 / 自定义建议浮层' : 'Close modal or popover', keys: ['Esc'] },
                { label: zh ? '波形图放大 / 缩小' : 'Zoom waveform view', keys: ['+', '-'] },
              ].map((item) => (
                <div key={item.label} className="ws-shortcut-row">
                  <span>{item.label}</span>
                  <span className="ws-shortcut-keys">
                    {item.keys.map((k) => <kbd key={k}>{k}</kbd>)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>}
        {activeTab === 'privacy' && <div className="ws-settings-pane">
          <h3>{labels.privacy}</h3>
          <div className="ws-settings-card">
            <div className="ws-settings-card-head">
              <label>{zh ? '本地存储与密钥安全' : 'Local-first privacy'}</label>
              <p>{zh ? 'NexusRTL 采用纯本地优先架构：你的 API Key、设计对话与本地项目均保存在本机，不会上传至任何第三方账号服务器。' : 'NexusRTL is strictly local-first: your API keys, design sessions, and project folders stay on your machine.'}</p>
            </div>
            <div className="ws-privacy-stats">
              <div className="ws-privacy-stat">
                <span>{zh ? '当前活跃会话' : 'Active sessions'}</span>
                <strong>{sessions.filter(r => !r.hidden).length}</strong>
              </div>
              <div className="ws-privacy-stat">
                <span>{zh ? '回收站记录' : 'Recently deleted'}</span>
                <strong>{deletedCount}</strong>
              </div>
              <div className="ws-privacy-stat">
                <span>{zh ? '密钥存储方式' : 'Key storage'}</span>
                <strong>LocalStorage</strong>
              </div>
            </div>
            <div className="workspace-settings-section" style={{ marginTop: 14, paddingTop: 14, borderTop: '1px solid rgba(148, 163, 184, 0.18)' }}>
              <div>
                <label>{zh ? '导出偏好配置备份' : 'Export preferences backup'}</label>
                <p className="ws-settings-hint">{zh ? '导出不含 API Key 的界面与硬件流程偏好 JSON 文件。' : 'Download a key-free JSON backup of your workspace & workflow preferences.'}</p>
              </div>
              <button
                type="button"
                className="ws-settings-reset-btn"
                onClick={() => {
                  const payload = { version: 1, uiSurface, theme, lang, prefs, exportedAt: new Date().toISOString() };
                  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement('a');
                  a.href = url;
                  a.download = 'nexusrtl-preferences.json';
                  a.click();
                  setTimeout(() => URL.revokeObjectURL(url), 1000);
                }}
              >
                <Download size={13} />
                <span>{zh ? '导出 JSON' : 'Export JSON'}</span>
              </button>
            </div>
          </div>
        </div>}
        {activeTab === 'notifications' && <NotificationSettings zh={zh} />}
        {activeTab === 'models' && <SettingsModelsPane embedded lang={lang} />}
        {activeTab === 'trash' && <RecentlyDeletedPane zh={zh} lang={lang} onClose={onClose} />}
      </section>
    </div>
  </dialog>, document.body);
}

export default function WorkspaceSettings({ expanded = false, onHome, lang, onOpenSettings }) {
  const zh = lang === 'zh';

  return (
    <GlassDropdownMenu from="bottom" tempo="quick">
      <GlassDropdownMenuTrigger
        className={expanded
          ? 'ws-footer-settings-btn is-expanded !w-full !h-10 !justify-between !px-2 !rounded-xl'
          : 'ws-footer-settings-btn is-collapsed !w-10 !h-10 !p-0 !gap-0 !rounded-xl !justify-center'}
        style={expanded
          ? { width: '100%', height: 40, padding: '0 8px', justifyContent: 'space-between', borderRadius: 12 }
          : { width: 40, height: 40, padding: 0, gap: 0, justifyContent: 'center', borderRadius: 12 }}
        aria-label={zh ? '工作区菜单' : 'Workspace menu'}
        title={expanded ? undefined : (zh ? '设置' : 'Settings')}
      >
        {expanded ? (
          <>
            <span className="inline-flex items-center gap-2.5 min-w-0">
              <span className="ws-footer-settings-badge" aria-hidden="true">
                <Settings size={14.5} className="ws-footer-settings-gear" />
              </span>
              <span className="truncate text-[13px] font-medium tracking-[-0.01em]">{zh ? '设置' : 'Settings'}</span>
            </span>
            <ChevronsUpDown size={14} className="ws-footer-settings-chevron ml-auto shrink-0 opacity-45" aria-hidden="true" />
          </>
        ) : (
          <Settings size={16} className="ws-footer-settings-gear" aria-hidden="true" />
        )}
      </GlassDropdownMenuTrigger>
      <GlassDropdownMenuContent
        side="top"
        align="start"
        sideOffset={10}
        className={expanded ? 'w-[222px] min-w-[222px] !rounded-2xl' : 'w-[208px] min-w-[208px] !rounded-2xl'}
        style={expanded ? { width: 222 } : { width: 208 }}
        aria-label={zh ? '工作区菜单' : 'Workspace menu'}
      >
        <GlassDropdownMenuItem onSelect={() => onOpenSettings('general')}>
          <SlidersHorizontal size={15} />
          <span>{zh ? '偏好设置' : 'Preferences'}</span>
        </GlassDropdownMenuItem>
        <GlassDropdownMenuSeparator />
        <GlassDropdownMenuItem onSelect={() => onHome?.()}>
          <Home size={15} />
          <span>{zh ? '返回主页' : 'Back to home'}</span>
        </GlassDropdownMenuItem>
      </GlassDropdownMenuContent>
    </GlassDropdownMenu>
  );
}

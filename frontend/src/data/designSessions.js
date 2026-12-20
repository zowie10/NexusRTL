import { safeUuid } from './uuid.js';
const DB_NAME = 'nexus_design_sessions_v1';
export const SNAPSHOT_FIELDS = ['currentStage', 'nlInput', 'messages', 'interfaceDefs', 'backendIR', 'moduleName', 'fsmDetails', 'lastIRFix', 'irFixHistory', 'irRedoStack', 'irRevision', 'checkedRevision', 'checkStatus', 'checkEventId', 'timingFSM', 'controlDataFlow', 'constraints', 'notes', 'exceptionLogic', 'defects', 'rtlCode', 'hasGeneratedRTL', 'tbCode', 'simOutput', 'waveformUrl', 'waveformData', 'chatInput', 'irSnapshotBeforeFix', 'showUndoBar', 'highlightedCells', 'activeTab', 'pendingPhase2', 'workspaceUI'];
function jsonData(value) {
  return JSON.parse(JSON.stringify(value, (key, item) => ['providers', 'providerProfiles', 'activeProviderId', 'saveDestination', 'directoryHandle', 'apiUrl', 'api_url', 'apiKey', 'api_key', 'llmApiKey', 'llmApiUrl', 'llmModelName', 'llmApiProtocol', 'model_name', 'api_protocol', 'token', 'auth_token'].includes(key) ? undefined : item));
}
export function designSnapshot(state, { live = false } = {}) {
  const result = {};
  for (const field of SNAPSHOT_FIELDS) if (state[field] !== undefined) result[field] = jsonData(state[field]);
  if (!live && result.messages) result.messages = result.messages.map(message => ['pending', 'streaming'].includes(message.status)
    ? { ...message, status: 'interrupted', content: '请求已中断，请重新执行。' } : message);
  if (live && state.checkPending) result.checkPending = true;
  if (!live && state.checkPending) { result.checkStatus = 'unchecked'; result.checkedRevision = null; }
  return result;
}
export function restoredDesign(base, snapshot = {}) {
  const clean = designSnapshot(snapshot);
  const next = { ...base, ...clean, isProcessing: false, simRunning: false, checkPending: false, degradeDialog: null, focusDefectId: null };
  next.generateLocked = next.checkStatus !== 'passed' || next.checkedRevision !== next.irRevision || next.defects.some(d => d.type === 'fatal');
  return next;
}
let database;
function openDatabase() {
  if (!database) database = new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => { request.result.createObjectStore('sessions', { keyPath: 'sessionId' }); request.result.createObjectStore('meta'); };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => { database = null; reject(request.error); };
  });
  return database;
}
export async function sessionTransaction(operation) {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(['sessions', 'meta'], 'readwrite');
    let result;
    tx.oncomplete = () => resolve(result);
    tx.onerror = tx.onabort = () => reject(tx.error || new Error('本地会话存储失败'));
    operation(tx.objectStore('sessions'), tx.objectStore('meta'), value => { result = value; });
  });
}
export function readSessions() {
  return sessionTransaction((sessions, meta, finish) => {
    const rows = sessions.getAll(); const selected = meta.get('activeSessionId');
    selected.onsuccess = () => { rows.onsuccess = () => finish({ rows: rows.result, activeSessionId: selected.result }); if (rows.readyState === 'done') finish({ rows: rows.result, activeSessionId: selected.result }); };
  });
}
export function writeSessions(rows, activeSessionId) {
  return sessionTransaction((sessions, meta) => { for (const row of rows) sessions.put(row); meta.put(activeSessionId, 'activeSessionId'); });
}
export function deleteSessions(sessionIds) {
  const ids = [...new Set(sessionIds)].filter(Boolean);
  if (!ids.length) return Promise.resolve();
  return sessionTransaction(sessions => { for (const id of ids) sessions.delete(id); });
}
export function newSession(project = null) {
  const sessionId = safeUuid();
  return { sessionId, project, name: project?.name || `临时 ${new Date().toLocaleTimeString('zh-CN', { hour12: false })} · ${sessionId.slice(0, 4)}`, path: project?.path || `temporary/${sessionId}`, updated: '刚刚', lastUsedAt: Date.now(), snapshot: null };
}
export function sessionUsedAt(row) {
  return row.lastUsedAt ?? Math.max(0, ...(row.snapshot?.messages || []).map(message => Number(message.timestamp) || 0));
}
export function sessionWithUsageName(row) {
  if (row.customName) return { ...row, name: row.customName };
  if (row.project) return row;
  const timestamp = sessionUsedAt(row);
  const date = timestamp ? new Date(timestamp).toLocaleString('sv-SE') : '时间未知';
  return { ...row, name: `临时 最近使用【${date}】` };
}
export function hasDesignChanges(previous, next) {
  const fields = ['nlInput', 'messages', 'backendIR', 'moduleName', 'interfaceDefs', 'timingFSM', 'fsmDetails', 'controlDataFlow', 'constraints', 'notes', 'exceptionLogic', 'rtlCode', 'tbCode'];
  return fields.some(field => JSON.stringify(previous[field]) !== JSON.stringify(next[field]));
}
export function orderSessionsByRecentUse(rows) {
  return [...rows].sort((a, b) => sessionUsedAt(b) - sessionUsedAt(a));
}
export function projectGroupKey(project) {
  if (!project) return null;
  if (project.projectId) return `id:${project.projectId}`;
  return `path:${project.path || project.name}`;
}
export function formatRelativeTime(timestamp, lang = 'zh') {
  const ts = Number(timestamp) || 0;
  if (!ts) return '';
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return lang === 'en' ? 'Just now' : '刚刚';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return lang === 'en' ? `${diffMin}m ago` : `${diffMin}分钟前`;
  const diffHour = Math.floor(diffMin / 60);
  if (diffHour < 24) return lang === 'en' ? `${diffHour}h ago` : `${diffHour}小时前`;
  const diffDay = Math.floor(diffHour / 24);
  if (diffDay < 30) return lang === 'en' ? `${diffDay}d ago` : `${diffDay}天前`;
  const d = new Date(ts);
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${mm}-${dd}`;
}
export function sessionConversationTitle(row, lang = 'zh', { siblingCount = 1 } = {}) {
  if (row.customName) return row.customName;
  const messages = row.snapshot?.messages || [];
  let userMsg = null;
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    const m = messages[i];
    if (m && (m.role === 'user' || m.kind === 'user') && typeof (m.content || m.text) === 'string' && (m.content || m.text).trim()) {
      userMsg = m;
      break;
    }
  }
  if (userMsg) {
    const raw = (userMsg.content || userMsg.text).trim().replace(/\s+/g, ' ');
    return raw.length > 26 ? `${raw.slice(0, 26)}…` : raw;
  }
  const nlText = typeof row.snapshot?.nlInput === 'string' ? row.snapshot.nlInput.trim().replace(/\s+/g, ' ') : '';
  if (nlText) {
    return nlText.length > 26 ? `${nlText.slice(0, 26)}…` : nlText;
  }
  const modName = row.snapshot?.moduleName?.trim();
  if (modName && modName !== 'untitled_module') return modName;
  if (row.project) {
    if (siblingCount <= 1) return row.project.name;
    return lang === 'en' ? 'New conversation' : '新对话';
  }
  return lang === 'en' ? 'Temporary chat' : '临时对话';
}
export function groupSessionsByFolder(rows) {
  const folderMap = new Map();
  const temporary = [];
  for (const row of rows) {
    const key = projectGroupKey(row.project);
    if (!key) {
      temporary.push(row);
      continue;
    }
    let group = folderMap.get(key);
    if (!group) {
      group = {
        key,
        name: row.project.name,
        path: row.project.path || row.project.name,
        project: row.project,
        sessions: [],
        latestUsedAt: 0,
      };
      folderMap.set(key, group);
    }
    if (!group.project.directoryHandle && row.project.directoryHandle) {
      group.project = { ...group.project, directoryHandle: row.project.directoryHandle };
    }
    if (!group.project.fsPath && row.project.fsPath) {
      group.project = { ...group.project, fsPath: row.project.fsPath };
    }
    group.sessions.push(row);
    group.latestUsedAt = Math.max(group.latestUsedAt, sessionUsedAt(row));
  }
  const sortGroupSessions = list => [...list].sort((a, b) => {
    const pinDiff = Number(Boolean(b.pinned)) - Number(Boolean(a.pinned));
    if (pinDiff !== 0) return pinDiff;
    return sessionUsedAt(b) - sessionUsedAt(a);
  });
  const folders = [...folderMap.values()]
    .map(g => ({ ...g, sessions: sortGroupSessions(g.sessions) }))
    .sort((a, b) => {
      const aPinned = a.sessions.some(s => s.pinned);
      const bPinned = b.sessions.some(s => s.pinned);
      if (aPinned !== bPinned) return Number(bPinned) - Number(aPinned);
      return b.latestUsedAt - a.latestUsedAt;
    });
  return { folders, temporary: sortGroupSessions(temporary) };
}
export function resolveActiveSession(rows, activeSessionId) {
  const selected = rows.find(row => row.sessionId === activeSessionId && !row.hidden);
  if (selected) return { rows, selected };
  const temporary = newSession();
  return { rows: [temporary, ...rows], selected: temporary };
}

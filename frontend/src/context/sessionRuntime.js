import { designSnapshot, restoredDesign, hasDesignChanges, sessionWithUsageName, deleteSessions } from '../data/designSessions.js';
import { nexusReducer, hardwareRequestOptions } from './nexusReducer.js';
import { safeModuleName } from '../data/sessionStorage.js';

export function createSessionRuntimeStore({ baseState, globalConfig, persist, saveBundle, onChange = () => {}, onError = () => {}, onTaskComplete = () => {}, fetchImpl = (...args) => fetch(...args) }) {
  const runtimes = new Map();
  let rows = [];
  let activeId = null;
  let config = globalConfig;
  let writeQueue = Promise.resolve();
  let saveTimer;

  const alive = runtime => runtimes.get(runtime.sessionId) === runtime;
  const publish = () => onChange({ rows, activeId, state: runtimes.get(activeId)?.stateRef.current });
  const syncRow = runtime => {
    rows = rows.map(row => row.sessionId === runtime.sessionId ? {
      ...row, snapshot: designSnapshot(runtime.stateRef.current, { live: true }), taskStatus: runtime.taskStatus,
    } : row);
  };
  const flush = () => {
    clearTimeout(saveTimer);
    // Read at execution time: a storage await must never overwrite newer streamed chunks or metadata.
    const write = writeQueue.catch(() => {}).then(() => persist(rows.map(row => ({ ...row, snapshot: row.snapshot ? designSnapshot(row.snapshot) : null,
      taskStatus: row.taskStatus?.status === 'running' ? { status: 'interrupted', label: '请求已中断，请重新执行' } : row.taskStatus })), activeId));
    writeQueue = write;
    write.then(() => onError(''), () => onError('本地会话保存失败；请保留当前页面并重试，内容尚未可靠保存。'));
    return write;
  };
  const scheduleSave = () => { clearTimeout(saveTimer); saveTimer = setTimeout(() => { void flush().catch(() => {}); }, 200); };
  const changed = runtime => { syncRow(runtime); publish(); scheduleSave(); };

  const autoSave = runtime => {
    for (const message of runtime.stateRef.current.messages || []) {
      if (!['rtl', 'tb'].includes(message.kind) || message.status !== 'complete' || !message.code || !message.saveDestination || runtime.savedEvents.has(message.id)) continue;
      const destination = message.saveDestination;
      const bundle = { generation_id: message.saveId || message.id,
        module_name: safeModuleName((message.kind === 'tb' ? message.saveRTL : message.code)?.match(/\bmodule\s+(\w+)/)?.[1] || message.saveIR?.module_name),
        rtl_language: message.rtlLanguage || 'verilog', rtl: message.kind === 'tb' ? message.saveRTL : message.code,
        ...(message.kind === 'tb' ? { tb: message.code } : {}), ...(message.saveIR ? { ir: message.saveIR } : {}) };
      runtime.savedEvents.add(message.id);
      runtime.savedDestinations.set(message.id, destination);
      const update = saveResult => {
        runtime.stateRef.current = nexusReducer(runtime.stateRef.current, { type: 'UPDATE_MESSAGE', id: message.id,
          payload: { saveDestination: undefined, autoSaveManaged: true, saveResult } });
      };
      update({ status: 'pending', text: '正在保存设计…' });
      const pending = Promise.resolve().then(() => saveBundle(destination.apiUrl || runtime.stateRef.current.apiUrl, destination, bundle)).then(
        result => ({ status: 'success', text: `已保存至 ${result.path}` }),
        error => ({ status: 'error', text: `保存失败：${error.message} 代码仍可复制。`, destination, bundle }),
      ).then(result => { if (alive(runtime)) { update(result); changed(runtime); } });
      runtime.pendingSaves.add(pending);
      void pending.finally(() => runtime.pendingSaves.delete(pending));
    }
  };
  const get = row => {
    let runtime = runtimes.get(row.sessionId);
    if (!runtime) {
      runtime = { sessionId: row.sessionId, stateRef: { current: restoredDesign({ ...baseState, ...config }, row.snapshot || {}) },
        requestSeq: 0,
        requestLock: { current: false }, controllers: { current: new Set() }, saveDestination: { current: null }, savedEvents: new Set(), savedDestinations: new Map(), pendingSaves: new Set(), taskStatus: row.taskStatus?.status === 'running' ? { status: 'interrupted', label: '请求已中断，请重新执行' } : row.taskStatus };
      runtime.isCurrent = () => alive(runtime);
      runtime.isTokenCurrent = token => alive(runtime) && runtime.requestSeq === token;
      runtime.dispatch = action => {
        if (!alive(runtime)) return;
        if (action.token !== undefined && action.token !== runtime.requestSeq) return;
        const previous = runtime.stateRef.current;
        runtime.stateRef.current = nexusReducer(previous, action);
        if (hasDesignChanges(previous, runtime.stateRef.current)) rows = rows.map(item => item.sessionId === runtime.sessionId ? sessionWithUsageName({ ...item, lastUsedAt: Date.now() }) : item);
        if (action.type === 'SET_PROCESSING' && !action.payload) {
          runtime.requestLock.current = false;
          runtime.controllers.current.clear();
        }
        if (!runtime.requestLock.current && !runtime.stateRef.current.isProcessing && !runtime.stateRef.current.simRunning && runtime.taskStatus?.status === 'running') {
          const recentMessages = runtime.stateRef.current.messages.slice(runtime.requestStart || 0);
          const failed = recentMessages.some(message => message.status === 'error');
          const latestEvent = [...recentMessages].reverse().find(message => message.kind);
          runtime.taskStatus = { status: failed ? 'error' : 'complete', label: failed ? '任务失败' : '任务完成' };
          onTaskComplete({
            sessionId: runtime.sessionId,
            status: failed ? 'error' : 'complete',
            summary: latestEvent?.content || (failed ? '任务执行失败，请查看详情。' : '硬件设计任务已完成。'),
          });
        }
        autoSave(runtime);
        changed(runtime);
      };
      runtime.begin = () => {
        const state = runtime.stateRef.current;
        if (!alive(runtime) || runtime.requestLock.current || state.isProcessing || state.simRunning) return false;
        runtime.requestSeq += 1;
        runtime.requestLock.current = true;
        runtime.requestStart = state.messages.length;
        runtime.taskStatus = { status: 'running', label: '正在生成' };
        changed(runtime);
        return true;
      };
      runtime.fetch = async (url, options = {}) => {
        if (!alive(runtime)) throw new DOMException('会话已结束', 'AbortError');
        const controller = new AbortController();
        runtime.controllers.current.add(controller);
        const abort = () => controller.abort();
        options.signal?.addEventListener('abort', abort, { once: true });
        if (options.signal?.aborted) controller.abort();
        try {
          const requestOptions = hardwareRequestOptions({ ...runtime.stateRef.current, ...config }, url, options);
          return await fetchImpl(url, { ...requestOptions, signal: controller.signal });
        } finally {
          options.signal?.removeEventListener('abort', abort);
          // Keep streaming-response controllers owned by the runtime until the operation ends.
          if (controller.signal.aborted) runtime.controllers.current.delete(controller);
        }
      };
      runtime.setSaveDestination = destination => { runtime.saveDestination.current = destination; };
      runtime.abort = () => {
        if (!alive(runtime)) return false;
        const state = runtime.stateRef.current;
        const hasPendingMsg = (state.messages || []).some(m => m.kind && (m.status === 'pending' || m.status === 'streaming'));
        const active = runtime.requestLock.current || state.isProcessing || state.simRunning || runtime.controllers.current.size > 0 || hasPendingMsg;
        if (!active) return false;
        const pending = [...runtime.controllers.current];
        runtime.controllers.current.clear();
        for (const controller of pending) {
          try { controller.abort(); } catch { /* ignore */ }
        }
        runtime.requestSeq += 1;
        runtime.requestLock.current = false;
        runtime.taskStatus = { status: 'interrupted', label: '已暂停，可继续运行' };
        for (const msg of state.messages || []) {
          if (msg.kind && (msg.status === 'pending' || msg.status === 'streaming')) {
            runtime.dispatch({ type: 'UPDATE_MESSAGE', id: msg.id, revision: msg.revision, payload: { status: 'cancelled', content: '已暂停，可点击继续。' } });
          }
        }
        runtime.dispatch({ type: 'SET_SIM_RUNNING', payload: false });
        runtime.dispatch({ type: 'SET_PROCESSING', payload: false });
        return true;
      };
      runtime.end = token => {
        if (token !== undefined && token !== runtime.requestSeq) return;
        runtime.requestLock.current = false;
        runtime.controllers.current.clear();
        runtime.dispatch({ type: 'SET_PROCESSING', payload: false });
      };
      runtimes.set(row.sessionId, runtime);
    }
    return runtime;
  };
  return {
    get, flush,
    get rows() { return rows; },
    get activeId() { return activeId; },
    initialize(nextRows, selected) {
      rows = nextRows.map(row => ({ ...row, taskStatus: row.taskStatus?.status === 'running' ? { status: 'interrupted', label: '请求已中断，请重新执行' } : row.taskStatus }));
      this.activate({ ...selected, taskStatus: rows.find(row => row.sessionId === selected.sessionId)?.taskStatus });
    },
    activate(target, { bind = false, acknowledge = false } = {}) {
      if (bind) target = { ...target, sessionId: activeId };
      const existing = rows.find(row => row.sessionId === target.sessionId);
      target = { ...existing, ...target, lastUsedAt: Math.max(existing?.lastUsedAt || 0, target.lastUsedAt || 0), snapshot: existing?.snapshot || target.snapshot };
      rows = existing ? rows.map(row => row.sessionId === target.sessionId ? target : row) : [target, ...rows];
      const runtime = get(target);
      if (acknowledge && runtime.taskStatus?.status === 'complete') runtime.taskStatus = undefined;
      activeId = target.sessionId;
      syncRow(runtime); publish(); scheduleSave();
      return runtime;
    },
    updateRows(nextRows) {
      // UI metadata can originate from an older render; runtime snapshots remain authoritative.
      const requested = new Map(nextRows.map(row => [row.sessionId, row]));
      rows = rows.map(row => requested.has(row.sessionId) ? { ...row, ...requested.get(row.sessionId), lastUsedAt: Math.max(row.lastUsedAt || 0, requested.get(row.sessionId).lastUsedAt || 0) } : { ...row, hidden: true });
      for (const row of nextRows) if (!rows.some(item => item.sessionId === row.sessionId)) rows.push(row);
      for (const runtime of runtimes.values()) syncRow(runtime);
      publish(); scheduleSave();
    },
    async purgeRows(sessionIds) {
      const ids = new Set(sessionIds);
      rows = rows.filter(row => !ids.has(row.sessionId));
      for (const id of ids) runtimes.delete(id);
      publish();
      await deleteSessions([...ids]);
      scheduleSave();
    },
    setGlobalConfig(next) {
      config = { ...config, ...next };
      for (const runtime of runtimes.values()) runtime.stateRef.current = { ...runtime.stateRef.current, ...config };
      publish();
    },
    get globalConfig() { return config; },
  };
}

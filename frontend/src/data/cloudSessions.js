/**
 * Optional cloud session persistence & server capability discovery.
 *
 * - Completely silent and zero-overhead when running locally without Redis.
 * - When the backend has REDIS_URL enabled, automatically merges & syncs
 *   sanitized sessions so sessions survive browser reloads and server rebuilds.
 * - When the backend has NEXUSRTL_API_KEY configured, exposes non-sensitive
 *   metadata so first-time visitors can use the workspace immediately while
 *   still allowing full BYOK override.
 */

export const SERVER_DEFAULT_PROVIDER_ID = 'server-default';
export const SERVER_DEFAULT_SENTINEL = '__SERVER_DEFAULT__';

function baseApi(apiUrl) {
  return String(apiUrl || '/api').replace(/\/+$/, '');
}

async function fetchJsonWithTimeout(url, options = {}, timeoutMs = 3000) {
  if (typeof fetch !== 'function') return null;
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
  try {
    const resp = await fetch(url, { ...options, signal: controller?.signal });
    if (!resp || !resp.ok) return null;
    return await resp.json();
  } catch {
    return null;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

function normalizeTrialProviderName(name) {
  const clean = String(name || '').trim();
  if (!clean || ['DeepSeek default', 'DeepSeek 云端默认', '云端默认模型'].includes(clean)) {
    return '试用';
  }
  return clean;
}

export async function fetchServerCapabilities(apiUrl) {
  const data = await fetchJsonWithTimeout(`${baseApi(apiUrl)}/health`, { method: 'GET' }, 2500);
  if (!data || typeof data !== 'object') return null;
  return {
    redisEnabled: Boolean(data.redis?.enabled && data.redis?.status === 'ok'),
    iverilogAvailable: Boolean(data.iverilog?.available),
    serverLlm: data.server_llm?.configured
      ? {
          configured: true,
          providerName: normalizeTrialProviderName(data.server_llm.provider_name),
          modelName: data.server_llm.model_name || 'deepseek-flash',
          apiProtocol: data.server_llm.api_protocol || 'chat_completions',
          trialLimitFlows: data.server_llm.trial_limit_flows || 1,
        }
      : { configured: false },
  };
}

export function buildServerDefaultProvider(serverLlm) {
  if (!serverLlm?.configured) return null;
  const model = serverLlm.modelName || 'deepseek-flash';
  return {
    id: SERVER_DEFAULT_PROVIDER_ID,
    name: normalizeTrialProviderName(serverLlm.providerName),
    apiUrl: SERVER_DEFAULT_SENTINEL,
    apiKey: SERVER_DEFAULT_SENTINEL,
    apiProtocol: serverLlm.apiProtocol || 'chat_completions',
    models: [model],
    selectedModel: model,
    isServerDefault: true,
  };
}

export async function fetchCloudSessions(apiUrl) {
  const data = await fetchJsonWithTimeout(`${baseApi(apiUrl)}/cloud-sessions`, { method: 'GET' }, 3500);
  if (!data || !data.enabled || !Array.isArray(data.sessions)) {
    return { enabled: false, sessions: [], activeSessionId: null };
  }
  return {
    enabled: true,
    sessions: data.sessions,
    activeSessionId: data.active_session_id || null,
  };
}

export function syncCloudSessions(apiUrl, rows, activeSessionId) {
  if (!Array.isArray(rows) || !rows.length) return Promise.resolve(null);
  return fetchJsonWithTimeout(
    `${baseApi(apiUrl)}/cloud-sessions`,
    {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        sessions: rows,
        active_session_id: activeSessionId || null,
      }),
    },
    4000,
  );
}

export function deleteCloudSessions(apiUrl, sessionIds) {
  const ids = [...new Set(sessionIds || [])].filter(Boolean);
  if (!ids.length) return Promise.resolve();
  return Promise.allSettled(
    ids.map(id =>
      fetchJsonWithTimeout(
        `${baseApi(apiUrl)}/cloud-sessions/${encodeURIComponent(id)}`,
        { method: 'DELETE' },
        3000,
      ),
    ),
  );
}

function isBlankPlaceholderSession(row) {
  if (!row || row.project || row.customName) return false;
  const snap = row.snapshot;
  if (!snap) return true;
  const hasUserMsg = (snap.messages || []).some(m => m && (m.role === 'user' || m.kind === 'user'));
  return !hasUserMsg && !snap.nlInput && !snap.backendIR && !snap.rtlCode;
}

export function mergeLocalAndCloudSessions(localRows = [], cloudRows = []) {
  if (!cloudRows.length) return localRows;
  const byId = new Map();
  const filteredLocal = localRows.filter(row => !(cloudRows.length > 0 && isBlankPlaceholderSession(row)));
  for (const row of [...cloudRows, ...filteredLocal]) {
    if (!row?.sessionId) continue;
    const prev = byId.get(row.sessionId);
    if (!prev) {
      byId.set(row.sessionId, row);
      continue;
    }
    const prevTs = Number(prev.lastUsedAt) || 0;
    const nextTs = Number(row.lastUsedAt) || 0;
    if (nextTs > prevTs) {
      byId.set(row.sessionId, row);
    } else if (nextTs === prevTs) {
      const prevMsgs = prev.snapshot?.messages?.length || 0;
      const nextMsgs = row.snapshot?.messages?.length || 0;
      if (nextMsgs > prevMsgs) byId.set(row.sessionId, row);
    }
  }
  return [...byId.values()].sort((a, b) => (Number(b.lastUsedAt) || 0) - (Number(a.lastUsedAt) || 0));
}

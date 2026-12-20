import { safeUuid } from './uuid.js';
export function generationId() {
  return `${new Date().toISOString().replace(/[^0-9]/g, '').slice(0, 14)}-${safeUuid()}`;
}

export function safeModuleName(name) {
  const safe = String(name || 'hardware').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 60);
  return /^[a-zA-Z0-9]/.test(safe) ? safe : `module${safe}`;
}

export async function storageRequest(apiUrl, route = '/config', body, method) {
  const token = localStorage.getItem('auth_token');
  const response = await fetch(`${apiUrl}/storage${route}`, {
    method: method || (body ? 'POST' : 'GET'),
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const result = await response.json();
  if (!response.ok) {
    const err = new Error(typeof result.detail === 'string' ? result.detail : '存储请求失败，请检查后端连接。');
    err.status = response.status;
    throw err;
  }
  return result;
}

export function openFolderInExplorer(apiUrl, payload) {
  return storageRequest(apiUrl, '/open-folder', payload, 'POST');
}

export async function saveBrowserBundle(project, bundle, authorize = false) {
  const directory = project.directoryHandle;
  if (!directory) throw new Error('历史项目尚未授权，请重新选择项目文件夹，或明确选择后端默认保存。');
  if (directory.queryPermission) {
    let permission = await directory.queryPermission({ mode: 'readwrite' });
    if (permission !== 'granted' && authorize) permission = await directory.requestPermission({ mode: 'readwrite' });
    if (permission !== 'granted') throw new Error('文件夹写入权限不足，请点击重新授权并重试。');
  }
  const name = safeModuleName(bundle.module_name);
  const version = `${name}_${bundle.generation_id}`;
  for (const [subdir, suffix, content] of [['src', bundle.rtl_language === 'systemverilog' ? '.sv' : '.v', bundle.rtl], ['ir', '.ir.json', bundle.ir], ['tb', '_tb.sv', bundle.tb]]) {
    if (content == null) continue;
    const child = await directory.getDirectoryHandle(subdir, { create: true });
    const filename = `${version}${suffix}`;
    const text = typeof content === 'string' ? content : JSON.stringify(content, null, 2);
    try {
      const existing = await child.getFileHandle(filename);
      if (await (await existing.getFile()).text() === text) continue;
      throw new Error(`文件 ${filename} 已存在且内容不同，未覆盖。`);
    } catch (error) { if (error.name !== 'NotFoundError') throw error; }
    const file = await child.getFileHandle(filename, { create: true });
    const writer = await file.createWritable();
    try { await writer.write(text); await writer.close(); }
    catch (error) { await writer.abort().catch(() => {}); throw error; }
  }
  return { path: `浏览器所选文件夹：${project.path} / src、ir、tb（按实际内容）` };
}

export async function saveBundle(apiUrl, destination, bundle, authorize = false) {
  if (destination?.project) return saveBrowserBundle(destination.project, bundle, authorize);
  const config = destination?.config;
  if (!config) throw new Error('生成开始时未读取到后端保存位置，请明确选择后端默认保存后重试。');
  return storageRequest(apiUrl, '/sessions', { ...bundle, root_id: config.root_id });
}

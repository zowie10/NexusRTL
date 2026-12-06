const KEY = 'nexus_project_history_v1';
export function loadProjectHistory(storage = localStorage) {
  try {
    const value = JSON.parse(storage.getItem(KEY) || 'null');
    const projects = (Array.isArray(value?.projects) ? value.projects : [])
      .filter(p => p && typeof p.name === 'string' && typeof p.path === 'string');
    return { projects, activeProject: projects.find(p => p.path === value?.activePath) || null };
  } catch { return { projects: [], activeProject: null }; }
}
export function saveProjectHistory(projects, activeProject, storage = localStorage) {
  // FileSystemDirectoryHandle is not JSON-serializable; save only sidebar metadata.
  storage.setItem(KEY, JSON.stringify({ version: 1, activePath: activeProject?.path || null,
    projects: projects.map(({ name, path, updated, pinned }) => ({ name, path, updated, ...(pinned ? { pinned: true } : {}) })) }));
}
export function orderProjects(projects) {
  return [...projects].sort((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)));
}

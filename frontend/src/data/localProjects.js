import { safeUuid } from './uuid.js';
export async function createLocalProject(parent, name) {
  if (!parent) throw new Error('请先点击浏览，选择项目保存文件夹。');
  if (!/^[a-zA-Z0-9_-]+$/.test(name) || /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i.test(name)) {
    throw new Error('请输入有效项目名称，不能使用系统保留名称。');
  }
  try {
    await parent.getDirectoryHandle(name);
    throw new Error('该文件夹中已存在同名项目，请更换项目名称。');
  } catch (error) {
    if (error.name !== 'NotFoundError') throw error;
  }
  const directory = await parent.getDirectoryHandle(name, { create: true });
  const projectId = safeUuid();
  try {
    for (const child of ['src', 'ir', 'tb']) await directory.getDirectoryHandle(child, { create: true });
    const file = await directory.getFileHandle('nexusrtl.project.json', { create: true });
    const writer = await file.createWritable();
    try {
      await writer.write(JSON.stringify({ name, projectId, version: 1, subdirs: ['src', 'ir', 'tb'] }, null, 2));
      await writer.close();
    } catch (error) { await writer.abort().catch(() => {}); throw error; }
  } catch {
    throw new Error(`项目文件夹「${name}」已创建，但初始化未完成。请检查文件夹权限和磁盘空间。`);
  }
  return { name, projectId, path: `${parent.name}/${name}`, directoryHandle: directory, subdirs: ['src', 'ir', 'tb'] };
}

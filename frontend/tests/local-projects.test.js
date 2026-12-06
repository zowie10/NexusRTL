import test from 'node:test';
import assert from 'node:assert/strict';
import { createLocalProject } from '../src/data/localProjects.js';

function folder(name) {
  const children = new Map();
  const files = new Map();
  return { name, children, files,
    async getDirectoryHandle(child, options) {
      if (!children.has(child)) {
        if (!options?.create) throw new DOMException('missing', 'NotFoundError');
        children.set(child, folder(child));
      }
      return children.get(child);
    },
    async getFileHandle(file) {
      return { async createWritable() { return {
        async write(value) { files.set(file, value); }, async close() {}, async abort() {},
      }; } };
    },
  };
}
test('creates project in the selected handle with folders and manifest', async () => {
  const selected = folder('Chosen Folder');
  const result = await createLocalProject(selected, 'alu_16bit');
  assert.equal(result.directoryHandle, selected.children.get('alu_16bit'));
  assert.deepEqual([...result.directoryHandle.children.keys()], ['src', 'ir', 'tb']);
  assert.equal(JSON.parse(result.directoryHandle.files.get('nexusrtl.project.json')).name, 'alu_16bit');
});
test('does not overwrite an existing project', async () => {
  const selected = folder('Chosen Folder');
  const existing = await selected.getDirectoryHandle('alu', { create: true });
  existing.files.set('existing.txt', 'preserve');
  await assert.rejects(createLocalProject(selected, 'alu'), /同名项目/);
  assert.deepEqual([...existing.files], [['existing.txt', 'preserve']]);
});
test('rejects missing selection, traversal and reserved names', async () => {
  await assert.rejects(createLocalProject(null, 'alu'), /浏览/);
  for (const name of ['../outside', 'CON', 'a/b']) await assert.rejects(createLocalProject(folder('parent'), name), /有效项目名称/);
});
test('reports partial initialization instead of claiming success', async () => {
  const selected = folder('parent');
  const create = selected.getDirectoryHandle;
  selected.getDirectoryHandle = async (...args) => {
    const project = await create(...args);
    project.getFileHandle = async () => { throw new DOMException('denied', 'NotAllowedError'); };
    return project;
  };
  await assert.rejects(createLocalProject(selected, 'alu'), /初始化未完成/);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { safeModuleName, saveBrowserBundle, storageRequest } from '../src/data/sessionStorage.js';

function directory(permission = 'granted') {
  const files = new Map();
  return { files, queryPermission: async () => permission, requestPermission: async () => 'granted',
    getDirectoryHandle: async subdir => ({ getFileHandle: async (name, options) => {
      const key = `${subdir}/${name}`;
      if (!files.has(key) && !options?.create) throw Object.assign(new Error(), { name: 'NotFoundError' });
      return { getFile: async () => ({ text: async () => files.get(key) }), createWritable: async () => ({ write: async text => files.set(key, text), close: async () => {}, abort: async () => {} }) };
    } }) };
}
const bundle = { generation_id: 'generation-1', module_name: 'counter', rtl: 'module counter; endmodule', ir: { module_name: 'counter' } };

test('browser project writes actual design into src/ir and retries idempotently', async () => {
  const handle = directory();
  const project = { path: 'picked/counter', directoryHandle: handle };
  const result = await saveBrowserBundle(project, bundle);
  assert.match(result.path, /picked\/counter/);
  assert.equal(handle.files.get('src/counter_generation-1.v'), bundle.rtl);
  assert.equal(handle.files.size, 2);
  await saveBrowserBundle(project, bundle);
  await assert.rejects(saveBrowserBundle(project, { ...bundle, rtl: 'changed' }), /未覆盖/);
});

test('SystemVerilog RTL saves with sv extension and keeps testbench separate', async () => {
  const handle = directory();
  await saveBrowserBundle({ directoryHandle: handle }, { ...bundle, rtl_language: 'systemverilog', tb: 'module counter_tb; endmodule' });
  assert.equal(handle.files.get('src/counter_generation-1.sv'), bundle.rtl);
  assert.equal(handle.files.has('src/counter_generation-1.v'), false);
  assert.equal(handle.files.get('tb/counter_generation-1_tb.sv'), 'module counter_tb; endmodule');
});

test('missing historical handle and denied auto permission never pretend to save', async () => {
  await assert.rejects(saveBrowserBundle({ path: 'history' }, bundle), /尚未授权/);
  const handle = directory('prompt');
  await assert.rejects(saveBrowserBundle({ directoryHandle: handle }, bundle), /权限不足/);
  assert.equal(handle.files.size, 0);
  await saveBrowserBundle({ path: 'authorized', directoryHandle: handle }, bundle, true);
  assert.equal(handle.files.size, 2);
});

test('backend failures and safe module naming', async () => {
  globalThis.localStorage = { getItem: () => null };
  const old = globalThis.fetch;
  globalThis.fetch = async () => ({ ok: false, json: async () => ({ detail: '保存位置已改变' }) });
  try { await assert.rejects(storageRequest('/api'), /保存位置已改变/); }
  finally { globalThis.fetch = old; }
  assert.equal(safeModuleName('../../bad'), 'module______bad');
});

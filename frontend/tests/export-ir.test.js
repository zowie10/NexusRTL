import test from 'node:test';
import assert from 'node:assert/strict';
import { exportIRFile } from '../src/data/exportIR.js';
test('exports the complete supplied IR as parseable JSON', async () => {
  const ir = { module: { name: 'alu' }, interface: { inputs: [{ name: 'a', signed: false }] }, behavior: { expression: 'a+b' } };
  let content, filename, closed = false;
  await exportIRFile(ir, 'alu.ir.json', { async showSaveFilePicker(options) {
    filename = options.suggestedName;
    return { async createWritable() { return { async write(blob) { content = await blob.text(); }, async close() { closed = true; } }; } };
  } });
  assert.equal(filename, 'alu.ir.json'); assert.deepEqual(JSON.parse(content), ir); assert.ok(closed);
});
test('cancel does not save or fall back to download', async () => {
  assert.equal(await exportIRFile({}, 'ir.json', { async showSaveFilePicker() { throw new DOMException('cancel', 'AbortError'); } }), false);
});
test('write failure aborts and reports failure', async () => {
  let aborted = false;
  await assert.rejects(exportIRFile({}, 'ir.json', { async showSaveFilePicker() { return { async createWritable() { return {
    async write() { throw new Error('disk full'); }, async abort() { aborted = true; },
  }; } }; } }), /disk full/);
  assert.ok(aborted);
});
test('download fallback removes its link and revokes the object URL', async () => {
  let clicked = false, removed = false, revoked = false;
  const anchor = { click() { clicked = true; }, remove() { removed = true; } };
  await exportIRFile({}, 'ir.json', {
    URL: { createObjectURL: () => 'blob:test', revokeObjectURL() { revoked = true; } },
    document: { createElement: () => anchor, body: { appendChild() {} } }, setTimeout(fn) { fn(); },
  });
  assert.equal(anchor.download, 'ir.json'); assert.ok(clicked && removed && revoked);
});

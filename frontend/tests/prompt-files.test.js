import test from 'node:test';
import assert from 'node:assert/strict';
import { readPromptFile } from '../src/data/promptFiles.js';
test('reads Chinese UTF-8 and normalizes line endings', async () => {
  assert.equal(await readPromptFile(new File(['\uFEFF设计计数器\r\n同步复位'], 'prompt.TXT')), '设计计数器\n同步复位');
});
test('supports UTF-16 BOM and GBK Chinese text', async () => {
  assert.equal(await readPromptFile(new File([new Uint8Array([255,254,45,78,135,101])], 'p.txt')), '中文');
  assert.equal(await readPromptFile(new File([new Uint8Array([214,208,206,196])], 'p.txt')), '中文');
});
test('rejects empty, oversized, non-TXT and binary documents', async () => {
  for (const file of [new File(['  '], 'p.txt'), new File(['x'], 'p.pdf'), new File([new Uint8Array([0,1])], 'p.txt'), new File([new Uint8Array(1024*1024+1)], 'p.txt')]) {
    await assert.rejects(readPromptFile(file));
  }
});

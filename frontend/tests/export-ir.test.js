import test from 'node:test';
import assert from 'node:assert/strict';
import { exportIRFile, exportIRLongImage } from '../src/data/exportIR.js';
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

test('exports structured Hardware IR as a full long PNG image without clipping', async () => {
  const texts = [];
  let clicked = false, removed = false, revoked = false, scaled = false, canvasHeight = 0;
  const anchor = { click() { clicked = true; }, remove() { removed = true; } };
  const mockCtx = {
    font: '',
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    shadowColor: '',
    shadowBlur: 0,
    shadowOffsetY: 0,
    measureText: text => ({ width: String(text).length * 7.5 }),
    scale() { scaled = true; },
    fillRect() {},
    beginPath() {},
    moveTo() {},
    lineTo() {},
    arc() {},
    arcTo() {},
    closePath() {},
    fill() {},
    stroke() {},
    save() {},
    restore() {},
    clip() {},
    fillText(text) { texts.push(String(text)); },
  };
  const makeCanvas = () => {
    const canvas = {
      width: 0,
      height: 0,
      getContext: () => ({ ...mockCtx, canvas }),
      toBlob(cb, type) {
        canvasHeight = this.height;
        cb(new Blob(['png-bytes'], { type }));
      },
    };
    return canvas;
  };
  const state = {
    moduleName: 'TopModule',
    interfaceDefs: [
      { id: '1', signalName: 'clk', bitWidth: '1', direction: 'input', signed: null, cdc: '—' },
      { id: '2', signalName: 'x', bitWidth: '1', direction: 'input', signed: false, cdc: '—' },
      { id: '3', signalName: 'z', bitWidth: '1', direction: 'output', signed: null, cdc: '—' },
    ],
    fsmDetails: {
      pipeline_stages: 0,
      initial_state: '000',
      clock_name: 'clk',
      clock_edge: 'posedge',
      reset_name: '',
      fsm_states: [{ name: '000', description: 'dff_xor=0, dff_and=0, dff_or=0', outputs: [{ signal_name: 'z', value: '1' }], default_transition: '001' }],
      fsm_transitions: [{ from_state: '000', to_state: '001', condition: 'x == 1', priority: 1 }],
    },
    controlDataFlow: [{ id: 'ts-1', signalName: 'z', logicExpr: '~(q0 | q1 | q2)', triggerCondition: 'always_comb' }],
    constraints: [{ id: 'c1', overflowHandling: 'wrap', resetValue: "3'b000", edgeCase: 'x toggles' }],
    notes: 'Sequential circuit with 3 DFFs and NOR output.',
    exceptionLogic: 'Reset forces 000.',
  };
  const result = await exportIRLongImage(state, { lang: 'zh', dark: true }, {
    URL: { createObjectURL: () => 'blob:ir-png', revokeObjectURL() { revoked = true; } },
    document: { createElement: tag => (tag === 'canvas' ? makeCanvas() : anchor), body: { appendChild() {} } },
    setTimeout(fn) { fn(); },
  });
  assert.equal(result.filename, 'TopModule_ir.png');
  assert.equal(anchor.download, 'TopModule_ir.png');
  assert.ok(clicked && removed && revoked && scaled);
  assert.ok(canvasHeight > 1000, `expected tall 2x long image, got height ${canvasHeight}`);
  assert.ok(texts.some(t => t.includes('TopModule')));
  assert.ok(texts.some(t => t.includes('output')));
  assert.ok(texts.some(t => t.includes('dff_xor=0')));
});

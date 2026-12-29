'use strict';
// Run the scripts as classic browser scripts with just the DOM and canvas
// interfaces needed here. See docs/testing.md for actual browser checks.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const web = path.join(__dirname, '..', 'web');
const index = fs.readFileSync(path.join(web, 'index.html'), 'utf8');

function environment() {
  const nodes = new Map();
  let image, download;
  const noop = () => {};
  const context = {
    createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }),
    putImageData: img => { image = img.data; },
    scale: noop, moveTo: noop, lineTo: noop, stroke: noop, fillText: noop, beginPath: noop,
    arc: noop, fill: noop,
  };
  function element() {
    return {
      children: [], value: '', getAttribute: () => 'true', setAttribute: noop,
      add(child) { if (!this.children.length) this.value = child.value; this.children.push(child); },
      append(...children) { this.children.push(...children); },
      replaceChildren() { this.children = []; },
      getContext: () => context,
      getBoundingClientRect: () => ({ width: 390, height: 440 }),
      click: noop,
    };
  }
  for (const [, id] of index.matchAll(/ id="([^"]+)"/g)) nodes.set(id, element());
  const document = { getElementById: key => nodes.get(key), createElement: element };
  const scope = vm.createContext({
    document, Uint8Array, TextDecoder, TextEncoder, Blob,
    devicePixelRatio: 1, requestAnimationFrame: cb => cb(), setTimeout: noop,
    ResizeObserver: class { observe() {} },
    Option: class { constructor(label, value) { this.value = value; } },
    URL: { createObjectURL(blob) { download = blob; return 'blob:local'; } },
  });
  for (const [, src] of index.matchAll(/<script defer src="([^"]+)"/g)) {
    const code = fs.readFileSync(path.join(web, src), 'utf8');
    vm.runInContext(code, scope, { filename: src });
  }
  return { document, get: document.getElementById, pixels: () => image, download: () => download };
}

test('static viewer draws pulley pixels, rotates, toggles wireframe and exports', async () => {
  const { get, pixels, download } = environment();
  assert.equal(get('result').textContent, 'Watertight');
  const original = pixels();
  assert.ok(original.some(x => x !== 0));
  get('model').onkeydown({ key: 'ArrowUp', preventDefault() {} });
  assert.ok(!Buffer.from(original).equals(Buffer.from(pixels())));
  const turned = pixels();
  get('wire').onclick();
  assert.ok(!Buffer.from(turned).equals(Buffer.from(pixels())));
  get('models').value = 'open-pulley.obj';
  get('models').onchange();
  assert.equal(get('result').textContent, 'Not watertight');
  get('unit').value = 'cm';
  get('unit').onchange();
  get('json').onclick();
  const report = JSON.parse(await download().text());
  assert.equal(report.unit, 'cm');
  assert.equal(report.issues.boundaryEdges, 22);
  get('html').onclick();
  assert.match(await download().text(), /Not watertight/);
});

test('invalid drops keep the previous result and local OBJ imports replace it', async () => {
  const { document, get } = environment();
  const drop = async file => {
    document.ondrop({ preventDefault() {}, dataTransfer: { files: [file] } });
    await new Promise(resolve => setImmediate(resolve));
  };
  await drop({ name: 'huge.stl', size: 9999999 });
  assert.match(get('error').textContent, /8 MiB/);
  assert.equal(get('result').textContent, 'Watertight');
  const bytes = new TextEncoder().encode('v 0 0 0\nv 1 0 0\nv 0 1 0\nf 1 2 3');
  await drop({ name: 'sheet.obj', size: bytes.length, arrayBuffer: async () => bytes.buffer });
  assert.equal(get('error').hidden, true);
  assert.equal(get('result').textContent, 'Not watertight');
});

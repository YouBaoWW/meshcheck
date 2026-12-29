'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const { mkdtempSync, readFileSync, rmSync, writeFileSync, truncateSync } = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const cwd = path.join(__dirname, '..');
const run = (...args) => spawnSync(process.execPath, ['src/cli.js', ...args], { cwd, encoding: 'utf8' });
const example = name => readFileSync(path.join(cwd, 'examples', name), 'utf8');

test('help and usage', () => {
  assert.match(run('--help').stdout, /Usage/);
  for (const args of [[], ['--bad'], ['--format', 'xml', 'file'], ['--unit', 'yd', 'file'],
    ['--output'], ['--strict', '--strict', 'file'], ['examples/cube.obj', 'other']]) {
    assert.equal(run(...args).status, 2);
  }
});

test('CLI matches committed JSON and HTML, deterministically', () => {
  for (const format of ['json', 'html']) {
    const args = ['--format', format, '--unit', 'mm', '--strict', 'examples/cube.obj'];
    const result = run(...args);
    assert.equal(result.status, 0);
    assert.equal(result.stderr, '');
    assert.equal(result.stdout, example('cube.' + format));
    assert.equal(result.stdout, run(...args).stdout);
  }
});

test('strict mode changes exit status but preserves the report', () => {
  const result = run('--strict', 'examples/open-pulley.obj');
  assert.equal(result.status, 1);
  assert.equal(JSON.parse(result.stdout).issues.boundaryEdges, 22);
  const normal = run('examples/open-pulley.obj');
  assert.equal(normal.status, 0);
  assert.equal(normal.stdout, result.stdout);
});

test('stdout stays clean on missing, truncated and non-file inputs', () => {
  for (const file of ['absent.stl', 'test/fixtures/truncated.stl', 'examples']) {
    const result = run(file);
    assert.equal(result.status, 2);
    assert.match(result.stderr, /^meshcheck: /);
    assert.equal(result.stdout, '');
  }
});

test('HTML output is created exclusively and omits path and object metadata', t => {
  const tmp = mkdtempSync(path.join(os.tmpdir(), 'meshcheck-test-'));
  t.after(() => rmSync(tmp, { recursive: true, force: true }));
  const input = path.join(tmp, 'private.obj');
  writeFileSync(input, 'o <script>alert(1)</script>\n' + example('cube.obj'));
  const output = path.join(tmp, 'report.html');
  const result = run(input, '--format', 'html', '--output', output);
  assert.equal(result.status, 0);
  assert.equal(result.stdout, '');
  assert.equal(run(input, '--output', output).status, 2);
  const text = readFileSync(output, 'utf8');
  assert.match(text, /Watertight/);
  assert.doesNotMatch(text, /private|<script/);
  assert.equal(run(input, '--output', input).status, 2);
  truncateSync(input, 8388609);
  assert.match(run(input).stderr, /8 MiB/);
});

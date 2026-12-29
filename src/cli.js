#!/usr/bin/env node
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { inspect, limits, units } = require('./meshcheck.js');
const { html, json } = require('./report.js');

const help = `Usage: meshcheck [options] FILE.obj|FILE.stl
  --format json|html               Output format (default json)
  --unit unitless|mm|cm|m|in       Label only, no conversion
  --output PATH                    Create a new file instead of stdout
  --strict                         Exit 1 for a failed watertight check
  -h, --help                       Show this guide
Use -- before a filename starting with a dash. Input limit 8 MiB.
Exit 0 for a completed inspection, 2 for usage or input/output errors.
`;

function options(argv) {
  const opts = { format: 'json', unit: 'unitless' };
  const supplied = new Set();
  const files = [];
  while (argv.length) {
    const arg = argv.shift();
    if (arg === '--') {
      files.push(...argv);
      break;
    }
    if (!arg.startsWith('-')) {
      files.push(arg);
      continue;
    }
    if (supplied.has(arg)) throw new Error('Repeated option');
    supplied.add(arg);
    if (arg === '--strict') opts.strict = true;
    else if (['--format', '--unit', '--output'].includes(arg)) {
      const value = argv.shift();
      if (!value || value.startsWith('--')) throw new Error('Missing value for ' + arg);
      opts[arg.slice(2)] = value;
    } else throw new Error('Unknown option. Try --help');
  }
  if (files.length !== 1) throw new Error('Expected one mesh path. Try --help');
  if (!units.includes(opts.unit)) throw new Error('Unknown unit. Try --help');
  if (!['json', 'html'].includes(opts.format)) throw new Error('Expected json or html');
  return { ...opts, file: files[0] };
}

// Bound the read itself even if the file grows between fstat and read.
function readMesh(file) {
  const fd = fs.openSync(file, fs.constants.O_RDONLY | (fs.constants.O_NONBLOCK || 0));
  try {
    const stat = fs.fstatSync(fd);
    if (!stat.isFile()) throw new Error('Expected a regular file');
    if (stat.size > limits.bytes) throw new Error('File exceeds 8 MiB');
    const data = Buffer.alloc(stat.size + 1);
    let length = 0;
    while (length < data.length) {
      const n = fs.readSync(fd, data, length, data.length - length, null);
      if (!n) break;
      length += n;
    }
    if (length !== stat.size) throw new Error('Input size changed during read');
    return data.subarray(0, length);
  } finally {
    fs.closeSync(fd);
  }
}

function fail(error) {
  console.error('meshcheck: ' + (error.code || error.message));
  process.exitCode = 2;
}

process.stdout.on('error', fail);
try {
  const argv = process.argv.slice(2);
  if (argv.length === 1 && ['--help', '-h'].includes(argv[0])) process.stdout.write(help);
  else {
    const opts = options(argv);
    const { report } = inspect(readMesh(opts.file), path.extname(opts.file).slice(1), opts.unit);
    const result = opts.format === 'html' ? html(report) : json(report);
    if (opts.output) fs.writeFileSync(opts.output, result, { flag: 'wx' });
    else process.stdout.write(result);
    if (opts.strict && !report.watertight) process.exitCode = 1;
  }
} catch (error) {
  fail(error);
}

// Classic scripts work on file:// as well as in Node. No imports or network access.
(function (root) {
  'use strict';
  const limits = Object.freeze({
    bytes: 8 * 1024 * 1024, triangles: 60000, vertices: 180000,
    line: 4096, lines: 600000, corners: 32,
  });

  function check(condition, message) {
    if (!condition) throw new Error(message);
  }

  function coordinate(n) {
    const magnitude = Math.abs(n);
    check(n === 0 || (magnitude >= 1e-30 && magnitude <= 1e12),
      'Expected a finite value, zero or magnitude 1e-30 to 1e12');
    return n === 0 ? 0 : n;
  }

  function decimal(s) {
    check(s.length <= 64 && /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(s),
      'Invalid decimal number');
    const value = Number(s);
    check(value !== 0 || !/[1-9]/.test(s.split(/[eE]/)[0]), 'Number underflow');
    return coordinate(value);
  }

  // Keep source positions until the analysis pass, which performs exact welding.
  function addFace(mesh, indices) {
    check(mesh.faces.length < limits.triangles, 'Triangle limit exceeded');
    mesh.faces.push(indices);
  }

  function binary(view, count) {
    check(count > 0 && count <= limits.triangles, 'Invalid binary triangle count');
    const mesh = { format: 'binary-stl', vertices: [], faces: [] };
    for (let i = 0; i < count; i++) {
      let offset = 84 + i * 50;
      function vector() {
        return [0, 1, 2].map(() => {
          const n = view.getFloat32(offset, true);
          offset += 4;
          return coordinate(n);
        });
      }
      vector(); // Validate normal even though winding comes from the triangle.
      mesh.vertices.push(vector(), vector(), vector());
      addFace(mesh, [3 * i, 3 * i + 1, 3 * i + 2]);
    }
    return mesh;
  }

  function ascii() {
    const mesh = { format: 'ascii-stl', vertices: [], faces: [] };
    let state = 'solid';
    return {
      line([command, ...args]) {
        check(command === state, 'Expected ' + state);
        if (state === 'solid') state = 'facet';
        else if (state === 'facet') {
          check(args.length === 4 && args[0] === 'normal', 'Expected normal and three numbers');
          args.slice(1).forEach(decimal);
          state = 'outer';
        } else if (state === 'outer') {
          check(args.length === 1 && args[0] === 'loop', 'Expected outer loop');
          state = 'vertex';
        } else if (state === 'vertex') {
          check(args.length === 3, 'Expected three vertex coordinates');
          mesh.vertices.push(args.map(decimal));
          if (mesh.vertices.length % 3 === 0) state = 'endloop';
        } else if (state === 'endloop') {
          check(!args.length, 'Unexpected endloop arguments');
          state = 'endfacet';
        } else if (state === 'endfacet') {
          check(!args.length, 'Unexpected endfacet arguments');
          const n = mesh.vertices.length;
          addFace(mesh, [n - 3, n - 2, n - 1]);
          state = 'facet';
        } else state = 'solid';
      },
      feed(tokens) {
        if (state === 'facet' && tokens[0] === 'endsolid') state = 'endsolid';
        this.line(tokens);
      },
      finish() {
        check(state === 'solid', 'Truncated ASCII STL, expected ' + state + ' or closing record');
        return mesh;
      },
    };
  }

  const sub = (a, b) => a.map((n, i) => n - b[i]);
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];

  // A fan is unambiguous only for the strictly convex, planar subset we accept.
  // Test every non-incident vertex against every directed side to reject stars.
  function validatePolygon(points) {
    const [a, b, c] = points;
    const normal = cross(sub(b, a), sub(c, a));
    const length = Math.hypot(...normal);
    const scale = Math.max(...points.map(p => Math.hypot(...sub(p, a))));
    const error = 'Use triangles or strictly convex planar polygons';
    check(length > 0, error);
    const unit = normal.map(n => n / length);
    for (let i = 0; i < points.length; i++) {
      const next = (i + 1) % points.length;
      const edge = sub(points[next], points[i]);
      check(Math.abs(dot(unit, sub(points[i], a))) <= 1e-9 * scale, error);
      for (let j = 0; j < points.length; j++) {
        if (j === i || j === next) continue;
        check(dot(unit, cross(edge, sub(points[j], points[i]))) > 1e-12 * scale ** 2, error);
      }
    }
  }

  function index(s, count) {
    check(/^[+-]?\d+$/.test(s), 'Invalid OBJ index');
    const n = Number(s);
    check(n !== 0 && Math.abs(n) <= count, 'OBJ index out of range');
    return n < 0 ? count + n : n - 1;
  }

  function obj() {
    const mesh = { format: 'obj', vertices: [], faces: [] };
    const counts = { v: 0, vt: 0, vn: 0 };
    return {
      feed([tag, ...args]) {
        if (['g', 'o', 's', 'usemtl', 'mtllib'].includes(tag)) return;
        if (Object.hasOwn(counts, tag)) {
          check(++counts[tag] <= limits.vertices, 'OBJ vertex record limit exceeded');
          check(args.length === 3 || (tag === 'vt' && [1, 2].includes(args.length)),
            'Unexpected number of ' + tag + ' coordinates');
          const point = args.map(decimal);
          if (tag === 'v') mesh.vertices.push(point);
          return;
        }
        check(tag === 'f', 'Unsupported OBJ record');
        check(args.length >= 3 && args.length <= limits.corners, 'A face needs 3–32 corners');
        let style;
        const face = args.map(token => {
          const parts = token.split('/');
          const [v, vt, vn] = parts;
          check(parts.length <= 3 && parts.at(-1) !== '', 'Invalid OBJ corner');
          const pattern = parts.length + (vt ? 't' : '');
          style ??= pattern;
          check(style === pattern, 'Mixed OBJ corner styles in one face');
          if (vt) index(vt, counts.vt);
          if (vn) index(vn, counts.vn);
          return index(v, counts.v);
        });
        if (face.length > 3) validatePolygon(face.map(i => mesh.vertices[i]));
        for (let j = 2; j < face.length; j++) addFace(mesh, [face[0], face[j - 1], face[j]]);
      },
      finish: () => mesh,
    };
  }

  function parse(bytes, extension) {
    check(bytes instanceof Uint8Array, 'Expected Uint8Array input');
    check(bytes.length <= limits.bytes, 'File exceeds 8 MiB');
    const kind = extension.toLowerCase();
    check(['obj', 'stl'].includes(kind), 'Expected an .obj or .stl file');
    if (kind === 'stl' && bytes.length >= 84) {
      const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
      const count = view.getUint32(80, true);
      if (84 + count * 50 === bytes.length) return binary(view, count);
    }
    let text;
    try {
      text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
      check(!/[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(text));
    } catch {
      throw new Error('Invalid UTF-8 text or binary STL size/count mismatch');
    }
    const parser = kind === 'stl' ? ascii() : obj();
    let number = 0;
    for (const match of text.matchAll(/[^\r\n]*(?:\r\n?|\n|$)/g)) {
      const raw = match[0];
      if (!raw) continue;
      check(++number <= limits.lines, 'Too many lines');
      check(raw.length <= limits.line, 'Line ' + number + ' exceeds 4096 characters');
      const line = (kind === 'obj' ? raw.split('#', 1)[0] : raw).trim();
      if (!line) continue;
      try {
        parser.feed((kind === 'stl' ? line.toLowerCase() : line).split(/\s+/));
      } catch (err) {
        throw new Error('Line ' + number + ': ' + err.message);
      }
    }
    const mesh = parser.finish();
    check(mesh.faces.length, 'No triangles found');
    return mesh;
  }

  const api = { parse, limits, sub, dot, cross };
  if (typeof module === 'object') module.exports = api;
  else root.MeshParser = api;
})(globalThis);

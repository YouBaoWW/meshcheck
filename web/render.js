// Orthographic software rasterizer. Depth buffering keeps bores and thin rims
// readable even when very long triangles overlap in screen space.
(function (root) {
  'use strict';

  function render(canvas, model, camera) {
    const { geometry: g, report } = model;
    const { yaw, pitch, zoom, wire } = camera;
    const { width: w, height: h } = canvas.getBoundingClientRect();
    if (!w || !h) return;
    const dpr = Math.min(devicePixelRatio, 2, Math.sqrt(2000000 / (w * h)));
    const width = canvas.width = Math.max(1, Math.round(w * dpr));
    const height = canvas.height = Math.max(1, Math.round(h * dpr));
    const ctx = canvas.getContext('2d');
    const image = ctx.createImageData(width, height);
    const pixels = image.data;
    const depth = new Float32Array(width * height).fill(-Infinity);
    const { min, size } = report.bounds;
    const center = min.map((n, i) => n + size[i] / 2);
    const radius = g.vertices.reduce((r, p) => Math.max(r,
      Math.hypot(p[0] - center[0], p[1] - center[1], p[2] - center[2])
    ), 0) || 1;
    const scale = zoom * Math.min(width * .41, (height - 105 * dpr) * .44) / radius;
    const co = Math.cos(yaw), si = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
    function turn(x, y, z) {
      const y2 = si * x + co * y;
      return [co * x - si * y, -sp * y2 - cp * z, sp * z - cp * y2];
    }
    const screen = g.vertices.map(p => {
      const [x, y, z] = turn(...p.map((v, i) => (v - center[i]) * scale));
      return [width / 2 + x, height / 2 + y, z];
    });

    // Stop pathological stacks of full-screen triangles from freezing the tab.
    let budget = 32000000;
    for (const face of g.faces) {
      const [a, b, c] = face.map(i => screen[i]);
      const left = Math.max(0, Math.floor(Math.min(a[0], b[0], c[0])));
      const right = Math.min(width - 1, Math.ceil(Math.max(a[0], b[0], c[0])));
      const top = Math.max(0, Math.floor(Math.min(a[1], b[1], c[1])));
      const bottom = Math.min(height - 1, Math.ceil(Math.max(a[1], b[1], c[1])));
      if (left > right || top > bottom) continue;
      const [nx, ny, nz] = MeshParser.cross(MeshParser.sub(b, a), MeshParser.sub(c, a));
      if (Math.abs(nz) < 1e-9) continue;
      budget -= (right - left + 1) * (bottom - top + 1);
      if (budget < 0) break;
      const shade = Math.max(0, Math.sign(nz) * (-.38 * nx - .74 * ny + .55 * nz) /
        Math.hypot(nx, ny, nz));
      const light = Math.pow(shade, 8);
      const red = 12 + 52 * shade + 73 * light;
      const green = 84 + 114 * shade + 32 * light;
      const blue = 100 + 96 * shade + 30 * light;
      const factor = wire ? .62 * dpr / Math.abs(nz) : 0;
      const edgeAB = factor * Math.hypot(b[0] - a[0], b[1] - a[1]);
      const edgeAC = factor * Math.hypot(c[0] - a[0], c[1] - a[1]);
      const edgeBC = factor * Math.hypot(c[0] - b[0], c[1] - b[1]);
      for (let y = top; y <= bottom; y++) {
        for (let x = left; x <= right; x++) {
          const u = ((x - a[0]) * (c[1] - a[1]) - (y - a[1]) * (c[0] - a[0])) / nz;
          const v = ((y - a[1]) * (b[0] - a[0]) - (x - a[0]) * (b[1] - a[1])) / nz;
          const t = 1 - u - v;
          if (u < -1e-9 || v < -1e-9 || t < -1e-9) continue;
          const z = a[2] * t + b[2] * u + c[2] * v;
          const pos = y * width + x;
          if (z < depth[pos]) continue;
          depth[pos] = z;
          const ink = wire && (u < edgeAC || v < edgeAB || t < edgeBC) ? .63 : 1;
          pixels[4 * pos] = red * ink;
          pixels[4 * pos + 1] = green * ink;
          pixels[4 * pos + 2] = blue * ink;
          pixels[4 * pos + 3] = 255;
        }
      }
    }
    ctx.putImageData(image, 0, 0);
    ctx.lineCap = 'round';
    for (const [list, color] of [[g.boundary, '#f57611'], [g.nonManifold, '#ed1552'], [g.winding, '#833bdb']]) {
      if (!list.length) continue;
      ctx.strokeStyle = color;
      ctx.lineWidth = 3 * dpr;
      ctx.beginPath();
      for (const [a, b] of list.slice(0, 3000)) {
        ctx.moveTo(screen[a][0], screen[a][1]);
        ctx.lineTo(screen[b][0], screen[b][1]);
      }
      ctx.stroke();
    }
    ctx.fillStyle = '#2455fa';
    for (const i of g.pinched.slice(0, 3000)) {
      ctx.beginPath();
      ctx.arc(screen[i][0], screen[i][1], 4 * dpr, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.scale(dpr, dpr);
    ctx.font = 'bold 12px system-ui';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const ox = 52, oy = h - 56;
    ['X', 'Y', 'Z'].forEach((name, i) => {
      const [x, y] = turn(+(i === 0), +(i === 1), +(i === 2));
      ctx.fillStyle = ctx.strokeStyle = ['#b53843', '#007058', '#245db0'][i];
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(ox, oy);
      ctx.lineTo(ox + 28 * x, oy + 28 * y);
      ctx.stroke();
      ctx.fillText(name, ox + 39 * x, oy + 39 * y);
    });
    const capped = [g.boundary, g.nonManifold, g.winding, g.pinched].some(v => v.length > 3000);
    if (!g.faces.length || budget < 0 || capped) {
      ctx.fillStyle = '#913106';
      ctx.fillText(!g.faces.length ? 'No usable triangles' : 'Partial preview · Full report available', w / 2, 75);
    }
  }
  root.drawMesh = render;
})(globalThis);

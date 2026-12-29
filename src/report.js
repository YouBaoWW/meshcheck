(function (root) {
  'use strict';
  const labels = {
    boundaryEdges: 'Boundary edges', nonManifoldEdges: 'Non-manifold edges',
    windingConflicts: 'Winding conflicts', splitFanVertices: 'Split vertex fans',
    degenerateTriangles: 'Degenerate triangles', duplicateTriangles: 'Duplicate triangles',
  };
  const format = n => String(Number(n.toPrecision(7)));
  const json = report => JSON.stringify(report, null, 2) + '\n';
  const escape = s => String(s).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
  function html(report) {
    const { bounds, issues, samples, watertight, unit } = report;
    const rows = entries => entries.map(([label, value]) =>
      `<tr><th scope="row">${escape(label)}</th><td>${escape(value)}</td></tr>`).join('\n');
    const examples = Object.keys(labels).filter(k => issues[k]).map(k =>
      `<h3>${labels[k]}</h3><pre>${escape(samples[k].map(item => JSON.stringify(item)).join('\n'))}</pre>`
    ).join('');
    return `<!doctype html>
<html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">
<title>MeshCheck inspection</title>
<style>
body{font:16px/1.5 system-ui,sans-serif;color:#152f43;margin:3rem auto;padding:0 5%;max-width:44rem}
h1{font-size:1.2rem}h2{margin-top:2rem}strong{color:${watertight ? '#046749' : '#a33b10'};font-size:2rem}
table{width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums}
th,td{border-bottom:1px solid #d0dee3;text-align:left;padding:.4rem}td{text-align:right}
pre{white-space:pre-wrap;overflow-wrap:anywhere}p{color:#415767}tr,h2,h3{break-inside:avoid}
</style>
<h1>MeshCheck / ${escape(report.format.toUpperCase())}</h1>
<strong>${watertight ? 'Watertight' : 'Not watertight'}</strong>
<p>Strict topology check on exact positions. No intersection, thickness or manufacturing checks.</p>
<h2>Measurements</h2>
<table>${rows([
      ['Unit label', unit],
      ...['min', 'max', 'size'].map(key => [key + ' (X, Y, Z)', bounds[key].map(format).join(', ')]),
      ['Surface area (squared units)', format(report.surfaceArea)],
      ['Unique positions', report.vertices], ['Input triangles', report.triangles],
      ['Analyzed triangles', report.analyzedTriangles], ['Edges', report.edges],
      ['Edge-connected components', report.components],
    ])}</table>
<p>Unit labels do not rescale coordinates. Bounds include all referenced positions. Area and topology exclude duplicates and degenerates.</p>
<h2>Diagnostics</h2><table>${rows(Object.entries(labels).map(([key, label]) => [label, issues[key]]))}</table>
${examples ? '<h2>Examples</h2><p>Up to eight per issue. Edges use XYZ endpoints. Triangle numbers start at 1 after triangulation.</p>' + examples : ''}
</html>
`;
  }
  const api = { json, html, labels, format };
  if (typeof module === 'object') module.exports = api;
  else root.MeshReport = api;
})(globalThis);

'use strict';
const byId = id => document.getElementById(id);
const canvas = byId('model');
const models = byId('models');
const units = byId('unit');
const { format, labels } = MeshReport;
let model, camera, pointer, pending = false, revision = 0, current;

function draw() {
  if (pending) return;
  pending = true;
  requestAnimationFrame(() => {
    pending = false;
    drawMesh(canvas, model, camera);
  });
}
function reset() {
  camera = { yaw: -.48, pitch: .60, zoom: 1, wire: byId('wire').getAttribute('aria-pressed') === 'true' };
  draw();
}
function populate(id, rows) {
  const container = byId(id);
  container.replaceChildren();
  for (const [key, value] of Object.entries(rows)) {
    const dt = document.createElement('dt'), dd = document.createElement('dd');
    dt.textContent = labels[key] || key;
    dd.textContent = value;
    if (id === 'issues' && value) dt.className = dd.className = 'flag ' + key;
    container.append(dt, dd);
  }
}
function show(bytes, name, local) {
  const next = MeshCheck.inspect(bytes, name.split('.').pop(), units.value);
  model = next;
  byId('error').hidden = true;
  byId('local')?.remove();
  current = local ? '' : name;
  if (local) {
    const option = new Option(name, '');
    option.id = 'local';
    models.add(option);
  }
  models.value = current;
  const r = model.report;
  byId('result').textContent = r.watertight ? 'Watertight' : 'Not watertight';
  byId('result').className = r.watertight ? '' : 'fail';
  const [X, Y, Z] = r.bounds.size.map(format);
  populate('size', { X, Y, Z });
  populate('stats', {
    'Unique positions': r.vertices, 'Input triangles': r.triangles,
    'Analyzed triangles': r.analyzedTriangles, 'Components': r.components,
    'Area (units²)': format(r.surfaceArea),
  });
  populate('issues', r.issues);
  reset();
}
function sample() {
  ++revision;
  if (models.value) show(new TextEncoder().encode(examples[models.value]), models.value, false);
}
async function load(files) {
  const request = ++revision;
  try {
    if (files.length !== 1 || !/\.(stl|obj)$/i.test(files[0].name)) throw new Error('Choose one STL or OBJ file');
    const file = files[0];
    if (file.size > MeshCheck.limits.bytes) throw new Error('File exceeds 8 MiB');
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (request === revision) show(bytes, file.name, true);
  } catch (err) {
    if (request !== revision) return;
    byId('error').textContent = err.message + '. The previous mesh is still displayed.';
    byId('error').hidden = false;
  }
}
for (const key of Object.keys(examples)) models.add(new Option(key, key));
for (const unit of MeshCheck.units) units.add(new Option(unit, unit));
models.onchange = sample;
units.onchange = () => { model.report.unit = units.value; };
byId('open').onclick = () => byId('file').click();
byId('file').onchange = e => {
  if (e.target.files.length) load([...e.target.files]);
  e.target.value = '';
};
document.ondragover = e => e.preventDefault();
document.ondrop = e => {
  e.preventDefault();
  load(e.dataTransfer.files);
};
for (const type of ['json', 'html']) {
  byId(type).onclick = () => {
    const blob = new Blob([MeshReport[type](model.report)], {
      type: type === 'json' ? 'application/json' : 'text/html',
    });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'meshcheck.' + type;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  };
}
function zoom(factor) {
  camera.zoom = Math.max(.25, Math.min(6, camera.zoom * factor));
  draw();
}
function rotate(dx, dy) {
  camera.yaw -= dx * .01;
  camera.pitch += dy * .01;
  draw();
}
canvas.onpointerdown = e => {
  canvas.setPointerCapture(e.pointerId);
  pointer = e;
};
canvas.onpointermove = e => {
  if (pointer?.pointerId !== e.pointerId) return;
  rotate(e.clientX - pointer.clientX, e.clientY - pointer.clientY);
  pointer = e;
};
canvas.onlostpointercapture = () => { pointer = null; };
canvas.onwheel = e => {
  e.preventDefault();
  zoom(e.deltaY < 0 ? 1.1 : 1 / 1.1);
};
canvas.onkeydown = e => {
  const actions = {
    ArrowLeft: () => rotate(-15, 0), ArrowRight: () => rotate(15, 0),
    ArrowUp: () => rotate(0, -15), ArrowDown: () => rotate(0, 15),
    '+': () => zoom(1.2), '-': () => zoom(1 / 1.2), Home: reset,
  };
  if (Object.hasOwn(actions, e.key)) {
    e.preventDefault();
    actions[e.key]();
  }
};
byId('in').onclick = () => zoom(1.2);
byId('out').onclick = () => zoom(1 / 1.2);
byId('reset').onclick = reset;
byId('wire').onclick = () => {
  camera.wire = !camera.wire;
  byId('wire').setAttribute('aria-pressed', String(camera.wire));
  draw();
};
sample();
new ResizeObserver(draw).observe(canvas);

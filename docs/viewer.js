// Instructions for each system.
function system(name) {
  document.documentElement.dataset.os = name;
  document.querySelectorAll('button[data-os]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.os === name));
}
document.querySelectorAll('button[data-os]').forEach((b) => b.addEventListener('click', () => system(b.dataset.os)));
system(document.documentElement.dataset.os);

// A small STL viewer. It paints each separate part of the model with its color.
const COLORS = {
  lid: [0.95, 0.76, 0.31], base: [0.91, 0.51, 0.23], button: [0.85, 0.26, 0.23],
  xiao: [0.2, 0.21, 0.24], zero: [0.13, 0.34, 0.68], usb: [0.12, 0.54, 0.3], metal: [0.74, 0.76, 0.8],
};
// Parts by number of triangles. Over the height `metal`, a board is its connectors.
const MODELS = {
  'xiao-exploded': {
    parts: ['lid', 'base', 'button', 'usb', 'button', 'xiao'], metal: { usb: 19.15, xiao: 18.75 },
    file: 'stl/the-tup-case-exploded.stl', yaw: -0.75, pitch: 0.5,
    label: 'Exploded view of the case: base, XIAO RP2040 board, USB-A module, two buttons and lid',
  },
  'xiao-print': {
    parts: ['lid', 'base', 'button', 'button'],
    file: 'stl/the-tup-case-print.stl', yaw: -0.75, pitch: 0.75,
    label: 'Parts ready to print: base, lid upside down and two buttons',
  },
};
MODELS['zero-exploded'] = {
  ...MODELS['xiao-exploded'], parts: ['lid', 'base', 'zero', 'button', 'usb', 'button'], metal: { usb: 19.15, zero: 18.65 },
  file: 'stl/the-tup-case-zero-exploded.stl',
  label: 'Exploded view of the case: base, RP2040-Zero board, USB-A module, two buttons and lid',
};
MODELS['zero-print'] = { ...MODELS['xiao-print'], file: 'stl/the-tup-case-zero-print.stl' };

const root = document.querySelector('.viewer');
const canvas = root.querySelector('canvas');
const message = root.querySelector('.msg');
const gl = canvas.getContext('webgl', { antialias: true });
const loaded = {};
let board = 'xiao', view = 'exploded', started = false;
let current = null, yaw = 0, pitch = 0, zoom = 1, pending = false;

function parse(buffer, model) {
  const v = new DataView(buffer), count = v.getUint32(80, true);
  if (buffer.byteLength < 84 + count * 50) throw new Error('incomplete file');
  const points = new Float32Array(count * 9), ids = new Uint32Array(count * 3), index = new Map(), parent = [];
  const find = (a) => { while (parent[a] !== a) a = parent[a] = parent[parent[a]]; return a; };
  for (let t = 0; t < count; t++) {
    for (let k = 0; k < 3; k++) {
      const o = 84 + t * 50 + 12 + k * 12, p = [0, 4, 8].map((d) => v.getFloat32(o + d, true));
      points.set(p, t * 9 + k * 3);
      const key = p.map((x) => Math.round(x * 1000)).join();
      let id = index.get(key);
      if (id === undefined) { id = parent.length; parent.push(id); index.set(key, id); }
      ids[t * 3 + k] = id;
    }
    const a = find(ids[t * 3]);
    parent[find(ids[t * 3 + 1])] = a;
    parent[find(ids[t * 3 + 2])] = a;
  }
  const sizes = new Map();
  for (let t = 0; t < count; t++) { const r = find(ids[t * 3]); sizes.set(r, (sizes.get(r) || 0) + 1); }
  const names = new Map([...sizes].sort((a, b) => b[1] - a[1]).map(([r], i) => [r, model.parts[i] || 'metal']));

  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  points.forEach((x, i) => { min[i % 3] = Math.min(min[i % 3], x); max[i % 3] = Math.max(max[i % 3], x); });
  const center = min.map((x, i) => (x + max[i]) / 2);
  const data = new Float32Array(count * 27), normals = new Float32Array(count * 3);
  for (let t = 0; t < count; t++) {
    const p = points.subarray(t * 9, t * 9 + 9);
    const u = [p[3] - p[0], p[4] - p[1], p[5] - p[2]], w = [p[6] - p[0], p[7] - p[1], p[8] - p[2]];
    const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
    const l = Math.hypot(...n) || 1;
    normals.set(n.map((x) => x / l), t * 3);
    let name = names.get(find(ids[t * 3]));
    if (model.metal?.[name] && Math.max(p[2], p[5], p[8]) > model.metal[name]) name = 'metal';
    for (let k = 0; k < 3; k++) {
      data.set([p[k * 3] - center[0], p[k * 3 + 1] - center[1], p[k * 3 + 2] - center[2],
        n[0] / l, n[1] / l, n[2] / l, ...COLORS[name]], t * 27 + k * 9);
    }
  }
  // Lines where two faces make a corner, but not between the faces of a curve.
  const lines = [], open = new Map();
  for (let t = 0; t < count; t++) {
    for (let k = 0; k < 3; k++) {
      const i = t * 3 + k, j = t * 3 + (k + 1) % 3, a = ids[i], b = ids[j];
      const key = Math.min(a, b) * parent.length + Math.max(a, b), other = open.get(key);
      if (other === undefined) { open.set(key, t); continue; }
      open.delete(key);
      const dot = [0, 1, 2].reduce((sum, d) => sum + normals[t * 3 + d] * normals[other * 3 + d], 0);
      if (dot < CORNER) for (const v of [i, j]) for (let d = 0; d < 3; d++) lines.push(points[v * 3 + d] - center[d]);
    }
  }
  const m = { data, lines: new Float32Array(lines), count: count * 3, radius: Math.hypot(...max.map((x, i) => x - min[i])) / 2 };
  // Size of the first view, to fit it in the canvas.
  const r = rotation(model.yaw, model.pitch);
  m.width = m.height = 0;
  for (let i = 0; i < data.length; i += 9) {
    const [x, y, z] = [0, 1, 2].map((k) => r[k] * data[i] + r[k + 3] * data[i + 1] + r[k + 6] * data[i + 2]);
    const w = 1 - z * DEPTH / m.radius;
    m.width = Math.max(m.width, Math.abs(x) / w);
    m.height = Math.max(m.height, Math.abs(y) / w);
  }
  return m;
}

const DEPTH = 0.175; // perspective
const CORNER = Math.cos(25 * Math.PI / 180);

// Turn around the vertical axis (z), then tilt. Columns: x, y, z of the model.
function rotation(yaw, pitch) {
  const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
  return [cy, sp * sy, -cp * sy, -sy, sp * cy, -cp * cy, 0, cp, sp];
}

let program;
function setup() {
  const shader = (type, source) => { const s = gl.createShader(type); gl.shaderSource(s, source); gl.compileShader(s); return s; };
  program = gl.createProgram();
  gl.attachShader(program, shader(gl.VERTEX_SHADER, `
    attribute vec3 p, n, c; uniform mat3 view; uniform vec3 scale; varying vec3 color;
    void main() {
      vec3 q = view * p, m = view * n;
      float light = 0.52 + 0.4 * max(dot(m, normalize(vec3(-0.4, 0.75, 0.6))), 0.0) + 0.16 * max(dot(m, normalize(vec3(0.8, 0.0, 0.6))), 0.0);
      color = c * light;
      gl_Position = vec4(q.xy * scale.xy, -q.z * scale.z, 1.0 - q.z * scale.z * 0.35 /* DEPTH */);
    }`));
  gl.attachShader(program, shader(gl.FRAGMENT_SHADER, 'precision mediump float; varying vec3 color; void main() { gl_FragColor = vec4(color, 1.0); }'));
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error('WebGL');
  gl.useProgram(program);
  gl.enable(gl.DEPTH_TEST);
  // The faces go a little behind the lines. The lines are not opaque.
  gl.enable(gl.POLYGON_OFFSET_FILL);
  gl.polygonOffset(1, 1);
  gl.blendColor(0, 0, 0, 0.6);
  gl.blendFunc(gl.CONSTANT_ALPHA, gl.ONE_MINUS_CONSTANT_ALPHA);
}

function draw() {
  pending = false;
  const m = loaded[current];
  if (!m) return;
  const ratio = Math.min(devicePixelRatio || 1, 2), w = canvas.clientWidth, h = canvas.clientHeight;
  if (canvas.width !== Math.round(w * ratio) || canvas.height !== Math.round(h * ratio)) {
    canvas.width = Math.round(w * ratio);
    canvas.height = Math.round(h * ratio);
  }
  gl.viewport(0, 0, canvas.width, canvas.height);
  gl.clearColor(0, 0, 0, 0);
  gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  gl.uniformMatrix3fv(gl.getUniformLocation(program, 'view'), false, rotation(yaw, pitch));
  const s = zoom * 0.45 * Math.min(w / m.width, h / m.height); // pixels per mm
  gl.uniform3f(gl.getUniformLocation(program, 'scale'), 2 * s / w, 2 * s / h, 0.5 / m.radius);
  gl.bindBuffer(gl.ARRAY_BUFFER, m.buffer);
  ['p', 'n', 'c'].forEach((name, i) => {
    const a = gl.getAttribLocation(program, name);
    gl.enableVertexAttribArray(a);
    gl.vertexAttribPointer(a, 3, gl.FLOAT, false, 36, i * 12);
  });
  gl.drawArrays(gl.TRIANGLES, 0, m.count);

  const [p, n, c] = ['p', 'n', 'c'].map((name) => gl.getAttribLocation(program, name));
  gl.bindBuffer(gl.ARRAY_BUFFER, m.edges);
  gl.vertexAttribPointer(p, 3, gl.FLOAT, false, 0, 0);
  gl.disableVertexAttribArray(n);
  gl.disableVertexAttribArray(c);
  gl.vertexAttrib3f(n, 0, 0, 0);
  gl.vertexAttrib3f(c, 0.14, 0.16, 0.24);
  gl.enable(gl.BLEND);
  gl.drawArrays(gl.LINES, 0, m.edgeCount);
  gl.disable(gl.BLEND);
}
function redraw() { if (!pending) { pending = true; requestAnimationFrame(draw); } }

function reset() { ({ yaw, pitch } = MODELS[current]); zoom = 1; redraw(); }

function press(attribute, value) {
  document.querySelectorAll(`button[data-${attribute}]`).forEach((b) => b.setAttribute('aria-pressed', b.dataset[attribute] === value));
}

// The board changes the wiring, the case and the commands of the page.
function choose(name) {
  board = name;
  document.documentElement.dataset.board = name;
  press('board', name);
  if (started) show();
}

async function show() {
  const name = `${board}-${view}`;
  current = name;
  press('model', view);
  canvas.setAttribute('aria-label', MODELS[name].label + '. Use the arrow keys to turn it.');
  if (!loaded[name]) {
    message.textContent = 'Loading the model…';
    if (gl) gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    try {
      const r = await fetch(MODELS[name].file);
      if (!r.ok) throw new Error(r.status);
      const m = parse(await r.arrayBuffer(), MODELS[name]);
      m.buffer = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, m.buffer);
      gl.bufferData(gl.ARRAY_BUFFER, m.data, gl.STATIC_DRAW);
      m.edges = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, m.edges);
      gl.bufferData(gl.ARRAY_BUFFER, m.lines, gl.STATIC_DRAW);
      m.edgeCount = m.lines.length / 3;
      delete m.data;
      delete m.lines;
      loaded[name] = m;
    } catch {
      if (current === name) message.textContent = 'The model could not be loaded. You can still download the file.';
      return;
    }
  }
  if (current !== name) return; // another one was chosen meanwhile
  message.textContent = '';
  reset();
}

function turn(dx, dy) { yaw += dx; pitch = Math.max(-1.5, Math.min(1.5, pitch + dy)); redraw(); }
function scale(f) { zoom = Math.max(0.5, Math.min(5, zoom * f)); redraw(); }

document.querySelectorAll('button[data-board]').forEach((b) => b.addEventListener('click', () => {
  // Keep the button in its place when the content over it changes its height.
  const before = b.getBoundingClientRect().top;
  choose(b.dataset.board);
  scrollBy({ top: b.getBoundingClientRect().top - before, behavior: 'instant' });
}));
choose(new URLSearchParams(location.search).get('board') === 'zero' ? 'zero' : 'xiao');

if (!gl) {
  message.textContent = 'This browser cannot show 3D models. You can still download the file.';
} else {
  setup();
  const pointers = new Map();
  let distance = 0;
  canvas.addEventListener('pointerdown', (e) => { canvas.setPointerCapture(e.pointerId); pointers.set(e.pointerId, [e.clientX, e.clientY]); distance = 0; });
  for (const t of ['pointerup', 'pointercancel']) canvas.addEventListener(t, (e) => { pointers.delete(e.pointerId); distance = 0; });
  canvas.addEventListener('pointermove', (e) => {
    const last = pointers.get(e.pointerId);
    if (!last) return;
    if (pointers.size === 1) turn((e.clientX - last[0]) * 0.009, (e.clientY - last[1]) * 0.009);
    pointers.set(e.pointerId, [e.clientX, e.clientY]);
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]);
      if (distance) scale(d / distance);
      distance = d;
    }
  });
  // The wheel scrolls the page, except with Ctrl.
  canvas.addEventListener('wheel', (e) => { if (e.ctrlKey) { e.preventDefault(); scale(Math.exp(-e.deltaY * 0.003)); } }, { passive: false });
  canvas.addEventListener('keydown', (e) => {
    const move = { ArrowLeft: [-0.12, 0], ArrowRight: [0.12, 0], ArrowUp: [0, -0.12], ArrowDown: [0, 0.12] }[e.key];
    if (move) turn(...move); else if (e.key === '+') scale(1.2); else if (e.key === '-') scale(1 / 1.2); else return;
    e.preventDefault();
  });
  new ResizeObserver(redraw).observe(canvas);
  document.querySelectorAll('[data-model]').forEach((b) => b.addEventListener('click', () => { view = b.dataset.model; started = true; show(); }));
  document.querySelector('[data-zoom=in]').addEventListener('click', () => scale(1.25));
  document.querySelector('[data-zoom=out]').addEventListener('click', () => scale(0.8));
  document.querySelector('[data-zoom=reset]').addEventListener('click', reset);
  // Load the first model when it is about to be seen.
  new IntersectionObserver((entries, o) => {
    if (entries.some((e) => e.isIntersecting)) { o.disconnect(); if (!started) { started = true; show(); } }
  }, { rootMargin: '600px' }).observe(root);
}

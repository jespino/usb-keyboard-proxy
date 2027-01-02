// Instructions for each system.
function system(name) {
  document.documentElement.dataset.os = name;
  document.querySelectorAll('button[data-os]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.os === name));
}
document.querySelectorAll('button[data-os]').forEach((b) => b.addEventListener('click', () => system(b.dataset.os)));
system(document.documentElement.dataset.os);

// The 3D viewer uses three.js, like TCAD Studio. The colors are in the STL files.
const exploded = (name, file) => ({
  file, yaw: -0.82, pitch: 0.5,
  label: `Exploded view of the case: base, ${name} board, USB-A module, four wires, two buttons and lid`,
});
const print = (file) => ({
  file, yaw: -0.82, pitch: 0.75, label: 'Parts ready to print: base, lid upside down and two buttons',
});
const MODELS = {
  'xiao-exploded': exploded('XIAO RP2040', 'stl/the-tup-case-exploded.stl'),
  'zero-exploded': exploded('RP2040-Zero', 'stl/the-tup-case-zero-exploded.stl'),
  'xiao-print': print('stl/the-tup-case-print.stl'),
  'zero-print': print('stl/the-tup-case-zero-print.stl'),
};

const root = document.querySelector('.viewer');
const canvas = root.querySelector('canvas');
const message = root.querySelector('.msg');
const loaded = {};
let board = 'xiao', view = 'exploded', started = false, current = null, ready = null, scene3d = null;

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

document.querySelectorAll('button[data-board]').forEach((b) => b.addEventListener('click', () => {
  // Keep the button in its place when the content over it changes its height.
  const before = b.getBoundingClientRect().top;
  choose(b.dataset.board);
  scrollBy({ top: b.getBoundingClientRect().top - before, behavior: 'instant' });
}));
choose(new URLSearchParams(location.search).get('board') === 'zero' ? 'zero' : 'xiao');

async function setup() {
  const [THREE, { OrbitControls }, { STLLoader }] = await Promise.all([
    import('./three/three.module.min.js'), import('./three/OrbitControls.js'), import('./three/STLLoader.js'),
  ]);
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(20, 1, 1, 10000), loader = new STLLoader();
  camera.up.set(0, 0, 1);
  // The same lights as TCAD Studio. One of them follows the camera.
  const head = new THREE.DirectionalLight(0xffffff, 1.6);
  head.position.set(-0.4, 0.6, 1);
  head.target.position.set(0, 0, -1);
  camera.add(head, head.target);
  scene.add(camera, new THREE.HemisphereLight(0xffffff, 0x9aa4b2, 1.6));

  // The wheel scrolls the page, except with Ctrl. This goes before the controls.
  canvas.addEventListener('wheel', (e) => { if (!e.ctrlKey) e.stopImmediatePropagation(); });
  const controls = new OrbitControls(camera, canvas);
  controls.enablePan = false;
  canvas.style.touchAction = 'pan-y'; // on a phone, moving up and down scrolls the page
  const render = () => renderer.render(scene, camera);
  controls.addEventListener('change', render);

  let group = null, fit = 1;
  // Look at the model from a direction. A zoom of 1 makes it fill the canvas.
  const look = (yaw, pitch, zoom) => {
    camera.position.set(Math.cos(pitch) * Math.cos(yaw), Math.cos(pitch) * Math.sin(yaw), Math.sin(pitch));
    camera.lookAt(0, 0, 0);
    const turned = camera.quaternion.clone().invert(), tan = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * 0.9;
    const points = group.children[0].geometry.attributes.position, p = new THREE.Vector3();
    fit = 0;
    for (let i = 0; i < points.count; i++) {
      p.fromBufferAttribute(points, i).applyQuaternion(turned);
      fit = Math.max(fit, p.z + Math.abs(p.y) / tan, p.z + Math.abs(p.x) / tan / camera.aspect);
    }
    controls.minDistance = fit / 5;
    controls.maxDistance = fit * 2;
    camera.position.multiplyScalar(fit / zoom);
    controls.update();
    render();
  };
  const angles = () => {
    const { x, y, z } = camera.position;
    return [Math.atan2(y, x), Math.atan2(z, Math.hypot(x, y)), fit / camera.position.length()];
  };
  const resize = () => {
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
    renderer.setSize(canvas.clientWidth, canvas.clientHeight, false);
    camera.aspect = canvas.clientWidth / canvas.clientHeight;
    camera.updateProjectionMatrix();
    if (group) look(...angles());
  };
  resize();
  new ResizeObserver(resize).observe(canvas);

  return {
    async load(file) {
      const geometry = await loader.loadAsync(file);
      geometry.center();
      const model = new THREE.Group();
      model.add(
        new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({
          vertexColors: geometry.hasColors, roughness: 0.6, metalness: 0.05,
          polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1,
        })),
        new THREE.LineSegments(new THREE.EdgesGeometry(geometry, 25),
          new THREE.LineBasicMaterial({ color: 0x1b2028, transparent: true, opacity: 0.55 })),
      );
      return model;
    },
    show(model) { if (group) scene.remove(group); group = model; if (group) scene.add(group); else render(); },
    look,
    turn(dx, dy) { const [yaw, pitch, zoom] = angles(); look(yaw + dx, Math.max(-1.5, Math.min(1.5, pitch + dy)), zoom); },
    scale(f) { const [yaw, pitch, zoom] = angles(); look(yaw, pitch, Math.max(0.5, Math.min(5, zoom * f))); },
  };
}

function reset() { const { yaw, pitch } = MODELS[current]; scene3d.look(yaw, pitch, 1); }

async function show() {
  const name = `${board}-${view}`;
  current = name;
  started = true;
  press('model', view);
  canvas.setAttribute('aria-label', MODELS[name].label + '. Use the arrow keys to turn it.');
  try {
    if (!loaded[name]) message.textContent = 'Loading the model…';
    const v = await (ready ??= setup());
    if (!loaded[name]) {
      if (current === name) { scene3d = null; v.show(null); }
      loaded[name] = await v.load(MODELS[name].file);
    }
    if (current !== name) return; // another one was chosen meanwhile
    v.show(loaded[name]);
    scene3d = v;
    reset();
    message.textContent = '';
  } catch (e) {
    console.error(e);
    if (current === name) message.textContent = 'The model could not be shown. You can still download the file.';
  }
}

canvas.addEventListener('keydown', (e) => {
  if (!scene3d) return;
  const move = { ArrowLeft: [0.12, 0], ArrowRight: [-0.12, 0], ArrowUp: [0, -0.12], ArrowDown: [0, 0.12] }[e.key];
  if (move) scene3d.turn(...move); else if (e.key === '+') scene3d.scale(1.2); else if (e.key === '-') scene3d.scale(1 / 1.2); else return;
  e.preventDefault();
});
document.querySelectorAll('[data-model]').forEach((b) => b.addEventListener('click', () => { view = b.dataset.model; show(); }));
const zoom = (name, f) => document.querySelector(`[data-zoom=${name}]`).addEventListener('click', () => { if (scene3d) f(); });
zoom('in', () => scene3d.scale(1.25));
zoom('out', () => scene3d.scale(0.8));
zoom('reset', reset);
// Load the first model when it is about to be seen.
new IntersectionObserver((entries, o) => {
  if (entries.some((e) => e.isIntersecting)) { o.disconnect(); if (!started) show(); }
}, { rootMargin: '600px' }).observe(root);

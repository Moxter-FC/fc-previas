// Coluna 3D em cerâmica azul-marinho: vértebras modeladas para este site, com física de mola em cada articulação e o disco em destaque.
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.min.js';

const canvas = document.getElementById('spine');
const root = document.documentElement;
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const small = matchMedia('(max-width: 767px)').matches;
const base = new URL('.', import.meta.url);
const D2R = Math.PI / 180;

const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, small ? 1.6 : 1.75));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;
renderer.shadowMap.enabled = !small;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
const cam = new THREE.PerspectiveCamera(24, 1, 1, 100);
cam.position.set(0, 0, 24);

const key = new THREE.DirectionalLight(0xffffff, 3.2);
const rim = new THREE.DirectionalLight(0x9cc2ff, 3.2);
const rim2 = new THREE.DirectionalLight(0xbfe6f5, 1.5); rim2.position.set(-8, -1, -5);
const fill = new THREE.HemisphereLight(0xdfe8f5, 0x8a8f99, .9);
scene.add(key, key.target, rim, rim.target, rim2, fill);
if (!small) {
  key.castShadow = true; key.shadow.mapSize.set(1536, 1536); key.shadow.bias = -0.0006; key.shadow.normalBias = 0.02; key.shadow.radius = 5;
  Object.assign(key.shadow.camera, { left: -5, right: 5, top: 7, bottom: -7, near: 1, far: 30 });
}

// regiões: 0 sacro, 1 lombar, 2 torácica, 3 cervical, 4 cabeça (atlas e áxis)
const LIST = [];
const push = (type, n, s0, s1, h, disc, p0, p1, reg) => {
  for (let i = 0; i < n; i++) { const t = n > 1 ? i / (n - 1) : 0; LIST.push({ type, s: s0 + (s1 - s0) * t, h, disc, p: p0 + (p1 - p0) * t, reg }); }
};
LIST.push({ type: 'S', s: 1, h: 1.4, disc: 1, p: 38, reg: 0 });
push('L', 5, 1.06, .94, 2.75, .92, 27, -15, 1);
push('T', 12, 1.14, .80, 2.05, .44, -20, 29, 2);
push('C', 5, 1.04, .90, 1.25, .5, 29, -6, 3);
LIST.push({ type: 'A', s: .9, h: 1.35, disc: .42, p: -10, reg: 4 });
LIST.push({ type: 'X', s: .95, h: .95, disc: .3, p: -11, reg: 4 });

const mats = [0, 1, 2, 3, 4].map(() => new THREE.MeshPhysicalMaterial({
  vertexColors: true, roughness: .4, sheen: .5, sheenRoughness: .4, sheenColor: new THREE.Color(0xbcd4ff),
  clearcoat: .55, clearcoatRoughness: .3, emissive: new THREE.Color(0x3d86ff), emissiveIntensity: 0
}));
// poro e fibra do osso, direto no shader
const NOISE = `
varying vec3 vOs; varying mat3 vNM;
float h3(vec3 p){ return fract(sin(dot(p, vec3(127.1,311.7,74.7))) * 43758.5453); }
float n3(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
  return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z); }
float bone(vec3 p){ return n3(p*vec3(3.4,1.5,3.4))*.6 + n3(p*8.)*.28 + n3(p*17.)*.12; }`;
mats.forEach(m => { m.onBeforeCompile = s => {
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vOs; varying mat3 vNM;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvOs = position; vNM = normalMatrix;');
  s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + NOISE)
    .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
{ float e = .02, b0 = bone(vOs); vec3 g = vec3(bone(vOs+vec3(e,0,0))-b0, bone(vOs+vec3(0,e,0))-b0, bone(vOs+vec3(0,0,e))-b0)/e;
  g = clamp(vNM * g, vec3(-3.), vec3(3.)); normal = normalize(normal - (g - dot(g, normal) * normal) * .055); }`)
    .replace('#include <color_fragment>', `#include <color_fragment>
{ float b1 = bone(vOs*1.3+4.); diffuseColor.rgb *= mix(vec3(.84,.88,.96), vec3(1.1), smoothstep(.25,.72,b1)); }`);
}; });
const discMat = new THREE.MeshPhysicalMaterial({ color: 0x93a9a6, roughness: .34, clearcoat: .5, clearcoatRoughness: .3 });
const DISC_ON = new THREE.Color(0xeef2f8), DISC_DIM = new THREE.Color(0xcfd7e2);
const hotMat = new THREE.MeshPhysicalMaterial({ color: 0xffa63d, roughness: .3, clearcoat: .6, clearcoatRoughness: .25, emissive: new THREE.Color(0xff7a12), emissiveIntensity: .55 });

const group = new THREE.Group(); scene.add(group);
const nodes = [];
let L = 1, ready = false;

function geo(m, buf) {
  const q = new Int16Array(buf, m.v, m.nv * 3), nn = new Int8Array(buf, m.n, m.nv * 3), ao = new Uint8Array(buf, m.ao, m.nv), t = new Uint16Array(buf, m.t, m.nt * 3);
  const pos = new Float32Array(m.nv * 3), col = new Float32Array(m.nv * 3), nor = new Float32Array(m.nv * 3);
  const a = new THREE.Color(0x070f1d), b = new THREE.Color(0x5d82bd), c = new THREE.Color();
  for (let i = 0; i < m.nv; i++) {
    for (let k = 0; k < 3; k++) { pos[i * 3 + k] = q[i * 3 + k] / 32767 * m.s + m.c[k]; nor[i * 3 + k] = nn[i * 3 + k] / 127; }
    const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2];
    const st = .5 + .5 * Math.sin(x * 5.1 + Math.sin(y * 4.3) * 2 + z * 3.7);
    c.copy(a).lerp(b, Math.pow(ao[i] / 255, 1.75)).multiplyScalar(.93 + .09 * st);
    col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b * (.95 + .05 * st);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setIndex(new THREE.BufferAttribute(t, 1));
  return g;
}
function discGeo() {
  const pts = [];
  for (let i = 0; i <= 14; i++) { const t = i / 14 * Math.PI; pts.push(new THREE.Vector2(Math.max(.0001, .86 * Math.pow(Math.max(0, Math.sin(t)), .32) + .14 * Math.sin(t)), -Math.cos(t) * .5)); }
  return new THREE.LatheGeometry(pts, 40);
}

async function init() {
  const [meta, buf] = await Promise.all([
    fetch(new URL('spine.json', base)).then(r => r.json()),
    fetch(new URL('spine.bin', base)).then(r => r.arrayBuffer())
  ]);
  const G = {}; meta.forEach(m => { G[m.name] = geo(m, buf); });
  const dg = discGeo();
  let y = 0, z = 0;
  LIST.forEach((v, i) => {
    if (i) {
      const pr = LIST[i - 1], a = (pr.p + v.p) / 2 * D2R;
      const d = (i === 1 ? 1.05 : pr.h * pr.s / 2) + pr.disc * pr.s + v.h * v.s / 2;
      y += Math.cos(a) * d; z += Math.sin(a) * d;
    }
    const mesh = new THREE.Mesh(G[v.type], mats[v.reg]);
    mesh.scale.setScalar(v.s); mesh.castShadow = mesh.receiveShadow = !small; group.add(mesh);
    const n = { mesh, y, z, p: v.p * D2R, o: [0, 0, 0], v: [0, 0, 0], f: [0, 0, 0], reg: v.reg, disc: null };
    nodes.push(n);
    if (i && v.type !== 'X' && v.type !== 'A') {
      const r = v.type === 'L' ? [2.28, 1.62] : v.type === 'T' ? [1.6, 1.42] : [1.1, .84];
      const d = new THREE.Mesh(dg, discMat); d.receiveShadow = !small;
      const ps = i === 1 ? 1 : LIST[i - 1].s;
      d.scale.set(r[0] * v.s * .985, LIST[i - 1].disc * ps * 1.35, r[1] * v.s * .985);
      n.disc = d; n.ds = d.scale.clone(); group.add(d);
    }
  });
  const top = nodes[nodes.length - 1].y, bot = -9.5; L = top - bot;
  const zc = nodes.reduce((a, n) => a + n.z, 0) / nodes.length, yc = (top + bot) / 2;
  nodes.forEach(n => { n.z -= zc; n.y -= yc; });
  ready = true;
  if (!reduce) nodes.forEach((n, i) => { const t = i / (nodes.length - 1); n.o[0] = Math.sin(t * Math.PI * 1.9) * 5.2 * t; n.o[2] = Math.sin(t * 5) * .5 * t; });
  root.classList.add('spine-on');
  dispatchEvent(new Event('spine:ready'));
  wake();
}

/* estado visual, animado pela página */
const S = { x: 0, y: 0, size: .9, yaw: -.5, tilt: 0, focus: .5, alpha: 1, region: -1, disc: -1 };
const cur = { ...S };
const KEYS = ['x', 'y', 'size', 'yaw', 'tilt', 'focus', 'alpha'];
let W = 1, H = 1, vw = 1, vh = 1;
function resize() {
  W = canvas.clientWidth || innerWidth; H = canvas.clientHeight || innerHeight;
  renderer.setSize(W, H, false); cam.aspect = W / H; cam.updateProjectionMatrix();
  vh = 2 * Math.tan(cam.fov * Math.PI / 360) * cam.position.z; vw = vh * cam.aspect; wake();
}
addEventListener('resize', resize);

/* arrastar */
const tmp = new THREE.Vector3(), A = new THREE.Vector3(), B = new THREE.Vector3();
let grab = null, hover = false;
function nodeScreen(n) { tmp.copy(n.mesh.position); group.localToWorld(tmp); tmp.project(cam); return [(tmp.x * .5 + .5) * W, (-tmp.y * .5 + .5) * H]; }
function pick(x, y) {
  if (!ready || cur.alpha < .5) return null;
  let best = null, bd = (small ? 48 : 66) * Math.max(.8, Math.min(1.8, cur.size));
  nodes.forEach((n, i) => { if (i < 1) return; const [a, b] = nodeScreen(n); const d = Math.hypot((a - x) * .9, b - y); if (d < bd) { bd = d; best = i; } });
  return best;
}
const blocked = t => !!(t && t.closest && t.closest('a,button,input,textarea,label,summary,.over'));
addEventListener('pointermove', e => {
  if (!grab && S.alpha > .5 && e.pointerType === 'mouse') {
    const h = !blocked(e.target) && pick(e.clientX, e.clientY) != null;
    if (h !== hover) { hover = h; root.classList.toggle('spine-hover', h); }
  }
  if (grab) { const px = vh / H / (group.scale.x || 1); grab.dx = (e.clientX - grab.x) * px; wake(); }
}, { passive: true });
addEventListener('pointerdown', e => {
  if (reduce || S.alpha < .5 || blocked(e.target) || (e.pointerType === 'mouse' && e.button)) return;
  const i = pick(e.clientX, e.clientY); if (i == null) return;
  grab = { i, x: e.clientX, dx: 0 }; root.classList.add('spine-grab'); dispatchEvent(new CustomEvent('spine:grab')); wake();
});
const drop = () => { if (!grab) return; grab = null; root.classList.remove('spine-grab'); dispatchEvent(new CustomEvent('spine:drop')); };
addEventListener('pointerup', drop); addEventListener('pointercancel', drop); addEventListener('blur', drop);
document.addEventListener('selectstart', e => { if (grab) e.preventDefault(); });

const lim = v => Math.sign(v) * Math.min(7, Math.abs(v));
function physics(dt) {
  const N = nodes.length, c = Math.cos(cur.yaw), s = Math.sin(cur.yaw);
  for (let i = 0; i < N; i++) {
    const n = nodes[i], t = i / (N - 1), a = nodes[Math.max(0, i - 1)], b = nodes[Math.min(N - 1, i + 1)];
    const K = i === 0 ? 900 : 30 + 22 * (1 - t);
    for (let k = 0; k < 3; k++) n.f[k] = -K * n.o[k] + 560 * ((a.o[k] + b.o[k]) / 2 - n.o[k]) - 4.6 * n.v[k];
    if (grab) {
      const w = Math.exp(-Math.pow((i - grab.i) / 2.6, 2)), g = Math.min(1, t * 3.5);
      n.f[0] += (lim(grab.dx * c) * g - n.o[0]) * 420 * w;
      n.f[1] += (lim(grab.dx * s) * g - n.o[1]) * 420 * w;
      n.f[2] += (-grab.dx * .05 - n.o[2]) * 120 * w;
    }
  }
  for (const n of nodes) for (let k = 0; k < 3; k++) { n.v[k] += n.f[k] * dt; n.o[k] += n.v[k] * dt; }
}
let dev = 0;
function pose(time) {
  const N = nodes.length; let mx = 0;
  const breath = reduce ? 0 : Math.sin(time * 1.15) * .07;
  nodes.forEach((n, i) => {
    const t = i / (N - 1), a = nodes[Math.max(0, i - 1)], b = nodes[Math.min(N - 1, i + 1)], dy = Math.max(.1, b.y - a.y);
    const zz = n.z + n.o[1] + breath * Math.sin(Math.min(1, Math.max(0, (t - .2) / .65)) * Math.PI);
    n.mesh.position.set(n.o[0], n.y, zz);
    n.mesh.rotation.set(n.p + Math.atan2(b.o[1] - a.o[1], dy), n.o[2], -Math.atan2(b.o[0] - a.o[0], dy), 'ZXY');
    mx = Math.max(mx, Math.abs(n.o[0]), Math.abs(n.o[1]));
  });
  nodes.forEach((n, i) => {
    if (!n.disc) return;
    const pm = nodes[i - 1].mesh;
    A.set(0, i === 1 ? .12 : LIST[i - 1].h * LIST[i - 1].s * .5, i === 1 ? .1 : 0).applyEuler(pm.rotation).add(pm.position);
    B.set(0, -LIST[i].h * LIST[i].s * .5, 0).applyEuler(n.mesh.rotation).add(n.mesh.position);
    n.disc.position.copy(A).add(B).multiplyScalar(.5);
    n.disc.quaternion.copy(pm.quaternion).slerp(n.mesh.quaternion, .5);
  });
  dev = mx;
}
let raf = 0, last = 0, acc = 0, running = true;
const t0 = performance.now();
function wake() { if (!raf && running) { last = performance.now(); raf = requestAnimationFrame(frame); } }
function frame(now) {
  raf = 0; const dt = Math.max(0, Math.min(.05, (now - last) / 1000)); last = now;
  if (!ready) return;
  const k = reduce ? 1 : 1 - Math.exp(-dt * 7);
  for (const q of KEYS) cur[q] += (S[q] - cur[q]) * k;
  if (!reduce) { acc = Math.min(acc + dt, .05); while (acc > 1 / 240) { physics(1 / 240); acc -= 1 / 240; } }
  if (cur.alpha < .012 && S.alpha < .012) { canvas.style.visibility = 'hidden'; return; }
  canvas.style.visibility = 'visible'; canvas.style.opacity = cur.alpha.toFixed(3);
  const time = (now - t0) / 1000;
  pose(time);
  const sc = vh * cur.size / L, gy = cur.y * vh / 2;
  group.scale.setScalar(sc);
  group.rotation.set(cur.tilt, cur.yaw + (reduce ? 0 : Math.sin(time * .28) * .13), 0);
  group.position.set(cur.x * vw / 2, gy - (cur.focus - .5) * L * sc, 0);
  key.target.position.set(group.position.x, gy, 0); key.position.set(group.position.x - 6, gy + 7, 9);
  rim.target.position.set(group.position.x, gy, 0); rim.position.set(group.position.x + 7, gy + 1, -6);
  mats.forEach((m, i) => {
    const on = S.region === i, tg = S.region < 0 || on ? 1 : .58;
    m.emissiveIntensity += ((on ? .45 : 0) - m.emissiveIntensity) * k;
    m.color.setScalar(m.color.r + (tg - m.color.r) * k);
  });
  discMat.color.lerp(S.region < 0 ? DISC_ON : DISC_DIM, k);
  nodes.forEach((n, i) => { if (!n.disc) return; const hot = i === S.disc; n.disc.material = hot ? hotMat : discMat; const b = hot ? 1.2 + (reduce ? 0 : .07 * Math.sin(time * 4)) : 1; n.disc.scale.set(n.ds.x * b, n.ds.y * (hot ? 1.08 : 1), n.ds.z * b); });
  renderer.render(scene, cam);
  if (reduce) { if (Math.abs(S.alpha - cur.alpha) + Math.abs(S.x - cur.x) > .002) wake(); } else wake();
}
document.addEventListener('visibilitychange', () => { running = !document.hidden; if (running) wake(); });

window.__spine = {
  S, cur, nodes,
  set(o) { Object.assign(S, o); wake(); },
  jump(o) { Object.assign(S, o); Object.assign(cur, o); wake(); },
  kick(v) { if (reduce || !ready) return; nodes.forEach((n, i) => { const t = i / nodes.length; n.v[0] += v * t * Math.sin(t * 5); }); wake(); },
  get dev() { return dev; }, get ready() { return ready; },
  screen: i => nodeScreen(nodes[i])
};
resize();
init().catch(() => root.classList.add('no-spine'));

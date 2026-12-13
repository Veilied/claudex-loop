// "I Fell Asleep and Woke Up in Minecraft" - deterministic 3D renderer.
// window.renderFrame(f) draws global frame f into the output canvas.
import * as THREE from 'three';

const W = 1080, H = 1920, FPS = 30;
const TL = window.TL;
const TOTAL = TL[TL.length - 1].start + TL[TL.length - 1].dur;

// ------------------------------------------------------------------ helpers
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const lerp = (a, b, t) => a + (b - a) * t;
const ss = x => { x = clamp(x); return x * x * (3 - 2 * x); };
const eio = x => { x = clamp(x); return x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; };
const eout = x => 1 - Math.pow(1 - clamp(x), 3);
const back = x => { x = clamp(x); const c = 1.9; return 1 + (c + 1) * Math.pow(x - 1, 3) + c * Math.pow(x - 1, 2); };
const seg = (t, a, b) => clamp((t - a) / (b - a));
const V = (x, y, z) => new THREE.Vector3(x, y, z);
function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function hash2(x, z) { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s); }
function vnoise(x, z) {
  const xi = Math.floor(x), zi = Math.floor(z), xf = x - xi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf);
  return lerp(lerp(hash2(xi, zi), hash2(xi + 1, zi), u), lerp(hash2(xi, zi + 1), hash2(xi + 1, zi + 1), u), v) * 2 - 1;
}
// word cue time (seconds, shot-local) of the n-th occurrence of a word in a shot
function cue(shot, word, n = 0, fallback = 0) {
  const ws = TL.find(s => s.id === shot).words;
  let k = 0;
  for (const w of ws) if (w.w.toLowerCase().replace(/[^a-z0-9']/g, '') === word.toLowerCase()) { if (k++ === n) return w.a; }
  return fallback;
}
const shotDur = id => TL.find(s => s.id === id).dur;

// ------------------------------------------------------------------ renderer + canvases
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setSize(W, H, false);
renderer.setPixelRatio(1);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
const out = document.createElement('canvas'); out.width = W; out.height = H; document.body.appendChild(out);
const octx = out.getContext('2d');
const mk = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; return c; };
const layerA = mk(), layerB = mk(), prev3d = mk(), small = document.createElement('canvas');
const actxA = layerA.getContext('2d'), actxB = layerB.getContext('2d');

// ------------------------------------------------------------------ pixel textures
function ptex(fn, n = 16, seed = 1) {
  const c = document.createElement('canvas'); c.width = c.height = n;
  const g = c.getContext('2d'); const r = rng(seed);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const col = fn(x, y, r); if (!col) continue;
    g.fillStyle = `rgba(${col[0] | 0},${col[1] | 0},${col[2] | 0},${col[3] ?? 1})`; g.fillRect(x, y, 1, 1);
  }
  const t = new THREE.CanvasTexture(c);
  t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestMipmapLinearFilter; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}
const jit = (c, r, a = .12) => { const f = 1 + (r() - .5) * 2 * a; return [c[0] * f, c[1] * f, c[2] * f]; };
const C = {
  grass: [106, 170, 64], dirt: [134, 96, 67], stone: [125, 125, 125], plank: [170, 132, 82], log: [106, 82, 50],
  logtop: [176, 140, 88], leaf: [62, 132, 42], sand: [221, 207, 157], sandst: [216, 199, 142], terra: [196, 104, 48],
  cobble: [120, 120, 120], wool: [176, 40, 40], white: [232, 232, 232], path: [150, 122, 70], darkplank: [100, 72, 44],
};
const T = {};
T.grass_top = ptex((x, y, r) => jit(C.grass, r, .16), 16, 11);
T.grass_side = ptex((x, y, r) => (y < 3 || (y === 3 && r() < .6) || (y === 4 && r() < .25)) ? jit(C.grass, r, .14) : jit(C.dirt, r, .14), 16, 12);
T.dirt = ptex((x, y, r) => jit(C.dirt, r, .16), 16, 13);
T.stone = ptex((x, y, r) => jit(C.stone, r, .1), 16, 14);
T.cobble = ptex((x, y, r) => { const e = ((x + (y >> 2) * 3) % 5 === 0) || y % 4 === 0; return jit(e ? [85, 85, 85] : C.cobble, r, .14); }, 16, 15);
T.planks = ptex((x, y, r) => jit(y % 4 === 3 ? [118, 90, 54] : (((x + (y >> 2) * 7) % 16 === 0) ? [130, 100, 60] : C.plank), r, .06), 16, 16);
T.darkplanks = ptex((x, y, r) => jit(y % 4 === 3 ? [70, 50, 30] : C.darkplank, r, .07), 16, 17);
T.log_side = ptex((x, y, r) => jit(x % 4 === 0 ? [80, 62, 38] : C.log, r, .1), 16, 18);
T.log_top = ptex((x, y, r) => { const d = Math.max(Math.abs(x - 7.5), Math.abs(y - 7.5)); return jit(d > 6.5 ? C.log : (Math.floor(d) % 2 ? [160, 124, 76] : C.logtop), r, .06); }, 16, 19);
T.leaves = ptex((x, y, r) => { const v = r(); return v < .12 ? [40, 90, 28] : jit(C.leaf, r, .22); }, 16, 20);
T.sand = ptex((x, y, r) => jit(C.sand, r, .05), 16, 21);
T.sandstone = ptex((x, y, r) => jit(y < 3 ? [226, 212, 160] : (y === 3 || y === 12 ? [196, 178, 120] : C.sandst), r, .04), 16, 22);
T.sandstone_top = ptex((x, y, r) => jit([226, 212, 160], r, .04), 16, 23);
T.chiseled = ptex((x, y, r) => { const b = x < 2 || x > 13 || y < 2 || y > 13; const inner = (x > 4 && x < 11 && y > 4 && y < 11) && !((x > 6 && x < 9) || (y > 6 && y < 9)); return jit(b ? [196, 178, 120] : inner ? [176, 156, 100] : C.sandst, r, .04); }, 16, 24);
T.terra = ptex((x, y, r) => jit(C.terra, r, .05), 16, 25);
T.terra_blue = ptex((x, y, r) => jit([60, 90, 140], r, .06), 16, 26);
T.path = ptex((x, y, r) => jit(C.path, r, .1), 16, 27);
T.path_side = ptex((x, y, r) => jit(y < 2 ? C.path : C.dirt, r, .12), 16, 28);
T.glass = ptex((x, y, r) => (x === 0 || y === 0 || x === 15 || y === 15) ? [220, 240, 250, 1] : ((x - y === 3 || x - y === 4) && x > 4 && x < 11 ? [255, 255, 255, .6] : [170, 210, 230, .25]), 16, 29);
T.water = ptex((x, y, r) => [50 + r() * 15, 90 + r() * 20, 200, .75], 16, 30);
T.wool_red = ptex((x, y, r) => jit(C.wool, r, .08), 16, 31);
T.wool_white = ptex((x, y, r) => jit(C.white, r, .05), 16, 32);
T.ore = ptex((x, y, r) => { const s = ((x * 7 + y * 3) % 11 === 0) && r() < .9; return s ? [60, 60, 60] : jit(C.stone, r, .1); }, 16, 33);
T.flower_r = null;

const lam = (map, extra = {}) => new THREE.MeshLambertMaterial({ map, ...extra });
const M = {
  grass: [lam(T.grass_side), lam(T.grass_side), lam(T.grass_top), lam(T.dirt), lam(T.grass_side), lam(T.grass_side)],
  dirt: lam(T.dirt), stone: lam(T.stone), cobble: lam(T.cobble), planks: lam(T.planks), darkplanks: lam(T.darkplanks),
  log: [lam(T.log_side), lam(T.log_side), lam(T.log_top), lam(T.log_top), lam(T.log_side), lam(T.log_side)],
  leaves: lam(T.leaves), sand: lam(T.sand),
  sandstone: [lam(T.sandstone), lam(T.sandstone), lam(T.sandstone_top), lam(T.sandstone_top), lam(T.sandstone), lam(T.sandstone)],
  chiseled: lam(T.chiseled), terra: lam(T.terra), terra_blue: lam(T.terra_blue),
  path: [lam(T.path_side), lam(T.path_side), lam(T.path), lam(T.dirt), lam(T.path_side), lam(T.path_side)],
  glass: lam(T.glass, { transparent: true, depthWrite: false }), water: lam(T.water, { transparent: true, depthWrite: false }),
  ore: lam(T.ore),
};

// ------------------------------------------------------------------ minecraft world
const mc = new THREE.Scene();
const world = new Map();
const key = (x, y, z) => `${x},${y},${z}`;
const setB = (x, y, z, t) => world.set(key(x, y, z), t);
const getB = (x, y, z) => world.get(key(x, y, z));
const delB = (x, y, z) => world.delete(key(x, y, z));

const SPAWN = { x: 0, z: 0 }, VILLAGE = { x: 34, z: 0 }, TEMPLE = { x: 82, z: 0 }, ARENA = { x: 58, z: 2 };
function baseHeight(x, z) {
  let h = 6 + 2.6 * vnoise(x * .055, z * .055) + 1.3 * vnoise(x * .14 + 9, z * .14 - 3);
  const flat = (cx, cz, r, hh) => { const d = Math.hypot(x - cx, z - cz); const k = ss(1 - (d - r) / 6); h = lerp(h, hh, k); };
  flat(SPAWN.x, SPAWN.z, 5, 6); flat(VILLAGE.x, VILLAGE.z, 11, 6); flat(TEMPLE.x, TEMPLE.z, 9, 6); flat(ARENA.x, ARENA.z, 6, 6);
  if (z < -9 && x > 44 && x < 72) h += 7 * ss((-9 - z) / 2.5);  // cliff north of the arena
  return Math.round(h);
}
const desert = (x, z) => x + 4 * vnoise(x * .2, z * .2) > 66;
const HM = {};
const X0 = -22, X1 = 104, Z0 = -26, Z1 = 26;
for (let x = X0; x <= X1; x++) for (let z = Z0; z <= Z1; z++) HM[x + ',' + z] = baseHeight(x, z);
const hAt = (x, z) => HM[Math.round(x) + ',' + Math.round(z)] ?? 6;
for (let x = X0; x <= X1; x++) for (let z = Z0; z <= Z1; z++) {
  const h = hAt(x, z);
  let lo = h - 2; for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) lo = Math.min(lo, (HM[(x + dx) + ',' + (z + dz)] ?? h) - 1);
  const d = desert(x, z);
  for (let y = lo; y <= h; y++) {
    let t = y === h ? (d ? 'sand' : 'grass') : (y > h - 3 ? (d ? 'sand' : 'dirt') : 'stone');
    if (t === 'stone' && hash2(x * 3 + y, z * 5) > .93) t = 'ore';
    setB(x, y, z, t);
  }
}
// pond
for (let x = 12; x <= 18; x++) for (let z = 6; z <= 11; z++) {
  if (Math.hypot((x - 15) / 3.4, (z - 8.5) / 2.8) < 1) { const h = hAt(x, z); delB(x, h, z); setB(x, h, z, 'water'); setB(x, h - 1, z, 'sand'); }
}
function tree(x, z, h = 5) {
  const g = hAt(x, z);
  for (let k = 1; k <= h; k++) setB(x, g + k, z, 'log');
  for (let dy = h - 2; dy <= h + 1; dy++) {
    const r = dy >= h ? 1 : 2;
    for (let dx = -r; dx <= r; dx++) for (let dz = -r; dz <= r; dz++) {
      if (Math.abs(dx) === r && Math.abs(dz) === r && (dy === h + 1 || hash2(x + dx, z + dz + dy) > .5)) continue;
      if (!(dx === 0 && dz === 0 && dy <= h)) setB(x + dx, g + dy, z + dz, 'leaves');
    }
  }
}
const PUNCH_TREE = { x: 4, z: -3 };
tree(PUNCH_TREE.x, PUNCH_TREE.z, 5);
{
  const r = rng(7);
  for (let i = 0; i < 140; i++) {
    const x = Math.floor(X0 + r() * (X1 - X0)), z = Math.floor(Z0 + r() * (Z1 - Z0));
    if (desert(x, z) || x > 60) continue;
    const near = (p, rr) => Math.hypot(x - p.x, z - p.z) < rr;
    if (near(SPAWN, 12) || near(VILLAGE, 13) || near(ARENA, 9) || Math.abs(z) < 3 || (x > 10 && x < 20 && z > 4 && z < 13)) continue;
    tree(x, z, 4 + Math.floor(r() * 3));
  }
  for (let i = 0; i < 14; i++) { // cacti
    const x = Math.floor(70 + r() * 34), z = Math.floor(Z0 + r() * (Z1 - Z0));
    if (Math.hypot(x - TEMPLE.x, z) < 10 || Math.abs(z) < 3) continue;
    const g = hAt(x, z); for (let k = 1; k <= 2 + (i % 2); k++) setB(x, g + k, z, 'cactus');
  }
}
// path from spawn to temple
for (let x = 22; x <= 72; x++) for (let z = -1; z <= 1; z++) { if (desert(x, z)) continue; const h = hAt(x, z); if (getB(x, h, z) === 'grass') setB(x, h, z, 'path'); }
// village houses
function house(cx, cz, w, d, face) {
  const g = 6;
  for (let x = cx; x < cx + w; x++) for (let z = cz; z < cz + d; z++) {
    setB(x, g, z, 'cobble');
    for (let y = g + 1; y <= g + 4; y++) {
      const edgeX = x === cx || x === cx + w - 1, edgeZ = z === cz || z === cz + d - 1;
      if (!(edgeX || edgeZ)) { delB(x, y, z); continue; }
      const corner = edgeX && edgeZ;
      let t = corner ? 'log' : 'planks';
      if (!corner && y === g + 2 && ((x - cx) % 2 === 0) !== ((z - cz) % 2 === 0)) t = 'glass';
      setB(x, y, z, t);
    }
  }
  // door
  const dx = cx + (w >> 1), dz = face > 0 ? cz + d - 1 : cz;
  delB(dx, g + 1, dz); delB(dx, g + 2, dz);
  // roof
  for (let k = 0; k <= (d >> 1); k++) for (let x = cx - 1; x <= cx + w; x++) {
    setB(x, g + 5 + k, cz - 1 + k, 'darkplanks'); setB(x, g + 5 + k, cz + d - k, 'darkplanks');
  }
  for (let x = cx; x < cx + w; x++) for (let z = cz; z < cz + d; z++) for (let y = g + 1; y <= g + 4; y++) {
    if (getB(x, y, z) === undefined) {} // hollow
  }
}
house(28, 3, 5, 5, -1); house(36, 4, 6, 5, -1); house(31, -9, 5, 6, 1); house(40, -8, 5, 5, 1);
// well
for (let x = 44; x <= 46; x++) for (let z = 3; z <= 5; z++) { setB(x, 6, z, (x === 45 && z === 4) ? 'water' : 'cobble'); setB(x, 7, z, (x === 45 && z === 4) ? undefined : 'cobble'); if (x === 45 && z === 4) delB(x, 7, z); }
for (const [x, z] of [[44, 3], [46, 3], [44, 5], [46, 5]]) { setB(x, 8, z, 'log'); setB(x, 9, z, 'log'); }
for (let x = 44; x <= 46; x++) for (let z = 3; z <= 5; z++) setB(x, 10, z, 'darkplanks');
// desert temple (entrance faces -x)
{
  const cx = TEMPLE.x, cz = TEMPLE.z, g = 6;
  for (let lvl = 0; lvl < 8; lvl++) {
    const r = 8 - lvl;
    for (let x = cx - r; x <= cx + r; x++) for (let z = cz - r; z <= cz + r; z++) {
      const edge = Math.abs(x - cx) === r || Math.abs(z - cz) === r;
      if (!edge && lvl < 6) continue;
      let t = 'sandstone';
      if (edge && (lvl === 2) && (x + z) % 2 === 0) t = 'terra';
      if (edge && lvl === 3) t = 'chiseled';
      setB(x, g + 1 + lvl, z, t);
    }
  }
  for (let x = cx - 8; x <= cx + 8; x++) for (let z = cz - 8; z <= cz + 8; z++) setB(x, g, z, (Math.abs(x - cx) + Math.abs(z - cz)) % 4 === 0 && Math.abs(x - cx) < 4 && Math.abs(z - cz) < 4 ? 'terra' : 'sandstone');
  setB(cx, g, cz, 'terra_blue');
  // towers at the front corners
  for (const tz of [cz - 8, cz + 8]) for (let x = cx - 10; x <= cx - 7; x++) for (let z = tz - 1; z <= tz + 1; z++) for (let y = g + 1; y <= g + 10; y++) {
    const e = x === cx - 10 || x === cx - 7 || Math.abs(z - tz) === 1; if (!e) continue;
    setB(x, y, z, y === g + 8 ? 'terra' : (y === g + 6 ? 'chiseled' : 'sandstone'));
  }
  // entrance
  for (let y = g + 1; y <= g + 3; y++) for (let z = cz - 1; z <= cz + 1; z++) delB(cx - 8, y, z);
  setB(cx - 8, g + 4, cz, 'chiseled');
  // torches inside are point lights; pillars
  for (const [x, z] of [[cx - 3, cz - 3], [cx - 3, cz + 3], [cx + 3, cz - 3], [cx + 3, cz + 3]]) for (let y = g + 1; y <= g + 6; y++) setB(x, y, z, y === g + 3 ? 'chiseled' : 'sandstone');
}
// stone walls on the cliff face are already stone via terrain; add exposed stone on cliff
for (let x = 44; x <= 72; x++) for (let z = -16; z <= -9; z++) { const h = hAt(x, z); for (let y = 5; y < h; y++) if (getB(x, y, z) === 'dirt' && (z > -12)) setB(x, y, z, 'stone'); }

// build instanced meshes
const unit = new THREE.BoxGeometry(1, 1, 1);
const MAT = { ...M, cactus: [lam(ptex((x, y, r) => jit(x % 4 === 0 ? [30, 90, 30] : [60, 130, 50], r, .1), 16, 40)), null, lam(ptex((x, y, r) => jit([70, 140, 60], r, .1), 16, 41)), null, null, null] };
MAT.cactus = [MAT.cactus[0], MAT.cactus[0], MAT.cactus[2], MAT.cactus[2], MAT.cactus[0], MAT.cactus[0]];
const worldMeshes = {};
{
  const groups = {};
  for (const [k, t] of world) { if (!t) continue; (groups[t] ||= []).push(k); }
  const o = new THREE.Object3D();
  for (const [t, keys] of Object.entries(groups)) {
    const m = new THREE.InstancedMesh(unit, MAT[t], keys.length);
    keys.forEach((k, i) => { const [x, y, z] = k.split(',').map(Number); o.position.set(x, y + .5, z); o.updateMatrix(); m.setMatrixAt(i, o.matrix); });
    m.castShadow = !(t === 'water' || t === 'glass'); m.receiveShadow = true;
    if (t === 'water' || t === 'glass') m.renderOrder = 2;
    mc.add(m); worldMeshes[t] = m;
  }
}
const groundY = (x, z) => hAt(x, z) + 1;  // top surface
// smooth ground height for walking characters
const groundS = (x, z) => { const x0 = Math.floor(x), z0 = Math.floor(z); return groundY(Math.round(x), Math.round(z)); };

// ------------------------------------------------------------------ sky, sun, moon, stars, clouds
const skyU = { top: { value: new THREE.Color() }, hor: { value: new THREE.Color() }, glowDir: { value: V(0, 0, 1) }, glowCol: { value: new THREE.Color() } };
const sky = new THREE.Mesh(new THREE.SphereGeometry(400, 32, 16), new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, fog: false, uniforms: skyU,
  vertexShader: `varying vec3 vd; void main(){ vd = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
  fragmentShader: `uniform vec3 top,hor,glowCol; uniform vec3 glowDir; varying vec3 vd;
   void main(){ float h = clamp(vd.y*1.6+.08,0.,1.); vec3 c = mix(hor, top, pow(h,.7));
     float g = max(dot(normalize(vd), normalize(glowDir)),0.); c += glowCol*pow(g,6.)*.8 + glowCol*pow(g,40.)*.5;
     if(vd.y<0.) c = mix(c, hor*.8, clamp(-vd.y*4.,0.,1.));
     gl_FragColor = vec4(c,1.); }`,
}));
mc.add(sky);
const sunMesh = new THREE.Mesh(new THREE.PlaneGeometry(24, 24), new THREE.MeshBasicMaterial({ color: 0xfff2a0, fog: false, toneMapped: false }));
const sunGlow = new THREE.Mesh(new THREE.PlaneGeometry(70, 70), new THREE.MeshBasicMaterial({ map: radialTex([255, 240, 190]), transparent: true, opacity: .45, depthWrite: false, fog: false, blending: THREE.AdditiveBlending, toneMapped: false }));
const moonMesh = new THREE.Mesh(new THREE.PlaneGeometry(18, 18), new THREE.MeshBasicMaterial({ map: ptex((x, y, r) => { const crater = (Math.hypot(x - 5, y - 5) < 2) || (Math.hypot(x - 10, y - 10) < 1.6) || (Math.hypot(x - 11, y - 4) < 1); return crater ? [180, 182, 196] : jit([226, 228, 236], r, .03); }, 16, 50), fog: false, toneMapped: false }));
const moonGlow = new THREE.Mesh(new THREE.PlaneGeometry(70, 70), new THREE.MeshBasicMaterial({ map: radialTex([150, 170, 255]), transparent: true, opacity: .5, depthWrite: false, fog: false, blending: THREE.AdditiveBlending, toneMapped: false }));
[sunMesh, sunGlow, moonMesh, moonGlow].forEach(m => { m.renderOrder = -1; mc.add(m); });
function radialTex(col) {
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, `rgba(${col},1)`); gr.addColorStop(.25, `rgba(${col},.45)`); gr.addColorStop(1, `rgba(${col},0)`);
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
const stars = (() => {
  const r = rng(3), pos = [];
  for (let i = 0; i < 900; i++) { const th = r() * Math.PI * 2, ph = Math.acos(r() * .95); pos.push(300 * Math.sin(ph) * Math.cos(th), 300 * Math.cos(ph), 300 * Math.sin(ph) * Math.sin(th)); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  return new THREE.Points(g, new THREE.PointsMaterial({ color: 0xffffff, size: 2.2, sizeAttenuation: false, transparent: true, fog: false, toneMapped: false }));
})();
mc.add(stars);
const clouds = new THREE.Group();
{
  const r = rng(91), mat = new THREE.MeshLambertMaterial({ color: 0xffffff, transparent: true, opacity: .92, emissive: 0x666666 });
  for (let i = 0; i < 40; i++) {
    const cx = -80 + r() * 260, cz = -120 + r() * 240;
    for (let k = 0; k < 4; k++) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(8 + r() * 14, 2, 6 + r() * 10), mat);
      m.position.set(cx + (r() - .5) * 14, 0, cz + (r() - .5) * 10); clouds.add(m);
    }
  }
  clouds.position.y = 46; mc.add(clouds);
}
const hemi = new THREE.HemisphereLight(0xcfe4ff, 0x5a6b3a, 1.3); mc.add(hemi);
const sun = new THREE.DirectionalLight(0xffffff, 2.6);
sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.04;
Object.assign(sun.shadow.camera, { left: -22, right: 22, top: 22, bottom: -22, near: 1, far: 160 });
mc.add(sun, sun.target);
mc.fog = new THREE.Fog(0xbfd9ff, 40, 150);

// time of day: 0 = sunrise, .5 = noon-ish afternoon, 1 = sunset, 1.2 = night
const SUN_D = V(1, .3, .3), MOON_D = V(0, .5, -.5);
function placeSky() {
  sunMesh.position.copy(cam.position).addScaledVector(SUN_D, 300); sunMesh.lookAt(cam.position);
  sunGlow.position.copy(cam.position).addScaledVector(SUN_D, 299); sunGlow.lookAt(cam.position);
  moonMesh.position.copy(cam.position).addScaledVector(MOON_D, 300); moonMesh.lookAt(cam.position);
  moonGlow.position.copy(cam.position).addScaledVector(MOON_D, 299); moonGlow.lookAt(cam.position);
  stars.position.copy(cam.position); sky.position.copy(cam.position);
}
const SKY = [
  { k: 0, top: 0x4a74c9, hor: 0xffb98a, glow: 0xff9a50, li: 1.8, lc: 0xffd0a0, hi: .9 },
  { k: .35, top: 0x4f8fea, hor: 0xbfdcff, glow: 0xffffff, li: 2.8, lc: 0xfff4e0, hi: 1.3 },
  { k: .7, top: 0x4f8fea, hor: 0xcfe2ff, glow: 0xfff0c0, li: 2.6, lc: 0xfff0d8, hi: 1.25 },
  { k: .9, top: 0x3c5aa8, hor: 0xff8f5a, glow: 0xff6a30, li: 1.6, lc: 0xffa070, hi: .8 },
  { k: 1.0, top: 0x1d2350, hor: 0x8a4a60, glow: 0xff5020, li: .7, lc: 0xff7a50, hi: .45 },
  { k: 1.15, top: 0x0a1030, hor: 0x24305e, glow: 0x3a4f99, li: 1.25, lc: 0xa8b8ff, hi: .95 },
];
function setTime(tod, focus) {
  let a = SKY[0], b = SKY[SKY.length - 1];
  for (let i = 0; i < SKY.length - 1; i++) if (tod >= SKY[i].k && tod <= SKY[i + 1].k) { a = SKY[i]; b = SKY[i + 1]; }
  const u = a === b ? 0 : clamp((tod - a.k) / (b.k - a.k));
  const lc = (p, q) => new THREE.Color(p).lerp(new THREE.Color(q), u);
  skyU.top.value.copy(lc(a.top, b.top)); skyU.hor.value.copy(lc(a.hor, b.hor)); skyU.glowCol.value.copy(lc(a.glow, b.glow));
  mc.fog.color.copy(skyU.hor.value);
  const night = tod > 1.04;
  // sun travels from east (+x) to west (-x)
  const ang = lerp(.12, Math.PI - .02, clamp(tod));
  const sd = V(Math.cos(ang), Math.sin(ang) * .85 + .02, .35).normalize();
  const md = V(-sd.x * .6 + .2, .55, -.5).normalize();
  const ld = night ? md : sd;
  skyU.glowDir.value.copy(night ? md : sd);
  sun.color.copy(lc(a.lc, b.lc)); sun.intensity = lerp(a.li, b.li, u);
  hemi.intensity = lerp(a.hi, b.hi, u);
  hemi.color.copy(night ? new THREE.Color(0x8090d0) : new THREE.Color(0xcfe4ff).lerp(new THREE.Color(0xffc0a0), clamp((tod - .8) * 4)));
  hemi.groundColor.copy(night ? new THREE.Color(0x283458) : new THREE.Color(0x5a6b3a));
  const f = focus || V(0, 6, 0);
  sun.position.copy(f).addScaledVector(ld, 70); sun.target.position.copy(f);
  SUN_D.copy(sd); MOON_D.copy(md);
  sunMesh.visible = sunGlow.visible = sd.y > -.05 && !night;
  moonMesh.visible = moonGlow.visible = tod > .95;
  stars.material.opacity = clamp((tod - .98) * 6);
  stars.position.copy(cam.position); sky.position.copy(cam.position);
  clouds.material = undefined;
  clouds.children.forEach(c => { c.material.emissive.setHex(night ? 0x0a0c18 : tod > .85 ? 0x442a22 : 0x666666); c.material.color.setHex(night ? 0x2a3050 : 0xffffff); });
  mc.fog.near = night ? 22 : 40; mc.fog.far = night ? 90 : 150;
}

// ------------------------------------------------------------------ blocky characters
function faceTex(draw, seed = 1) {
  const c = document.createElement('canvas'); c.width = c.height = 8; const g = c.getContext('2d');
  draw(g, rng(seed));
  const t = new THREE.CanvasTexture(c); t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter; t.colorSpace = THREE.SRGBColorSpace; return t;
}
const px = (g, x, y, col, w = 1, h = 1) => { g.fillStyle = col; g.fillRect(x, y, w, h); };
const noiseFill = (g, base, r, a = .08, w = 8, h = 8) => { for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const f = 1 + (r() - .5) * 2 * a; px(g, x, y, `rgb(${base[0] * f | 0},${base[1] * f | 0},${base[2] * f | 0})`); } };
function boxMats(faces) { // faces: {right,left,top,bottom,front,back} textures or colors
  const order = ['right', 'left', 'top', 'bottom', 'front', 'back'];
  return order.map(k => { const f = faces[k] ?? faces.side ?? faces.all; return f instanceof THREE.Texture ? lam(f) : new THREE.MeshLambertMaterial({ color: f }); });
}
function part(w, h, d, mats, pivotY = 0) { // mesh hanging below/above pivot
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mats); m.castShadow = true; m.receiveShadow = true;
  const g = new THREE.Group(); m.position.y = pivotY; g.add(m); g.mesh = m; return g;
}
// player ("you") palette
const P = { skin: [226, 172, 126], hair: [74, 44, 26], shirt: [238, 130, 36], shirtD: [200, 104, 26], jeans: [52, 78, 150], shoe: [70, 70, 70] };
const rgb = a => `rgb(${a[0]},${a[1]},${a[2]})`;
function playerFace(expr) {
  return faceTex((g, r) => {
    noiseFill(g, P.skin, r, .04);
    px(g, 0, 0, rgb(P.hair), 8, 2); px(g, 0, 2, rgb(P.hair), 1, 1); px(g, 7, 2, rgb(P.hair), 1, 1); px(g, 2, 2, rgb(P.hair), 2, 1);
    const ey = 4;
    if (expr === 'blink') { px(g, 1, ey, '#5a3a28', 2, 1); px(g, 5, ey, '#5a3a28', 2, 1); }
    else if (expr === 'wow' || expr === 'scared') { px(g, 1, ey - 1, '#fff', 2, 2); px(g, 5, ey - 1, '#fff', 2, 2); px(g, 2, ey, '#2a1a10'); px(g, 5, ey, '#2a1a10'); }
    else { px(g, 1, ey, '#fff'); px(g, 2, ey, '#3a5a8a'); px(g, 5, ey, '#3a5a8a'); px(g, 6, ey, '#fff'); }
    if (expr === 'grit') { px(g, 1, ey - 1, rgb(P.hair), 2, 1); px(g, 5, ey - 1, rgb(P.hair), 2, 1); }
    if (expr === 'happy') { px(g, 2, 6, '#8a3a2a', 4, 1); px(g, 1, 5, '#8a3a2a'); px(g, 6, 5, '#8a3a2a'); }
    else if (expr === 'wow' || expr === 'scared') { px(g, 3, 6, '#3a1010', 2, 2); }
    else px(g, 3, 6, '#9a5040', 2, 1);
    px(g, 3, 5, `rgb(${P.skin[0] - 30},${P.skin[1] - 30},${P.skin[2] - 30})`, 2, 1);
  });
}
const PF = { normal: playerFace('normal'), blink: playerFace('blink'), wow: playerFace('wow'), happy: playerFace('happy'), grit: playerFace('grit'), scared: playerFace('scared') };
const hairTex = faceTex((g, r) => noiseFill(g, P.hair, r, .1));
const hairSide = faceTex((g, r) => { noiseFill(g, P.skin, r, .04); px(g, 0, 0, rgb(P.hair), 8, 3); px(g, 4, 3, rgb(P.hair), 4, 2); });
const shirtFront = faceTex((g, r) => { noiseFill(g, P.shirt, r, .06); px(g, 3, 0, '#f6e4c8', 2, 1); px(g, 3, 1, '#ddd', 1, 2); px(g, 4, 1, '#ddd', 1, 2); px(g, 1, 5, rgb(P.shirtD), 6, 1); });
const shirtTex = faceTex((g, r) => noiseFill(g, P.shirt, r, .06));
const armTex = faceTex((g, r) => { noiseFill(g, P.shirt, r, .06); px(g, 0, 6, rgb(P.skin), 8, 2); });
const legTex = faceTex((g, r) => { noiseFill(g, P.jeans, r, .08); px(g, 0, 7, rgb(P.shoe), 8, 1); });
const ironTex = faceTex((g, r) => { noiseFill(g, [200, 200, 206], r, .07); px(g, 0, 0, '#eee', 8, 1); px(g, 0, 7, '#8a8a92', 8, 1); });
const ironHelm = faceTex((g, r) => { noiseFill(g, [200, 200, 206], r, .07); px(g, 0, 0, '#eee', 8, 1); });

function humanoid(o) {
  const lw = o.limb ?? .25;
  const root = new THREE.Group();
  const hips = new THREE.Group(); hips.position.y = .75; root.add(hips);
  const body = part(.5, .75, .25, boxMats(o.body), .375); hips.add(body);
  const neck = new THREE.Group(); neck.position.y = .75; body.add(neck);
  const head = part(.5, .5, .5, boxMats(o.head), .25); neck.add(head);
  const armL = part(lw, .75, lw, boxMats(o.arm), -.3); armL.position.set(.25 + lw / 2, .65, 0); body.add(armL);
  const armR = part(lw, .75, lw, boxMats(o.arm), -.3); armR.position.set(-.25 - lw / 2, .65, 0); body.add(armR);
  const legL = part(lw, .75, lw, boxMats(o.leg), -.375); legL.position.set(.125, 0, 0); hips.add(legL);
  const legR = part(lw, .75, lw, boxMats(o.leg), -.375); legR.position.set(-.125, 0, 0); hips.add(legR);
  const ch = { root, hips, body, neck, head, armL, armR, legL, legR };
  ch.reset = () => { [body, neck, head, armL, armR, legL, legR, hips].forEach(g => g.rotation.set(0, 0, 0)); hips.position.set(0, .75, 0); root.rotation.set(0, 0, 0); root.scale.set(1, 1, 1); };
  ch.walk = (ph, amt = 1) => {
    const s = Math.sin(ph) * .7 * amt;
    legL.rotation.x = s; legR.rotation.x = -s; armL.rotation.x = -s * .8; armR.rotation.x = s * .8;
    hips.position.y = .75 + Math.abs(Math.cos(ph)) * .05 * amt;
  };
  return ch;
}
const you = humanoid({
  head: { front: PF.normal, top: hairTex, back: hairTex, side: hairSide, bottom: new THREE.Color(0xc49070) },
  body: { front: shirtFront, side: shirtTex, top: shirtTex, bottom: shirtTex, back: shirtTex },
  arm: { all: armTex, top: shirtTex, bottom: new THREE.Color(0xe2ac7e) },
  leg: { all: legTex, top: legTex, bottom: new THREE.Color(0x464646) },
});
mc.add(you.root);
// armor pieces
const armor = {};
{
  const mat = boxMats({ all: ironTex }); const hm = boxMats({ all: ironHelm, front: faceTex((g, r) => { noiseFill(g, [200, 200, 206], r, .07); px(g, 0, 3, 'rgba(0,0,0,0)', 8, 5); }) });
  hm[4].transparent = true; hm[4].alphaTest = .5;
  armor.helmet = part(.58, .3, .58, hm, .45); you.head.add(armor.helmet);
  armor.chest = part(.56, .62, .32, mat, .43); you.body.add(armor.chest);
  armor.armL = part(.3, .36, .3, mat, -.08); you.armL.add(armor.armL);
  armor.armR = part(.3, .36, .3, mat, -.08); you.armR.add(armor.armR);
  armor.legs = [part(.29, .5, .29, mat, -.27), part(.29, .5, .29, mat, -.27)]; you.legL.add(armor.legs[0]); you.legR.add(armor.legs[1]);
  armor.boots = [part(.3, .2, .3, mat, -.66), part(.3, .2, .3, mat, -.66)]; you.legL.add(armor.boots[0]); you.legR.add(armor.boots[1]);
}
// sword + shield
function swordMesh() {
  const g = new THREE.Group();
  const blade = new THREE.Mesh(new THREE.BoxGeometry(.07, .62, .03), new THREE.MeshLambertMaterial({ color: 0xe8eef2, emissive: 0x202830 }));
  blade.position.y = .42; const tip = new THREE.Mesh(new THREE.BoxGeometry(.05, .06, .03), blade.material); tip.position.y = .75;
  const edge = new THREE.Mesh(new THREE.BoxGeometry(.02, .6, .035), new THREE.MeshLambertMaterial({ color: 0x9aa4ac })); edge.position.set(0, .42, 0);
  const guard = new THREE.Mesh(new THREE.BoxGeometry(.26, .05, .06), new THREE.MeshLambertMaterial({ color: 0x6a4a2a })); guard.position.y = .1;
  const grip = new THREE.Mesh(new THREE.BoxGeometry(.05, .2, .05), new THREE.MeshLambertMaterial({ color: 0x5a3a1a }));
  [blade, tip, edge, guard, grip].forEach(m => { m.castShadow = true; g.add(m); });
  return g;
}
const sword = swordMesh();
const swordHolder = new THREE.Group(); swordHolder.position.set(0, -.62, .05); swordHolder.rotation.x = Math.PI / 2 - .25; swordHolder.add(sword); you.armR.add(swordHolder);
const shield = new THREE.Group();
{
  const wood = new THREE.Mesh(new THREE.BoxGeometry(.07, .62, .46), boxMats({ all: T.planks }));
  const rim = new THREE.Mesh(new THREE.BoxGeometry(.06, .66, .5), new THREE.MeshLambertMaterial({ color: 0x9a9aa4 }));
  const boss = new THREE.Mesh(new THREE.BoxGeometry(.08, .12, .12), new THREE.MeshLambertMaterial({ color: 0xb0b0b8 }));
  rim.position.x = -.005; wood.position.x = .01; boss.position.x = .045; [rim, wood, boss].forEach(m => { m.castShadow = true; shield.add(m); });
  shield.position.set(.2, -.45, .05); you.armL.add(shield);
}
// torch held? (light)
const torchLight = new THREE.PointLight(0xffa040, 0, 16, 1.2); mc.add(torchLight);
const spiderLight = new THREE.PointLight(0xb0c0ff, 0, 10, 1.2); mc.add(spiderLight);

// mobs
const zombieFace = faceTex((g, r) => { noiseFill(g, [84, 140, 66], r, .1); px(g, 1, 3, '#1a2a1a', 2, 2); px(g, 5, 3, '#1a2a1a', 2, 2); px(g, 3, 5, '#3a5a30', 2, 1); px(g, 2, 6, '#2a4024', 4, 1); });
const zSkin = faceTex((g, r) => noiseFill(g, [84, 140, 66], r, .12));
const zShirt = faceTex((g, r) => { noiseFill(g, [40, 150, 160], r, .1); px(g, 2, 6, '#5a8c48', 2, 2); });
const zArm = faceTex((g, r) => { noiseFill(g, [40, 150, 160], r, .1); px(g, 0, 3, '#5a8c48', 8, 5); });
const zLeg = faceTex((g, r) => noiseFill(g, [60, 56, 150], r, .1));
function makeZombie() { const z = humanoid({ head: { front: zombieFace, all: zSkin }, body: { all: zShirt }, arm: { all: zArm }, leg: { all: zLeg } }); mc.add(z.root); return z; }
const skFace = faceTex((g, r) => { noiseFill(g, [200, 200, 196], r, .06); px(g, 1, 3, '#202020', 2, 2); px(g, 5, 3, '#202020', 2, 2); px(g, 3, 5, '#555'); px(g, 1, 6, '#404040', 6, 1); });
const skBone = faceTex((g, r) => { noiseFill(g, [196, 196, 190], r, .06); });
const skRib = faceTex((g, r) => { px(g, 0, 0, '#222', 8, 8); for (let y = 0; y < 8; y += 2) px(g, 1, y, '#c8c8c0', 6, 1); px(g, 3, 0, '#c8c8c0', 2, 8); });
function makeSkeleton() {
  const s = humanoid({ head: { front: skFace, all: skBone }, body: { all: skRib }, arm: { all: skBone }, leg: { all: skBone }, limb: .12 });
  const bow = new THREE.Group(); const bm = new THREE.MeshLambertMaterial({ color: 0x7a5230 });
  for (let i = -3; i <= 3; i++) { const b = new THREE.Mesh(new THREE.BoxGeometry(.05, .12, .05), bm); b.position.set(0, i * .1, Math.abs(i) * Math.abs(i) * .012 - .1); bow.add(b); }
  const str = new THREE.Mesh(new THREE.BoxGeometry(.01, .7, .01), new THREE.MeshBasicMaterial({ color: 0xdddddd })); str.position.z = .03; bow.add(str);
  bow.position.set(0, -.62, .05); s.armL.add(bow); s.bow = bow; mc.add(s.root); return s;
}
function makeSpider() {
  const g = new THREE.Group(); const dark = new THREE.MeshLambertMaterial({ color: 0x3a3028 });
  const abd = new THREE.Mesh(new THREE.BoxGeometry(.75, .6, .85), lam(faceTex((gg, r) => { noiseFill(gg, [58, 48, 40], r, .15); px(gg, 2, 2, '#5a4030', 4, 1); }))); abd.position.set(0, .55, -.6);
  const tho = new THREE.Mesh(new THREE.BoxGeometry(.5, .45, .45), dark); tho.position.set(0, .5, 0);
  const eyeT = faceTex((gg, r) => { noiseFill(gg, [50, 42, 36], r, .1); px(gg, 1, 3, '#ff2020', 2, 1); px(gg, 5, 3, '#ff2020', 2, 1); px(gg, 3, 2, '#ff2020'); px(gg, 4, 2, '#ff2020'); px(gg, 2, 5, '#ff4040'); px(gg, 5, 5, '#ff4040'); });
  const headMats = boxMats({ all: new THREE.Color(0x3a3028), front: eyeT }); headMats[4].emissive = new THREE.Color(0xff2020); headMats[4].emissiveMap = eyeT; headMats[4].emissiveIntensity = 1.4;
  const head = new THREE.Mesh(new THREE.BoxGeometry(.55, .5, .5), headMats); head.position.set(0, .55, .45);
  [abd, tho, head].forEach(m => { m.castShadow = true; g.add(m); });
  const legs = [];
  for (let i = 0; i < 8; i++) {
    const side = i < 4 ? 1 : -1, k = i % 4;
    const pv = new THREE.Group(); pv.position.set(side * .22, .55, .3 - k * .2);
    const l = new THREE.Mesh(new THREE.BoxGeometry(1.1, .1, .1), dark); l.position.x = side * .55; l.castShadow = true; pv.add(l);
    pv.rotation.y = side * (k - 1.5) * .35; pv.userData = { side, k }; g.add(pv); legs.push(pv);
  }
  const s = { root: g, legs }; mc.add(g); return s;
}
const crTex = faceTex((g, r) => { for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { const v = r(); px(g, x, y, v < .2 ? '#a8d898' : v < .55 ? '#5aa848' : v < .8 ? '#3e8a34' : '#73b862'); } });
const crFace = faceTex((g, r) => { for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { const v = r(); px(g, x, y, v < .2 ? '#a8d898' : v < .55 ? '#5aa848' : v < .8 ? '#3e8a34' : '#73b862'); } px(g, 1, 2, '#111', 2, 2); px(g, 5, 2, '#111', 2, 2); px(g, 3, 4, '#111', 2, 2); px(g, 2, 5, '#111', 4, 2); px(g, 2, 7, '#111'); px(g, 5, 7, '#111'); });
function makeCreeper() {
  const g = new THREE.Group(); const flash = { value: 0 };
  const mats = []; const mm = (faces) => { const m = boxMats(faces); m.forEach(x => mats.push(x)); return m; };
  const body = new THREE.Mesh(new THREE.BoxGeometry(.5, .75, .25), mm({ all: crTex })); body.position.y = .75;
  const head = new THREE.Mesh(new THREE.BoxGeometry(.5, .5, .5), mm({ all: crTex, front: crFace })); head.position.y = 1.375;
  g.add(body, head); const feet = [];
  for (const [x, z] of [[.125, .25], [-.125, .25], [.125, -.25], [-.125, -.25]]) { const f = new THREE.Mesh(new THREE.BoxGeometry(.25, .38, .25), mm({ all: crTex })); f.position.set(x, .19, z); g.add(f); feet.push(f); }
  g.children.forEach(c => c.castShadow = true);
  mc.add(g);
  return { root: g, head, feet, setFlash: v => mats.forEach(m => { m.emissive = new THREE.Color(0xffffff); m.emissiveIntensity = v; }) };
}
function makeVillager(robeCol) {
  const robe = faceTex((g, r) => { noiseFill(g, robeCol, r, .08); px(g, 3, 0, '#6a4a30', 2, 8); });
  const vFace = faceTex((g, r) => { noiseFill(g, [190, 140, 105], r, .05); px(g, 1, 2, '#3a2418', 6, 1); px(g, 1, 3, '#fff'); px(g, 2, 3, '#2a8a3a'); px(g, 5, 3, '#2a8a3a'); px(g, 6, 3, '#fff'); });
  const v = humanoid({ head: { front: vFace, all: new THREE.Color(0xbe8c69) }, body: { all: robe }, arm: { all: robe }, leg: { all: robe } });
  const nose = new THREE.Mesh(new THREE.BoxGeometry(.13, .25, .13), new THREE.MeshLambertMaterial({ color: 0xaa7a5a })); nose.position.set(0, .12, .3); v.head.add(nose);
  v.armL.rotation.x = v.armR.rotation.x = -1.1; v.armL.rotation.z = -.5; v.armR.rotation.z = .5;
  mc.add(v.root); return v;
}
const zombies = [makeZombie(), makeZombie(), makeZombie()];
const skeleton = makeSkeleton();
const spider = makeSpider();
const creeper = makeCreeper();
const villagers = [makeVillager([120, 84, 52]), makeVillager([230, 230, 220]), makeVillager([150, 110, 60])];
// MC bed
const mcBed = new THREE.Group();
{
  const red = new THREE.Mesh(new THREE.BoxGeometry(1.35, .2, 1), boxMats({ all: T.wool_red })); red.position.set(-.33, .45, 0);
  const pillow = new THREE.Mesh(new THREE.BoxGeometry(.65, .22, 1), boxMats({ all: T.wool_white })); pillow.position.set(.67, .46, 0);
  const frame = new THREE.Mesh(new THREE.BoxGeometry(2, .3, 1), boxMats({ all: T.planks })); frame.position.y = .2;
  [red, pillow, frame].forEach(m => { m.castShadow = m.receiveShadow = true; mcBed.add(m); });
  for (const [x, z] of [[-.9, .4], [.9, .4], [-.9, -.4], [.9, -.4]]) { const l = new THREE.Mesh(new THREE.BoxGeometry(.2, .1, .2), boxMats({ all: T.planks })); l.position.set(x, .02, z); mcBed.add(l); }
  mcBed.position.set(SPAWN.x, groundY(0, 0), SPAWN.z); mc.add(mcBed);
}
// chest
const chest = new THREE.Group();
{
  const ct = faceTex((g, r) => { noiseFill(g, [150, 100, 40], r, .1); px(g, 0, 0, '#5a3a18', 8, 1); px(g, 0, 7, '#5a3a18', 8, 1); px(g, 0, 0, '#5a3a18', 1, 8); px(g, 7, 0, '#5a3a18', 1, 8); });
  const base = new THREE.Mesh(new THREE.BoxGeometry(.9, .62, .9), boxMats({ all: ct })); base.position.y = .31;
  const inner = new THREE.Mesh(new THREE.BoxGeometry(.8, .05, .8), new THREE.MeshBasicMaterial({ color: 0x2a1a08 })); inner.position.y = .6;
  const lidP = new THREE.Group(); lidP.position.set(0, .62, -.45);
  const lid = new THREE.Mesh(new THREE.BoxGeometry(.9, .24, .9), boxMats({ all: ct })); lid.position.set(0, .12, .45);
  const latch = new THREE.Mesh(new THREE.BoxGeometry(.12, .2, .06), new THREE.MeshLambertMaterial({ color: 0xc0c0c0 })); latch.position.set(0, .02, .92);
  lidP.add(lid, latch); [base, lid].forEach(m => { m.castShadow = m.receiveShadow = true; });
  chest.add(base, inner, lidP); chest.lid = lidP;
  chest.position.set(TEMPLE.x + 1, 7, TEMPLE.z); chest.rotation.y = -Math.PI / 2; mc.add(chest);
}
const chestLight = new THREE.PointLight(0xffc860, 0, 8, 1.2); mc.add(chestLight);
const templeLights = [new THREE.PointLight(0xff9a40, 0, 14, 1.2), new THREE.PointLight(0xff9a40, 0, 14, 1.2)];
templeLights[0].position.set(TEMPLE.x - 3, 9.2, TEMPLE.z - 2.4); templeLights[1].position.set(TEMPLE.x - 3, 9.2, TEMPLE.z + 2.4); templeLights.forEach(l => mc.add(l));
const torchBlocks = [];
function torchMesh() { const g = new THREE.Group(); const s = new THREE.Mesh(new THREE.BoxGeometry(.12, .55, .12), new THREE.MeshLambertMaterial({ color: 0x6a4a2a })); s.position.y = .27; const f = new THREE.Mesh(new THREE.BoxGeometry(.14, .14, .14), new THREE.MeshBasicMaterial({ color: 0xffd060, toneMapped: false })); f.position.y = .6; g.add(s, f); mc.add(g); return g; }
for (const l of templeLights) { const t = torchMesh(); t.position.copy(l.position).add(V(.4, -.9, 0)); torchBlocks.push(t); }
const arenaTorch = torchMesh(); arenaTorch.position.set(ARENA.x + 1.6, groundY(ARENA.x + 2, ARENA.z), ARENA.z + 1.2);

// floating item / particles / arrow / crack
const dropItem = new THREE.Mesh(new THREE.BoxGeometry(.3, .3, .3), M.log); dropItem.castShadow = true; mc.add(dropItem);
const breakBlock = new THREE.Mesh(new THREE.BoxGeometry(1.002, 1.002, 1.002), M.log); breakBlock.castShadow = true; mc.add(breakBlock);
const crackMat = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, opacity: 0 });
const crackTexs = [0, 1, 2, 3, 4].map(st => ptex((x, y, r) => { const c = (x * 13 + y * 7) % 11 < st * 1.8 && Math.abs(x - 7.5) + Math.abs(y - 7.5) < 3 + st * 2.5 && ((x + y) % 3 === 0 || (x * y) % 5 === 1); return c ? [20, 20, 20, .85] : null; }, 16, 60 + st));
const crack = new THREE.Mesh(new THREE.BoxGeometry(1.01, 1.01, 1.01), crackMat); mc.add(crack);
const arrow = new THREE.Group();
{ const s = new THREE.Mesh(new THREE.BoxGeometry(.04, .04, .7), new THREE.MeshLambertMaterial({ color: 0x8a6a3a })); const tip = new THREE.Mesh(new THREE.BoxGeometry(.07, .07, .1), new THREE.MeshLambertMaterial({ color: 0x777777 })); tip.position.z = .37; const fe = new THREE.Mesh(new THREE.BoxGeometry(.02, .12, .14), new THREE.MeshLambertMaterial({ color: 0xeeeeee })); fe.position.z = -.3; arrow.add(s, tip, fe); mc.add(arrow); }
const MAXP = 1400;
const parts = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial({ color: 0xffffff }), MAXP);
parts.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAXP * 3), 3); parts.frustumCulled = false; mc.add(parts);
const glowParts = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }), 600);
glowParts.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(600 * 3), 3); glowParts.frustumCulled = false; mc.add(glowParts);
let bursts = [];
function burst(o) { bursts.push(o); }
function updateParticles(t) {
  const ob = new THREE.Object3D(); let n = 0, ng = 0;
  for (const b of bursts) {
    const dt = t - b.t0; if (dt < 0 || dt > b.life) continue;
    const r = rng(b.seed);
    for (let i = 0; i < b.n; i++) {
      const th = r() * Math.PI * 2, ph = Math.acos(lerp(-1, 1, r()) * (b.flat ?? 1));
      const sp = b.speed * (.35 + r() * .65);
      const dir = V(Math.sin(ph) * Math.cos(th), Math.abs(Math.cos(ph)) * (b.up ?? 1) + (b.lift ?? 0), Math.sin(ph) * Math.sin(th));
      const drag = b.drag ?? 1.5; const d = (1 - Math.exp(-drag * dt)) / drag;
      const p = b.o.clone().addScaledVector(dir, sp * d); p.y -= .5 * (b.g ?? 4) * dt * dt;
      if (b.floor !== undefined) p.y = Math.max(p.y, b.floor);
      const life = b.life * (.6 + r() * .4); const k = clamp(1 - dt / life); if (k <= 0) continue;
      const s = b.size * (b.grow ? (1 + dt * b.grow) : 1) * Math.pow(k, .5) * (.6 + r() * .6);
      ob.position.copy(p); ob.rotation.set(r() * 6 + dt * 3, r() * 6, 0); ob.scale.setScalar(s); ob.updateMatrix();
      const col = new THREE.Color(b.cols[Math.floor(r() * b.cols.length)]);
      if (b.glow && ng < 600) { glowParts.setMatrixAt(ng, ob.matrix); glowParts.setColorAt(ng++, col); }
      else if (n < MAXP) { parts.setMatrixAt(n, ob.matrix); parts.setColorAt(n++, col); }
    }
  }
  parts.count = n; glowParts.count = ng;
  parts.instanceMatrix.needsUpdate = true; parts.instanceColor.needsUpdate = true;
  glowParts.instanceMatrix.needsUpdate = true; glowParts.instanceColor.needsUpdate = true;
}
const poof = (o, t0, seed) => burst({ o, t0, n: 26, speed: 1.6, size: .22, life: 1.0, cols: [0xffffff, 0xdddddd, 0xbbbbbb], g: -.6, drag: 2.5, seed, grow: .6 });

// ------------------------------------------------------------------ real-world bedroom (toon)
const room = new THREE.Scene();
const gradMap = (() => { const d = new Uint8Array([90, 170, 255]); const t = new THREE.DataTexture(d, 3, 1, THREE.RedFormat); t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true; return t; })();
const toon = (color, extra = {}) => new THREE.MeshToonMaterial({ color, gradientMap: gradMap, ...extra });
const outlineMat = new THREE.MeshBasicMaterial({ color: 0x16100c, side: THREE.BackSide });
function tmesh(geo, mat, outline = .03, parent = room) {
  const m = new THREE.Mesh(geo, mat); m.castShadow = true; m.receiveShadow = true; parent.add(m);
  if (outline) { const o = new THREE.Mesh(geo, outlineMat); o.scale.setScalar(1 + outline); m.add(o); m.outline = o; }
  return m;
}
const rbox = (w, h, d) => new THREE.BoxGeometry(w, h, d);
function canvasTex(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d')); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }
{
  const floorT = canvasTex(512, 512, g => { g.fillStyle = '#9a6a44'; g.fillRect(0, 0, 512, 512); for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? '#93653f' : '#a2704a'; g.fillRect(0, i * 64, 512, 62); g.fillStyle = '#7a5232'; g.fillRect(0, i * 64 + 62, 512, 2); for (let k = 0; k < 3; k++) g.fillRect(((i * 197 + k * 173) % 512), i * 64, 2, 62); } });
  floorT.wrapS = floorT.wrapT = THREE.RepeatWrapping; floorT.repeat.set(2, 2);
  const floor = tmesh(rbox(10, .2, 10), toon(0xffffff, { map: floorT }), 0); floor.position.set(0, -.1, 0);
  const wallT = canvasTex(256, 256, g => { g.fillStyle = '#5f5aa8'; g.fillRect(0, 0, 256, 256); g.fillStyle = '#6862b4'; for (let i = 0; i < 256; i += 32) g.fillRect(i, 0, 14, 256); g.fillStyle = 'rgba(255,255,255,.12)'; for (let i = 0; i < 40; i++) g.fillRect((i * 67) % 256, (i * 131) % 256, 4, 4); });
  wallT.wrapS = wallT.wrapT = THREE.RepeatWrapping; wallT.repeat.set(4, 2);
  const back = tmesh(rbox(10, 5, .2), toon(0xffffff, { map: wallT }), 0); back.position.set(0, 2.5, -4.1);
  const left = tmesh(rbox(.2, 5, 10), toon(0xffffff, { map: wallT }), 0); left.position.set(-4.6, 2.5, 0);
  const right = tmesh(rbox(.2, 5, 10), toon(0xffffff, { map: wallT }), 0); right.position.set(4.6, 2.5, 0);
  const trim = tmesh(rbox(10, .14, .1), toon(0xf2e6d0), 0); trim.position.set(0, .07, -3.97);
  // window with night sky
  const skyT = canvasTex(256, 320, g => { const gr = g.createLinearGradient(0, 0, 0, 320); gr.addColorStop(0, '#0d1236'); gr.addColorStop(1, '#2a3570'); g.fillStyle = gr; g.fillRect(0, 0, 256, 320); g.fillStyle = '#fff'; for (let i = 0; i < 70; i++) g.fillRect((i * 97) % 256, (i * 53) % 320, i % 5 ? 2 : 3, i % 5 ? 2 : 3); g.fillStyle = '#f4f0d8'; g.beginPath(); g.arc(180, 80, 34, 0, 7); g.fill(); g.fillStyle = '#0d1236'; g.beginPath(); g.arc(196, 70, 30, 0, 7); g.fill(); g.fillStyle = '#1b2350'; for (let x = 0; x < 256; x += 36) g.fillRect(x, 250 - (x * 7 % 40), 30, 80); g.fillStyle = '#ffd86a'; for (let i = 0; i < 12; i++) g.fillRect((i * 41) % 256 + 6, 262 + (i * 17) % 40, 5, 6); });
  const win = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 2), new THREE.MeshBasicMaterial({ map: skyT })); win.position.set(1.2, 2.7, -3.99); room.add(win);
  const fr = toon(0xf0e8dc);
  for (const [x, y, w, h] of [[1.2, 3.72, 1.8, .14], [1.2, 1.68, 1.8, .14], [.32, 2.7, .14, 2.1], [2.08, 2.7, .14, 2.1], [1.2, 2.7, .08, 2], [1.2, 2.7, 1.6, .08]]) { const b = tmesh(rbox(w, h, .12), fr, .02); b.position.set(x, y, -3.95); }
  const sill = tmesh(rbox(2, .1, .3), fr, .02); sill.position.set(1.2, 1.6, -3.85);
  // poster
  const posterT = canvasTex(128, 160, g => { g.fillStyle = '#20242c'; g.fillRect(0, 0, 128, 160); const t = (x, y, s, c) => { g.fillStyle = c; g.fillRect(x, y, s, s); }; for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) t(32 + x * 8, 40 + y * 8, 8, y < 2 ? (x + y) % 3 ? '#6aa840' : '#5a9634' : (x * y) % 3 ? '#8a6040' : '#7a5236'); g.fillStyle = '#fff'; g.font = 'bold 18px Inter'; g.textAlign = 'center'; g.fillText('BLOCKS', 64, 130); });
  const poster = new THREE.Mesh(new THREE.PlaneGeometry(.9, 1.15), toon(0xffffff, { map: posterT })); poster.position.set(-1.6, 2.9, -3.98); room.add(poster);
  // rug
  const rug = tmesh(new THREE.CylinderGeometry(1.4, 1.4, .03, 40), toon(0x3f8f7a), 0); rug.position.set(.4, .02, -.6); rug.scale.z = .7;
}
// bed (long axis x, head at +x)
const BED = { x: 1.5, z: -3.05 };
{
  const wood = toon(0x9b6338);
  const frame = tmesh(rbox(2.9, .42, 1.5), wood); frame.position.set(BED.x, .32, BED.z);
  const head = tmesh(rbox(.16, 1.2, 1.5), wood); head.position.set(BED.x + 1.45, .7, BED.z);
  const foot = tmesh(rbox(.16, .75, 1.5), wood); foot.position.set(BED.x - 1.45, .45, BED.z);
  const mat = tmesh(rbox(2.7, .22, 1.38), toon(0xf4f2ee), .02); mat.position.set(BED.x, .64, BED.z);
  const pil = tmesh(new THREE.CapsuleGeometry(.18, .7, 6, 12), toon(0xffffff), .03); pil.rotation.x = Math.PI / 2; pil.position.set(BED.x + 1.05, .82, BED.z); pil.scale.set(1.3, 1, .7);
}
const blanket = tmesh(new THREE.CapsuleGeometry(.36, 1.3, 6, 16), toon(0x3d74d6), .025); blanket.rotation.z = Math.PI / 2;
const blanketPattern = null;
// nightstand + lamp + clock
const lampLight = new THREE.PointLight(0xffc27a, 0, 14, 1.3);
const lampShadeMat = toon(0xf4d08a, { emissive: 0x000000 });
{
  const ns = tmesh(rbox(.7, .7, .6), toon(0xa06a40)); ns.position.set(3.65, .35, -3.4);
  const base = tmesh(new THREE.CylinderGeometry(.08, .12, .32, 16), toon(0x444444)); base.position.set(3.7, .86, -3.5);
  const shade = tmesh(new THREE.CylinderGeometry(.16, .26, .3, 20, 1, true), lampShadeMat, .03); shade.position.set(3.7, 1.15, -3.5); shade.material.side = THREE.DoubleSide;
  lampLight.position.set(3.7, 1.05, -3.3); room.add(lampLight);
  const clockT = canvasTex(160, 80, g => { g.fillStyle = '#111'; g.fillRect(0, 0, 160, 80); g.fillStyle = '#ff3b3b'; g.font = 'bold 50px Inter'; g.textAlign = 'center'; g.fillText('2:00', 80, 58); });
  const clock = tmesh(rbox(.34, .17, .14), toon(0x222222), .03); clock.position.set(3.45, .79, -3.25); clock.rotation.y = -.35;
  const face = new THREE.Mesh(new THREE.PlaneGeometry(.3, .15), new THREE.MeshBasicMaterial({ map: clockT, toneMapped: false })); face.position.z = .071; clock.add(face);
}
// desk + PC
const screenOn = canvasTex(320, 200, g => {
  const gr = g.createLinearGradient(0, 0, 0, 200); gr.addColorStop(0, '#5a9cf0'); gr.addColorStop(1, '#bcdcff'); g.fillStyle = gr; g.fillRect(0, 0, 320, 200);
  g.fillStyle = '#fff'; [[30, 30], [180, 20], [250, 45]].forEach(([x, y]) => g.fillRect(x, y, 50, 10));
  g.fillStyle = '#fff6c0'; g.fillRect(260, 12, 26, 26);
  for (let x = 0; x < 320; x += 16) { const h = 120 + Math.round(Math.sin(x * .03) * 2 + Math.cos(x * .07)) * 16; g.fillStyle = '#6aa840'; g.fillRect(x, h, 16, 8); g.fillStyle = '#86603e'; g.fillRect(x, h + 8, 16, 200); }
  g.fillStyle = '#5a3a1a'; g.fillRect(84, 72, 12, 48); g.fillStyle = '#3e8a2e'; g.fillRect(64, 40, 52, 36);
  g.fillStyle = 'rgba(0,0,0,.55)'; g.fillRect(100, 176, 120, 16); g.fillStyle = '#ddd'; for (let i = 0; i < 9; i++) g.fillRect(102 + i * 13, 178, 12, 12);
});
const screenMat = new THREE.MeshBasicMaterial({ map: screenOn, toneMapped: false });
const monitorLight = new THREE.PointLight(0x8ec8ff, 0, 9, 1.4);
const DESK = { x: -2.7, z: -3.35 };
{
  const wood = toon(0xb07a48);
  const top = tmesh(rbox(1.9, .1, .9), wood); top.position.set(DESK.x, .82, DESK.z);
  for (const [dx, dz] of [[-.85, -.38], [.85, -.38], [-.85, .38], [.85, .38]]) { const l = tmesh(rbox(.08, .82, .08), wood, .05); l.position.set(DESK.x + dx, .41, DESK.z + dz); }
  const mon = tmesh(rbox(1.0, .66, .07), toon(0x1c1c22)); mon.position.set(DESK.x, 1.42, DESK.z - .2);
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(.9, .56), screenMat); scr.position.set(DESK.x, 1.42, DESK.z - .162); room.add(scr);
  const st = tmesh(rbox(.08, .3, .08), toon(0x1c1c22)); st.position.set(DESK.x, 1.0, DESK.z - .22);
  const kb = tmesh(rbox(.6, .04, .2), toon(0x2a2a30), .04); kb.position.set(DESK.x, .89, DESK.z + .15);
  const mouse = tmesh(new THREE.SphereGeometry(.05, 12, 8), toon(0x2a2a30), .08); mouse.scale.set(1, .5, 1.4); mouse.position.set(DESK.x + .5, .89, DESK.z + .15);
  const pc = tmesh(rbox(.32, .65, .7), toon(0x2a2a30)); pc.position.set(DESK.x + 1.15, .33, DESK.z);
  const led = new THREE.Mesh(rbox(.02, .5, .02), new THREE.MeshBasicMaterial({ color: 0x40ffd0, toneMapped: false })); led.position.set(DESK.x + .99, .36, DESK.z + .35); room.add(led); room.userData.led = led;
  monitorLight.position.set(DESK.x, 1.4, DESK.z + .5); room.add(monitorLight);
}
const chair = new THREE.Group(); room.add(chair);
{
  const c = toon(0xd04848);
  const seat = tmesh(rbox(.6, .1, .6), c, .04, chair); seat.position.y = .55;
  const bk = tmesh(rbox(.6, .7, .1), c, .04, chair); bk.position.set(0, .95, .3);
  const post = tmesh(new THREE.CylinderGeometry(.04, .04, .45, 8), toon(0x333333), .1, chair); post.position.y = .28;
  const base = tmesh(new THREE.CylinderGeometry(.3, .3, .05, 16), toon(0x333333), .05, chair); base.position.y = .03;
  chair.position.set(DESK.x, 0, DESK.z + 1.05);
}
// room lights
const roomAmb = new THREE.HemisphereLight(0x8a92d8, 0x3a3048, 1.5);
const fillLight = new THREE.DirectionalLight(0xc0c8ff, .7); fillLight.position.set(0, 3, 8); room.add(fillLight); room.add(roomAmb);
const moonLight = new THREE.DirectionalLight(0x9fb4ff, 1.4); moonLight.position.set(3, 6, -8); moonLight.castShadow = true;
moonLight.shadow.mapSize.set(1024, 1024); Object.assign(moonLight.shadow.camera, { left: -6, right: 6, top: 6, bottom: -6 }); room.add(moonLight);
room.background = new THREE.Color(0x0b0c1c);

// cartoon boy (real world)
const boy = {};
{
  const skin = toon(0xf5c79a, { emissive: 0x6a4020 }), hoodie = toon(0xf08a24, { emissive: 0x5a2a00 }), black = new THREE.MeshBasicMaterial({ color: 0x16100c }), white = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const root = new THREE.Group(); room.add(root);
  const torso = new THREE.Group(); torso.position.y = .62; root.add(torso);        // pivot at hips
  const body = tmesh(new THREE.CapsuleGeometry(.24, .3, 8, 20), hoodie, .045, torso); body.position.y = .3; body.scale.set(1, 1, .82);
  const pocket = new THREE.Mesh(new THREE.BoxGeometry(.26, .08, .02), toon(0xd8701a)); pocket.position.set(0, .2, .2); torso.add(pocket);
  const headG = new THREE.Group(); headG.position.y = .78; torso.add(headG);
  const head = tmesh(new THREE.SphereGeometry(.33, 40, 28), skin, .045, headG); head.position.y = .28;
  const hair = tmesh(new THREE.SphereGeometry(.345, 40, 20, 0, Math.PI * 2, 0, 1.6), toon(0x4a2c1a), .04, headG); hair.position.y = .29; hair.rotation.x = -.62;
  const bang = tmesh(new THREE.SphereGeometry(.2, 20, 10), toon(0x4a2c1a), .06, headG); bang.position.set(.1, .5, .2); bang.scale.set(1.3, .45, .6); bang.rotation.z = -.3;
  const eyes = [];
  for (const sx of [-1, 1]) {
    const e = new THREE.Group(); e.position.set(sx * .115, .3, .29); headG.add(e);
    const ball = new THREE.Mesh(new THREE.SphereGeometry(.078, 20, 14), white); ball.scale.z = .45; e.add(ball);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(.078, .012, 8, 24), black); e.add(ring);
    const pup = new THREE.Mesh(new THREE.SphereGeometry(.034, 14, 10), black); pup.position.z = .03; e.add(pup);
    const lid = new THREE.Mesh(new THREE.SphereGeometry(.086, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), skin); lid.rotation.x = -Math.PI / 2 + 0; e.add(lid);
    e.pup = pup; e.lid = lid; eyes.push(e);
  }
  const cheekM = new THREE.MeshBasicMaterial({ color: 0xf28a8a, transparent: true, opacity: .7 });
  for (const sx of [-1, 1]) { const c = new THREE.Mesh(new THREE.CircleGeometry(.055, 20), cheekM); c.position.set(sx * .2, .19, .285); c.rotation.y = sx * .5; headG.add(c); }
  const smile = new THREE.Mesh(new THREE.TorusGeometry(.07, .014, 8, 20, Math.PI), black); smile.position.set(0, .17, .31); smile.rotation.z = Math.PI; headG.add(smile);
  const flat = new THREE.Mesh(new THREE.BoxGeometry(.09, .02, .02), black); flat.position.set(0, .15, .315); headG.add(flat);
  const open = new THREE.Mesh(new THREE.SphereGeometry(.06, 16, 12), new THREE.MeshBasicMaterial({ color: 0x5a1a1a })); open.position.set(0, .14, .3); open.scale.set(1, 1.2, .3); headG.add(open);
  const openO = new THREE.Mesh(new THREE.TorusGeometry(.06, .012, 8, 20), black); openO.scale.set(1, 1.2, 1); open.add(openO); openO.scale.set(1, 1, 1);
  // arms (stick)
  const arm = (sx) => { const sh = new THREE.Group(); sh.position.set(sx * .22, .5, 0); torso.add(sh); const up = new THREE.Mesh(new THREE.CylinderGeometry(.03, .03, .42, 8), black); up.position.y = -.21; sh.add(up); const hand = new THREE.Mesh(new THREE.SphereGeometry(.05, 12, 8), black); hand.position.y = -.43; sh.add(hand); sh.rotation.z = sx * .18; return sh; };
  const armL = arm(1), armR = arm(-1);
  const leg = (sx) => { const hp = new THREE.Group(); hp.position.set(sx * .1, 0, 0); root.add(hp); hp.position.y = .62; const l = new THREE.Mesh(new THREE.CylinderGeometry(.032, .032, .58, 8), black); l.position.y = -.29; hp.add(l); const sh = new THREE.Mesh(new THREE.SphereGeometry(.08, 12, 8), black); sh.scale.set(1, .6, 1.5); sh.position.set(0, -.6, .04); hp.add(sh); return hp; };
  const legL = leg(1), legR = leg(-1);
  // sweat drops
  const sweatM = new THREE.MeshToonMaterial({ color: 0x7cc8ff, gradientMap: gradMap });
  const drops = [0, 1, 2].map(i => { const g = new THREE.Group(); const s = new THREE.Mesh(new THREE.SphereGeometry(.04, 12, 10), sweatM); const c = new THREE.Mesh(new THREE.ConeGeometry(.035, .07, 12), sweatM); c.position.y = .045; g.add(s, c); headG.add(g); return g; });
  Object.assign(boy, { root, torso, headG, eyes, smile, flat, open, armL, armR, legL, legR, drops, body });
  boy.face = (mood, openAmt = 1, look = [0, 0]) => {
    smile.visible = mood === 'smile'; flat.visible = mood === 'flat' || mood === 'sleep'; open.visible = mood === 'open' || mood === 'yawn';
    if (mood === 'yawn') open.scale.set(1.1, 1.9, .3); else open.scale.set(1, 1.2, .3);
    eyes.forEach(e => { const o = clamp(openAmt, 0, 1.3); e.lid.rotation.x = lerp(Math.PI / 2, -Math.PI / 3, Math.min(o, 1)); e.lid.visible = o < .98; e.scale.setScalar(o > 1 ? o : 1); e.pup.position.x = look[0] * .03; e.pup.position.y = look[1] * .03; e.pup.scale.setScalar(o > 1.05 ? .75 : 1); });
  };
  boy.reset = () => { root.position.set(0, 0, 0); root.rotation.set(0, 0, 0); torso.rotation.set(0, 0, 0); torso.position.y = .62; headG.rotation.set(0, 0, 0); armL.rotation.set(0, 0, .18); armR.rotation.set(0, 0, -.18); legL.rotation.set(0, 0, 0); legR.rotation.set(0, 0, 0); legL.visible = legR.visible = true; drops.forEach(d => d.visible = false); body.scale.set(1, 1, .82); boy.face('flat', 1); };
}

// ------------------------------------------------------------------ camera
const cam = new THREE.PerspectiveCamera(42, W / H, .05, 900);
function camPath(t, keys) { // keys: [{t, p:[x,y,z], l:[x,y,z], fov}] ; smooth catmull-rom over keys with eased timing
  if (t <= keys[0].t) return applyCam(keys[0], keys[0], 0);
  if (t >= keys[keys.length - 1].t) return applyCam(keys[keys.length - 1], keys[keys.length - 1], 0);
  let i = 0; while (t > keys[i + 1].t) i++;
  const a = keys[i], b = keys[i + 1], u = eio((t - a.t) / (b.t - a.t));
  const k0 = keys[Math.max(0, i - 1)], k3 = keys[Math.min(keys.length - 1, i + 2)];
  const cr = (p0, p1, p2, p3) => p1.map((_, j) => { const P0 = p0[j], P1 = p1[j], P2 = p2[j], P3 = p3[j]; return .5 * ((2 * P1) + (-P0 + P2) * u + (2 * P0 - 5 * P1 + 4 * P2 - P3) * u * u + (-P0 + 3 * P1 - 3 * P2 + P3) * u * u * u); });
  const p = cr(k0.p, a.p, b.p, k3.p), l = a.l.map((v, j) => lerp(v, b.l[j], u));
  cam.position.set(...p); cam.lookAt(...l); cam.fov = lerp(a.fov ?? 42, b.fov ?? 42, u); cam.updateProjectionMatrix();
}
function applyCam(a) { cam.position.set(...a.p); cam.lookAt(...a.l); cam.fov = a.fov ?? 42; cam.updateProjectionMatrix(); }
function shake(t, amt) { if (!amt) return; cam.position.x += Math.sin(t * 61) * amt; cam.position.y += Math.cos(t * 53) * amt * .8; cam.rotation.z += Math.sin(t * 37) * amt * .3; }

// ------------------------------------------------------------------ scene resets
function resetMC() {
  you.reset(); you.root.visible = true; you.head.mesh.material[4].map = PF.normal;
  Object.values(armor).flat().forEach(a => a.visible = false);
  sword.visible = false; shield.visible = false;
  zombies.forEach(z => { z.reset(); z.root.visible = false; });
  skeleton.reset(); skeleton.root.visible = false; spider.root.visible = false; creeper.root.visible = false; creeper.setFlash(0); creeper.root.scale.setScalar(1);
  villagers.forEach(v => v.root.visible = false);
  dropItem.visible = false; breakBlock.visible = false; crack.visible = false; arrow.visible = false;
  torchLight.intensity = 0; spiderLight.intensity = 0; chestLight.intensity = 0; templeLights.forEach(l => l.intensity = 0);
  arenaTorch.visible = false; chest.lid.rotation.x = 0; bursts = [];
  mcBed.visible = true; clouds.position.x = 0;
  swordHolder.position.set(0, -.62, .05); swordHolder.rotation.set(Math.PI / 2 - .25, 0, 0); shield.scale.setScalar(1);
}
function setFace(e) { you.head.mesh.material[4].map = PF[e]; }
function placeYou(x, z, yaw = 0, dy = 0) { you.root.position.set(x, groundY(x, z) + dy, z); you.root.rotation.y = yaw; }
const yawTo = (fx, fz, tx, tz) => Math.atan2(tx - fx, tz - fz);
function resetRoom() { boy.reset(); screenMat.color.setHex(0xffffff); monitorLight.intensity = 6; lampLight.intensity = 0; lampShadeMat.emissive.setHex(0x000000); roomAmb.intensity = 1.5; roomAmb.color.setHex(0x8a92d8); moonLight.intensity = 1.4; room.userData.led.visible = true; blanket.visible = true; blanket.position.set(BED.x - .25, .8, BED.z); blanket.scale.set(1, 1, 1.45); chair.rotation.y = 0; }
function boyInBed(sit = 0) {
  boy.root.position.set(BED.x - .15, lerp(.33, .2, sit), BED.z + .05);
  boy.torso.rotation.z = lerp(-Math.PI / 2 + .08, -.05, sit);  // lying: head toward +x
  boy.legL.visible = boy.legR.visible = false;
  boy.armL.rotation.set(0, 0, .5); boy.armR.rotation.set(0, 0, -.5);
}

// ------------------------------------------------------------------ shots
// each returns {scene, focus, hud, title, mblur}
const SH = {};
SH.bedroom_play = (t, D) => {
  resetRoom();
  boy.root.position.set(DESK.x, .02, DESK.z + 1.0); boy.root.rotation.y = Math.PI; chair.rotation.y = .05 * Math.sin(t * .8);
  boy.torso.position.y = .62; boy.legL.rotation.x = boy.legR.rotation.x = -1.45;
  boy.legL.children[0].position.y = -.29;
  boy.armL.rotation.set(-1.1, 0, .1); boy.armR.rotation.set(-1.1, 0, -.1);
  const ty = cue('bedroom_play', "You've"), yawn = seg(t, ty + .3, ty + .7) * (1 - seg(t, ty + 1.6, ty + 2.0));
  boy.headG.rotation.y = -.9 * yawn; boy.headG.rotation.x = -.2 * yawn;
  boy.face(yawn > .3 ? 'yawn' : 'flat', yawn > .3 ? .15 : .55 + .1 * Math.sin(t * 2), [0, 0]);
  boy.armR.rotation.x = lerp(-1.1, -2.6, yawn);
  boy.armR.rotation.z = lerp(-.1, .4, yawn);
  camPath(t, [{ t: 0, p: [1.8, 2.4, 3.6], l: [-2.0, 1.1, -2.8], fov: 46 }, { t: D, p: [-1.3, 2.05, -.8], l: [-2.85, 1.3, -3.6], fov: 40 }]);
  return { scene: room, title: { text: '2:00 AM', a: 0.25, b: D - .2 }, vign: .55 };
};
SH.bedroom_sleep = (t, D) => {
  resetRoom(); boyInBed(0);
  boy.headG.rotation.z = .08;
  const close = cue('bedroom_sleep', 'eyes');
  const open = lerp(.6, 0, seg(t, close - .3, close + 1.0)) + (t < 1 ? .1 * Math.sin(t * 3) : 0);
  boy.face('sleep', open);
  camPath(t, [{ t: 0, p: [-.4, 2.3, 1.4], l: [1.5, .8, -3.0], fov: 44 }, { t: D, p: [1.95, 1.6, -.95], l: [2.3, .95, -3.0], fov: 42 }]);
  return { scene: room, vign: .55 + .4 * seg(t, D - 1.2, D) };
};
SH.mc_wake = (t, D) => {
  resetMC(); setTime(.04, V(0, 7, 0));
  // lying on the bed facing camera (+z), head toward +x, then sit up
  const sit = eio(seg(t, D * .42, D * .85));
  const g0 = groundY(0, 0);
  you.root.position.set(-.2, lerp(g0 + .05, g0 - .12, sit), 0);
  you.hips.rotation.z = lerp(-Math.PI / 2, 0, sit);
  you.legL.rotation.x = you.legR.rotation.x = lerp(0, -1.45, sit);
  setFace(t < D * .3 ? 'blink' : (t < D * .45 ? 'normal' : 'wow'));
  you.neck.rotation.y = sit * .25 * Math.sin(t * 2.5);
  camPath(t, [{ t: 0, p: [.7, groundY(0, 0) + 1.6, 2.7], l: [.4, groundY(0, 0) + .85, 0], fov: 42 }, { t: D, p: [-1.4, groundY(0, 0) + 2.6, 4.6], l: [0, groundY(0, 0) + 1.1, 0], fov: 44 }]);
  return { scene: mc, focus: V(0, 7, 0), title: { text: 'DAY 1', a: .3, b: D + .5 } };
};
SH.mc_square = (t, D) => {
  resetMC(); setTime(.1, V(0, 7, 0));
  const gy = groundY(0, 0);
  placeYou(-.6, 1.5, .25);
  const hands = cue('mc_square', 'hands'), sunW = cue('mc_square', 'sun'), every = cue('mc_square', 'Everything');
  const raise = eio(seg(t, .1, .6)) * (1 - eio(seg(t, sunW - .3, sunW + .3)));
  you.armL.rotation.x = you.armR.rotation.x = lerp(0, -1.55, raise);
  you.armL.rotation.z = lerp(0, .25, raise); you.armR.rotation.z = lerp(0, -.25, raise);
  you.neck.rotation.x = lerp(0, .35, raise) - eio(seg(t, sunW - .3, sunW + .3)) * .55 * (1 - seg(t, every, every + .6));
  you.armL.rotation.y = Math.sin(t * 5) * .15 * raise;
  setFace(t < sunW ? 'wow' : (t < every ? 'wow' : 'normal'));
  const sd = V(Math.cos(.17), Math.sin(.17) * .85 + .02, .35).normalize();
  const sunLook = [-.6 + sd.x * 30, gy + 1.5 + sd.y * 30, 1.5 + sd.z * 30];
  const yw = .25, fx = Math.sin(yw), fz = Math.cos(yw), rx = Math.cos(yw), rz = -Math.sin(yw);
  const bx = -.6, bz = 1.5, hy = gy + 1.5;
  const at = (f, r, h) => [bx + fx * f + rx * r, hy + h, bz + fz * f + rz * r];
  camPath(t, [
    { t: 0, p: at(3.0, -1.6, .15), l: at(.5, 0, -.05), fov: 42 },
    { t: sunW - .35, p: at(2.7, -1.3, .1), l: at(.45, 0, 0), fov: 42 },
    { t: sunW + .45, p: at(-1.6, -.9, .35), l: sunLook, fov: 52 },
    { t: every + .15, p: [-4, gy + 3, 7], l: [8, gy + 2, -2], fov: 48 },
    { t: D, p: [-9, gy + 8, 12], l: [10, gy + 1, -4], fov: 50 },
  ]);
  return { scene: mc, focus: V(0, 7, 0), hud: { a: 0 } };
};
SH.mc_punch = (t, D) => {
  resetMC(); setTime(.18, V(3, 7, -2));
  const tx = PUNCH_TREE.x, tz = PUNCH_TREE.z, g = groundY(tx, tz);
  const punchStart = cue('mc_punch', 'You', 1) + .1, brk = cue('mc_punch', 'tree') + .55;
  const walk = eio(seg(t, 0, punchStart));
  const sx = lerp(-.4, tx - .95, walk), sz = lerp(1.6, tz + .55, walk);
  placeYou(sx, sz, yawTo(sx, sz, tx, tz));
  if (walk < 1) you.walk(t * 9, walk > 0 && walk < 1 ? 1 : 0);
  const punching = t > punchStart && t < brk;
  const sw = punching ? Math.pow(Math.abs(Math.sin((t - punchStart) * 10)), .6) : 0;
  you.armR.rotation.x = punching ? lerp(-.9, -1.9, sw) : -.1; you.armR.rotation.y = punching ? .3 : 0;
  setFace(punching ? 'grit' : 'normal');
  // breaking block: bottom log of the punch tree replaced by a breakable copy
  const stage = clamp((t - punchStart) / (brk - punchStart));
  breakBlock.visible = t < brk; breakBlock.position.set(tx, g + .5, tz);
  worldMeshes.log.visible = true;
  if (t < brk) { crack.visible = t > punchStart; crack.position.copy(breakBlock.position); crackMat.map = crackTexs[Math.min(4, Math.floor(stage * 5))]; crackMat.opacity = 1; crackMat.needsUpdate = true; }
  for (let k = 0; k < 6; k++) if (punching) burst({ o: V(tx - .4, g + .7, tz + .2), t0: punchStart + k * .31, n: 6, speed: 1.2, size: .07, life: .5, cols: [0x6a5232, 0x4a3820], g: 8, seed: 30 + k });
  burst({ o: V(tx, g + .5, tz), t0: brk, n: 30, speed: 2.4, size: .1, life: .8, cols: [0x6a5232, 0x4a3820, 0xa08050], g: 9, seed: 9 });
  // drop item floats then flies to player
  if (t > brk) {
    const fly = eio(seg(t, brk + .7, brk + 1.05));
    dropItem.visible = fly < 1; dropItem.rotation.y = t * 2;
    const hp = you.root.position.clone().add(V(0, 1, 0));
    dropItem.position.set(lerp(tx, hp.x, fly), lerp(g + .35 + .08 * Math.sin(t * 5), hp.y, fly), lerp(tz, hp.z, fly));
  }
  // camera: side, slightly low
  const ex = tx - .95, ez = tz + .55, fy = yawTo(ex, ez, tx, tz), ffx = Math.sin(fy), ffz = Math.cos(fy), nx = Math.cos(fy), nz = -Math.sin(fy);
  const side = (f, r, h) => [ex + ffx * f + nx * r, g + h, ez + ffz * f + nz * r];
  camPath(t, [{ t: 0, p: [-3.5, g + 2.2, 4.4], l: [1.2, g + 1.0, -.6], fov: 48 }, { t: punchStart, p: side(.2, -5.4, 2.0), l: side(.55, 0, 1.3), fov: 46 }, { t: D, p: side(.3, -4.8, 1.8), l: side(.65, 0, 1.1), fov: 44 }]);
  const got = t > brk + 1.05;
  return { scene: mc, focus: V(tx, g, tz), hud: { a: seg(t, 0, .6), items: got ? ['log'] : [], pop: got ? seg(t, brk + 1.05, brk + 1.35) : 0, popSlot: 0 } };
};
SH.mc_explore = (t, D) => {
  resetMC(); setTime(.42);
  mcBed.visible = false;
  const vil = cue('mc_explore', 'quiet') - .35, tmp = cue('mc_explore', 'And') - .1;
  const cuts = [[0, vil], [vil, tmp], [tmp, D]];
  return { scene: mc, cuts, cutFn: (k, t) => exploreCut(k, t, D, vil, tmp), hud: { a: 1, items: ['log'] } };
};
function exploreCut(k, t, D, vil, tmp) {
  resetMC(); mcBed.visible = false; setTime(.3 + .25 * t / D);
  if (k === 0) { // running over hills
    const u = t / vil, x = lerp(6, 20, u), z = 2 + Math.sin(u * 3) * 1.2;
    const gy = groundY(x, z);
    const yAhead = groundY(x + .5, z);
    placeYou(x, z, Math.PI / 2 + Math.cos(u * 3) * .3, Math.max(0, yAhead - gy) * .5);
    you.walk(t * 13, 1.25); setFace('happy');
    camPath(t, [{ t: 0, p: [x - 7, gy + 5, z + 7], l: [x + 1, gy + 1, z], fov: 48 }, { t: vil, p: [x - 6, gy + 6, z + 6.5], l: [x + 2, gy + 1, z], fov: 48 }]);
    // fix: recompute cam as following
    cam.position.set(x - 6.5, gy + 5.2 - .1 * u, z + 7 - u); cam.lookAt(x + 1.5, gy + 1, z);
    return { focus: V(x, gy, z) };
  }
  if (k === 1) { // village walk
    const u = (t - vil) / (tmp - vil), x = lerp(29, 39, u), z = 0;
    placeYou(x, z, Math.PI / 2); you.walk(t * 8, 1); setFace('normal');
    you.neck.rotation.y = Math.sin(t * 1.3) * .4;
    const vp = [[33, -2.4, 0], [38.5, 2.2, Math.PI], [42, -1.8, -.4]];
    villagers.forEach((v, i) => { v.root.visible = true; v.root.position.set(vp[i][0], groundY(vp[i][0], vp[i][1]), vp[i][1]); v.root.rotation.y = vp[i][2] + Math.sin(t + i) * .3; v.neck.rotation.y = yawTo(vp[i][0], vp[i][1], x, z) - v.root.rotation.y; v.neck.rotation.y = clamp(v.neck.rotation.y, -1, 1); });
    cam.position.set(x - 4.8, 9.6, 1.3); cam.lookAt(x + 3, 7.6, -.2); cam.fov = 48; cam.updateProjectionMatrix();
    return { focus: V(x, 7, z) };
  }
  // temple reveal: camera rises over the dune behind the player
  const u = (t - tmp) / (D - tmp);
  placeYou(70.5, 0, Math.PI / 2); setFace('wow');
  you.neck.rotation.x = -.1;
  const dy = groundY(66, 1);
  camPath(t, [{ t: tmp, p: [66, dy + 1.4, 1.6], l: [71, dy + 1.0, 0], fov: 46 }, { t: D, p: [64.5, dy + 6.5, 5], l: [80, 10.5, -.5], fov: 48 }]);
  return { focus: V(76, 7, 0) };
}
SH.mc_loot = (t, D) => {
  resetMC(); setTime(.6, V(TEMPLE.x, 7, TEMPLE.z));
  templeLights.forEach(l => l.intensity = 9);
  const cx = TEMPLE.x + 1, gy = 7;
  const c0 = cue('mc_loot', 'chest') - .2, cSword = cue('mc_loot', 'iron'), cShield = cue('mc_loot', 'shield'), cArmor = cue('mc_loot', 'Full'), cReady = cue('mc_loot', "You've");
  placeYou(cx - 1.6, 0, Math.PI / 2);
  const open = eout(seg(t, c0, c0 + .5));
  chest.lid.rotation.x = -open * 1.6;
  chestLight.position.set(cx, gy + 1.3, 0); chestLight.intensity = 7 * open * (1 - .5 * seg(t, cArmor, cReady));
  if (open > 0) burst({ o: V(cx, gy + .7, 0), t0: c0, n: 40, speed: .9, size: .05, life: 2.6, cols: [0xffe28a, 0xfff2c0], g: -.25, drag: 1, seed: 77, glow: true, lift: .6 });
  // sword flies up from chest into hand
  const sf = seg(t, cSword - .1, cSword + .6);
  sword.visible = t > cSword - .1;
  if (sf < 1 && sf > 0) { // temporarily float in world: move holder
    swordHolder.position.set(0, lerp(-1.2, -.62, eout(sf)), lerp(1.2, .05, eout(sf)));
    swordHolder.rotation.set(Math.PI / 2 - .25, sf * Math.PI * 4, 0);
  } else { swordHolder.position.set(0, -.62, .05); swordHolder.rotation.set(Math.PI / 2 - .25, 0, 0); }
  shield.visible = t > cShield; shield.scale.setScalar(back(seg(t, cShield, cShield + .35)));
  const pieces = [armor.helmet, armor.chest, [armor.armL, armor.armR], armor.legs, armor.boots];
  pieces.forEach((p, i) => { const tt = cArmor + i * .22; [p].flat().forEach(a => { a.visible = t > tt; a.scale.setScalar(back(seg(t, tt, tt + .3))); }); });
  const ready = eio(seg(t, cReady, cReady + .6));
  you.armR.rotation.x = lerp(-.35, -2.9, ready); you.armR.rotation.z = lerp(0, .2, ready);
  you.armL.rotation.x = lerp(-.2, -.6, ready);
  setFace(t < cSword ? 'wow' : t < cReady ? 'happy' : 'grit');
  for (let i = 0; i < 5; i++) burst({ o: you.root.position.clone().add(V(0, .4 + i * .3, 0)), t0: cArmor + i * .22, n: 10, speed: 1.4, size: .05, life: .5, cols: [0xffffff, 0xe0e8ff], g: 0, seed: 200 + i, glow: true });
  // camera
  const yc = gy + 1;
  camPath(t, [
    { t: 0, p: [cx - 4.4, yc + 1.2, 1.4], l: [cx, yc - .3, 0], fov: 46 },
    { t: cSword, p: [cx - .7, yc + .55, 2.4], l: [cx - 1.1, yc + .15, 0], fov: 46 },
    { t: cArmor, p: [cx - .5, yc + .45, 2.5], l: [cx - 1.5, yc + .1, 0], fov: 46 },
    { t: cReady + .2, p: [cx - .5, yc - .45, 1.9], l: [cx - 1.6, yc + .5, 0], fov: 44 },
    { t: D, p: [cx - .3, yc - .5, 1.5], l: [cx - 1.6, yc + .65, 0], fov: 42 },
  ]);
  const items = ['log']; if (t > cSword + .6) items.unshift('sword'); if (t > cShield + .3) items.splice(1, 0, 'shield');
  return { scene: mc, focus: V(cx, gy, 0), hud: { a: 1, items, armor: seg(t, cArmor, cArmor + 1.1), pop: Math.max(seg(t, cSword + .6, cSword + .9) * (t < cSword + .9), seg(t, cShield + .3, cShield + .6) * (t < cShield + .6)), popSlot: t < cShield ? 0 : 1 } };
};
function arenaSetup(geared = true) {
  if (geared) { Object.values(armor).flat().forEach(a => { a.visible = true; a.scale.setScalar(1); }); sword.visible = true; shield.visible = true; }
  arenaTorch.visible = true;
}
SH.mc_sunset = (t, D) => {
  resetMC(); arenaSetup();
  const tod = lerp(.86, 1.12, eio(seg(t, 0, D - .2)));
  const ax = ARENA.x, az = ARENA.z;
  placeYou(ax, az, -Math.PI / 2); setFace('normal'); you.neck.rotation.x = -.05;
  torchLight.position.set(ax + 1.6, groundY(ax + 2, az) + .9, az + 1.2); torchLight.intensity = 6 * seg(tod, 1, 1.1);
  setTime(tod, V(ax, 7, az));
  camPath(t, [{ t: 0, p: [ax + 4.2, 8.3, az + 1.0], l: [ax - 6, 8.9, az - .4], fov: 50 }, { t: D, p: [ax + 5.0, 8.8, az + 1.8], l: [ax - 6, 9.4, az - .8], fov: 52 }]);
  return { scene: mc, focus: V(ax, 7, az), hud: { a: 1, items: ['sword', 'shield', 'log'], armor: 1 }, title: { text: 'NIGHT 1', a: D * .5, b: D + .6, col: '#ff5a4a' } };
};
function nightBase(t) {
  resetMC(); arenaSetup(); setTime(1.15, V(ARENA.x, 7, ARENA.z));
  torchLight.position.set(ARENA.x + 1.6, groundY(ARENA.x + 2, ARENA.z) + .9, ARENA.z + 1.2); torchLight.intensity = 14 + 1.2 * Math.sin(t * 17) * Math.sin(t * 7);
}
const ZP = [[ARENA.x - 4, ARENA.z + 2.5], [ARENA.x + 3.2, ARENA.z + 3.6], [ARENA.x - 3, ARENA.z - 3]];
const SKP = [ARENA.x - 6.5, ARENA.z - 1.5];
const CLIFF = { x: ARENA.x + 1, z: -9.6 };
function placeMobs(t, opts) {
  // zombies rise
  opts.z.forEach((rise, i) => {
    if (rise <= 0) return; const z = zombies[i]; z.root.visible = true;
    const [x, zz] = opts.zpos?.[i] ?? ZP[i];
    z.root.position.set(x, groundY(x, zz) - 1.9 * (1 - eout(rise)), zz);
    z.root.rotation.y = yawTo(x, zz, you.root.position.x, you.root.position.z);
    z.armL.rotation.x = z.armR.rotation.x = -1.5; z.walk(t * 4, opts.zwalk ?? 0); z.armL.rotation.x = z.armR.rotation.x = -1.5 + Math.sin(t * 4) * .08;
  });
}
SH.mc_mobs = (t, D) => {
  const zc = cue('mc_mobs', 'Zombies') - .15, sk = cue('mc_mobs', 'Skeletons') - .15, sp = cue('mc_mobs', 'spider') - .4;
  return { scene: mc, cuts: [[0, sk], [sk, sp], [sp, D]], cutFn: (k, tt) => mobsCut(k, tt, D, zc, sk, sp), hud: { a: 1, items: ['sword', 'shield', 'log'], armor: 1 } };
};
function mobsCut(k, t, D, zc, sk, sp) {
  nightBase(t);
  placeYou(ARENA.x, ARENA.z, -Math.PI / 2 - .3); setFace(t > zc ? 'scared' : 'normal');
  you.neck.rotation.y = Math.sin(t * 1.7) * .5;
  you.armR.rotation.x = -.5;
  const ax = ARENA.x, az = ARENA.z, gy = groundY(ax, az);
  const r0 = seg(t, zc - .2, zc + 1.1), r1 = seg(t, zc + .3, zc + 1.5), r2 = seg(t, zc + .7, zc + 1.8);
  placeMobs(t, { z: [r0, r1, k === 0 ? 0 : r2] });
  [[r0, 0], [r1, 1]].forEach(([r, i]) => { if (r > 0) burst({ o: V(ZP[i][0], groundY(ZP[i][0], ZP[i][1]) + .1, ZP[i][1]), t0: zc - .2 + i * .5, n: 24, speed: 1.6, size: .1, life: 1, cols: [0x86603e, 0x5a3e28, 0x6aa840], g: 6, seed: 300 + i }); });
  // skeleton walks out of the dark
  const skw = seg(t, sk - .2, sk + 1.2);
  if (t > sk - .5) { skeleton.root.visible = true; const x = lerp(SKP[0] - 4, SKP[0], eout(skw)), z = SKP[1]; skeleton.root.position.set(x, groundY(x, z), z); skeleton.root.rotation.y = yawTo(x, z, ax, az); skeleton.walk(t * 7, 1 - skw); skeleton.armL.rotation.x = lerp(0, -1.5, seg(t, sk + .6, sk + 1)); skeleton.armR.rotation.x = lerp(0, -1.4, seg(t, sk + .6, sk + 1)); }
  // spider crawling down the cliff face
  if (t > sp - .3) {
    spider.root.visible = true;
    const u = seg(t, sp - .3, D - .3);
    const top = groundY(CLIFF.x, CLIFF.z - 2.5), bot = gy;
    const y = lerp(top + .2, bot, eio(u));
    const onWall = y > bot + .25;
    spider.root.position.set(CLIFF.x, y + (onWall ? .2 : 0), CLIFF.z + (onWall ? 0 : 1.2 * seg(u, .85, 1)) - .2);
    spider.root.rotation.set(onWall ? Math.PI / 2 : 0, 0, 0);
    spider.legs.forEach((l, i) => l.rotation.z = Math.sin(t * 14 + i * 1.7) * .25 * (l.userData.side) - .2 * l.userData.side);
    spiderLight.position.set(CLIFF.x + 1, y + 1.5, CLIFF.z + 3); spiderLight.intensity = k === 2 ? 10 : 0;
  }
  if (k === 0) camPath(t, [{ t: 0, p: [ax + 2.2, gy + 1.0, az + 5.2], l: [ax - 2.5, gy + .9, az + 1.5], fov: 46 }, { t: sk, p: [ax + 1.0, gy + 1.4, az + 6], l: [ax - 2.2, gy + .9, az + 1.6], fov: 44 }]);
  else if (k === 1) camPath(t, [{ t: sk, p: [ax - 1.5, gy + 1.2, az + 3.2], l: [SKP[0] - 1, gy + 1.3, SKP[1]], fov: 42 }, { t: sp, p: [ax - 2.2, gy + 1.1, az + 2.6], l: [SKP[0] - .5, gy + 1.3, SKP[1]], fov: 38 }]);
  else camPath(t, [{ t: sp, p: [CLIFF.x + .5, gy + 2.2, CLIFF.z + 6.5], l: [CLIFF.x, gy + 4, CLIFF.z], fov: 46 }, { t: D, p: [CLIFF.x + 2.6, gy + 1.6, CLIFF.z + 7.5], l: [CLIFF.x - .3, gy + 1.8, CLIFF.z], fov: 46 }]);
  shake(t, .015);
  return { focus: V(ax, gy, az) };
}
SH.mc_fight = (t, D) => {
  const s1 = cue('mc_fight', 'Slash'), bl = cue('mc_fight', 'Block'), s2 = cue('mc_fight', 'Slash', 1);
  return { scene: mc, mblur: .45, cuts: [[0, bl - .5], [bl - .5, s2 - .35], [s2 - .35, D]], cutFn: (k, tt) => fightCut(k, tt, D, s1, bl, s2), hud: { a: 1, items: ['sword', 'shield', 'log'], armor: 1, hearts: 10 - seg(t, bl - .8, bl - .6) * 1 } };
};
function swing(t, at) { const u = seg(t, at - .18, at + .12); return u <= 0 || u >= 1 ? 0 : Math.sin(u * Math.PI); }
function fightCut(k, t, D, s1, bl, s2) {
  nightBase(t);
  const ax = ARENA.x, az = ARENA.z, gy = groundY(ax, az);
  // zombie 0 is killed by slash 1; zombie 1 survives for the victory shot; spider killed by slash 2
  const z0 = ZP[0];
  if (k === 0) {
    const run = eio(seg(t, 0, s1 - .25));
    const x = lerp(ax, z0[0] + 1.3, run), z = lerp(az, z0[1] - .3, run);
    placeYou(x, z, yawTo(x, z, z0[0], z0[1])); if (run < 1) you.walk(t * 12, 1.2);
    const sw = swing(t, s1); you.armR.rotation.x = -.6 - sw * 1.6; you.armR.rotation.y = sw * .9 - .2; you.body.rotation.y = sw * .4;
    setFace('grit');
    const hit = t > s1;
    if (t < s1 + .45) {
      placeMobs(t, { z: [1, 0, 0], zwalk: 1 });
      const zz = zombies[0]; const kb = eout(seg(t, s1, s1 + .3));
      zz.root.position.x -= kb * 1.2; zz.root.position.y += Math.sin(kb * Math.PI) * .4;
      zz.root.rotation.z = kb * -.9;
      zz.root.traverse(m => { if (m.material && m.material.length) m.material.forEach(mm => { mm.emissive = new THREE.Color(hit ? 0xff0000 : 0); mm.emissiveIntensity = hit ? .9 : 0; }); });
    }
    poof(V(z0[0] - 1.2, groundY(z0[0], z0[1]) + .9, z0[1]), s1 + .4, 41);
    burst({ o: V(z0[0] + .2, groundY(z0[0], z0[1]) + 1.2, z0[1]), t0: s1, n: 16, speed: 3, size: .07, life: .4, cols: [0xffffff, 0xff4040], g: 2, seed: 42, glow: true });
    camPath(t, [{ t: 0, p: [ax + 3.2, gy + 1.4, az + 3.2], l: [ax - 1.2, gy + .9, az + .9], fov: 46 }, { t: s1, p: [z0[0] + 2.8, gy + .9, z0[1] + 2.6], l: [z0[0] + .3, gy + 1.1, z0[1]], fov: 40 }, { t: bl, p: [z0[0] + 3.3, gy + 1.2, z0[1] + 2.2], l: [z0[0] + .2, gy + 1, z0[1]], fov: 42 }]);
    shake(t, .04 * seg(t, s1, s1 + .05) * (1 - seg(t, s1 + .05, s1 + .35)));
    return { focus: V(ax, gy, az) };
  }
  // after first kill: player near z0 position
  const px = z0[0] + 1.3, pz = z0[1] - .3;
  if (k === 1) {
    placeYou(px, pz, yawTo(px, pz, SKP[0], SKP[1])); setFace('grit');
    skeleton.root.visible = true; skeleton.root.position.set(SKP[0], groundY(...SKP), SKP[1]); skeleton.root.rotation.y = yawTo(SKP[0], SKP[1], px, pz);
    skeleton.armL.rotation.x = -1.5; skeleton.armR.rotation.x = -1.4 + .25 * seg(t, bl - .7, bl - .5);
    const raise = eout(seg(t, bl - .45, bl - .25));
    you.armL.rotation.x = -raise * 1.5; you.armL.rotation.y = raise * .6; you.armR.rotation.x = -.5;
    // arrow flight
    const from = V(SKP[0], groundY(...SKP) + 1.45, SKP[1]), to = you.root.position.clone().add(V(-.35, 1.15, .15));
    const u = seg(t, bl - .5, bl);
    arrow.visible = t > bl - .5;
    const ap = u < 1 ? from.clone().lerp(to, u) : to.clone();
    if (u < 1) ap.y += Math.sin(u * Math.PI) * .25;
    arrow.position.copy(ap); arrow.lookAt(to.x + (to.x - from.x), to.y, to.z + (to.z - from.z));
    if (u >= 1) { arrow.position.add(V(Math.sin(t * 40) * .01 * (1 - seg(t, bl, bl + .4)), 0, 0)); }
    burst({ o: to.clone(), t0: bl, n: 14, speed: 2.4, size: .06, life: .35, cols: [0xffffff, 0xffe8a0], g: 0, seed: 51, glow: true });
    zombies[1].root.visible = true; placeMobs(t, { z: [0, 1, 0] });
    camPath(t, [{ t: bl - .5, p: [px + 1.2, gy + 1.3, pz + 3.2], l: [px - 2, gy + 1.2, pz], fov: 40 }, { t: bl + .4, p: [px + .9, gy + 1.2, pz + 2.6], l: [px - 1.2, gy + 1.2, pz], fov: 36 }]);
    shake(t, .05 * seg(t, bl, bl + .05) * (1 - seg(t, bl + .05, bl + .3)));
    return { focus: V(px, gy, pz) };
  }
  // k === 2: spider leaps, slash
  placeYou(px, pz, yawTo(px, pz, CLIFF.x, CLIFF.z + 2)); setFace('grit');
  const sw = swing(t, s2); you.armR.rotation.x = -.6 - sw * 1.7; you.armR.rotation.y = sw * .9 - .2; you.body.rotation.y = sw * .4;
  you.armL.rotation.x = -.4;
  const sp = spider; sp.root.visible = t < s2 + .4;
  const start = V(CLIFF.x, gy, CLIFF.z + 1.5), end = you.root.position.clone().add(V((CLIFF.x - px) * .25, 0, 1.5));
  const u = seg(t, s2 - .7, s2);
  const pos = start.clone().lerp(end, eio(u)); pos.y += Math.sin(u * Math.PI) * 1.1;
  const kb = eout(seg(t, s2, s2 + .35));
  pos.add(V(0, Math.sin(kb * Math.PI) * .5, -kb * 1.4));
  sp.root.position.copy(pos); sp.root.rotation.set(-u * .3 + kb * .6, yawTo(start.x, start.z, end.x, end.z), 0);
  sp.legs.forEach((l, i) => l.rotation.z = Math.sin(t * 18 + i) * .3 * l.userData.side);
  sp.root.traverse(m => { if (m.material && m.material.length) m.material.forEach(mm => { if (mm.emissiveMap) return; mm.emissive = new THREE.Color(t > s2 ? 0xff0000 : 0); mm.emissiveIntensity = t > s2 ? .9 : 0; }); else if (m.material && m.material.isMeshLambertMaterial) { m.material.emissive = new THREE.Color(t > s2 ? 0xff0000 : 0); } });
  poof(pos.clone().add(V(0, .4, 0)), s2 + .4, 61);
  burst({ o: end.clone().add(V(0, 1, -.5)), t0: s2, n: 16, speed: 3, size: .07, life: .4, cols: [0xffffff, 0xff4040], g: 2, seed: 62, glow: true });
  zombies[1].root.visible = true; placeMobs(t, { z: [0, 1, 0] });
  camPath(t, [{ t: s2 - .35, p: [px + 3.4, gy + 1.0, pz + 3.6], l: [px - .5, gy + 1.2, pz + 1], fov: 44 }, { t: D, p: [px + 3.8, gy + 1.6, pz + 4.3], l: [px - .2, gy + 1, pz + .6], fov: 46 }]);
  shake(t, .05 * seg(t, s2, s2 + .05) * (1 - seg(t, s2 + .05, s2 + .35)));
  return { focus: V(px, gy, pz) };
}
// cleanup emissive for reused materials
function clearEmissive() { zombies.concat([]).forEach(z => z.root.traverse(m => { if (m.material && m.material.length) m.material.forEach(mm => { mm.emissive = new THREE.Color(0); mm.emissiveIntensity = 0; }); })); spider.root.traverse(m => { if (m.material && m.material.length) m.material.forEach(mm => { if (!mm.emissiveMap) { mm.emissive = new THREE.Color(0); } }); else if (m.material && m.material.isMeshLambertMaterial) m.material.emissive = new THREE.Color(0); }); }
SH.mc_victory = (t, D) => {
  nightBase(t);
  const ax = ARENA.x, gy = groundY(ax, ARENA.z);
  const fall = cue('mc_victory', 'falls'), lower = cue('mc_victory', 'lower'), did = cue('mc_victory', 'actually') - .2;
  const z0 = ZP[0], px = z0[0] + 1.3, pz = z0[1] - .3;
  placeYou(px, pz, yawTo(px, pz, ZP[1][0], ZP[1][1]));
  const z1 = zombies[1];
  if (t < fall + .55) {
    placeMobs(t, { z: [0, 1, 0] });
    const tip = eio(seg(t, fall - .5, fall + .2));
    z1.root.rotation.x = -tip * 1.45; z1.root.rotation.order = 'YXZ';
  }
  poof(V(ZP[1][0], gy + .4, ZP[1][1]), fall + .45, 71);
  const lw = eio(seg(t, lower, lower + .8));
  you.armR.rotation.x = lerp(-.7, -.1, lw); you.armL.rotation.x = lerp(-.4, 0, lw);
  you.body.scale.y = 1 + .02 * Math.sin(t * 6) * (1 - seg(t, did, did + 1));
  setFace(t > did ? 'happy' : 'normal');
  you.neck.rotation.x = t > did ? -.15 * eio(seg(t, did, did + .5)) : 0;
  const yaw = you.root.rotation.y;
  const orbit = (a, r, h) => [px + Math.sin(yaw + a) * r, gy + h, pz + Math.cos(yaw + a) * r];
  camPath(t, [{ t: 0, p: orbit(.9, 5.2, 1.6), l: [(px + ZP[1][0]) / 2, gy + .8, (pz + ZP[1][1]) / 2], fov: 46 }, { t: lower, p: orbit(.5, 4.4, 1.0), l: [px, gy + 1.1, pz], fov: 44 }, { t: D, p: orbit(.1, 3.8, .7), l: [px, gy + 1.2, pz], fov: 44 }]);
  return { scene: mc, focus: V(px, gy, pz), hud: { a: 1, items: ['sword', 'shield', 'log'], armor: 1, hearts: 9 } };
};
SH.mc_creeper = (t, D) => {
  nightBase(t);
  const ax = ARENA.x, gy = groundY(ax, ARENA.z);
  const z0 = ZP[0], px = z0[0] + 1.3, pz = z0[1] - .3;
  const yaw = yawTo(px, pz, ZP[1][0], ZP[1][1]);
  placeYou(px, pz, yaw); setFace('happy');
  const snd = cue('mc_creeper', 'sound') + .3;
  const behind = V(px - Math.sin(yaw) * 1.6, 0, pz - Math.cos(yaw) * 1.6);
  creeper.root.visible = true;
  const appr = eio(seg(t, 0, snd));
  const cx = lerp(px - Math.sin(yaw) * 6, behind.x, appr), cz = lerp(pz - Math.cos(yaw) * 6, behind.z, appr);
  creeper.root.position.set(cx, groundY(cx, cz), cz); creeper.root.rotation.y = yawTo(cx, cz, px, pz);
  creeper.feet.forEach((f, i) => f.rotation.x = Math.sin(t * 9 + i * Math.PI) * .4 * (1 - seg(t, snd - .2, snd)));
  const fl = seg(t, snd + .4, D);
  creeper.setFlash(fl > 0 ? (Math.sin(t * lerp(10, 30, fl)) > 0 ? .55 : 0) : 0);
  creeper.root.scale.set(1 + fl * .15, 1 + fl * .1, 1 + fl * .15);
  const turn = eio(seg(t, snd + .2, snd + 1.0));
  you.neck.rotation.y = turn * 1.2; you.body.rotation.y = turn * .4;
  setFace(t > snd ? 'scared' : 'happy');
  you.armR.rotation.x = -.1;
  const front = (r, h, a = 0) => [px + Math.sin(yaw + a) * r, gy + h, pz + Math.cos(yaw + a) * r];
  camPath(t, [{ t: 0, p: front(3.8, 1.6, .5), l: [px - Math.sin(yaw) * 1.2, gy + 1.2, pz - Math.cos(yaw) * 1.2], fov: 44 }, { t: snd, p: front(3.4, 1.55, .6), l: [px - Math.sin(yaw) * 1.0, gy + 1.25, pz - Math.cos(yaw) * 1.0], fov: 42 }, { t: D, p: front(2.8, 1.5, .7), l: [(px + behind.x) / 2, gy + 1.3, (pz + behind.z) / 2], fov: 40 }]);
  return { scene: mc, focus: V(px, gy, pz), hud: { a: 1, items: ['sword', 'shield', 'log'], armor: 1, hearts: 9 }, hiss: seg(t, snd, snd + .3) };
};
SH.mc_boom = (t, D) => {
  nightBase(t);
  const ax = ARENA.x, gy = groundY(ax, ARENA.z);
  const z0 = ZP[0], px = z0[0] + 1.3, pz = z0[1] - .3; const yaw = yawTo(px, pz, ZP[1][0], ZP[1][1]);
  const bx = px - Math.sin(yaw) * 1.6, bz = pz - Math.cos(yaw) * 1.6;
  placeYou(px, pz, yaw); setFace('scared');
  const fly = eout(seg(t, .05, .9));
  you.root.position.add(V(Math.sin(yaw) * 4 * fly, Math.sin(fly * Math.PI) * 2.2, Math.cos(yaw) * 4 * fly));
  you.root.rotation.x = fly * 1.4;
  you.armL.rotation.z = you.armR.rotation.z = 0; you.armL.rotation.x = you.armR.rotation.x = -2.6 * fly;
  burst({ o: V(bx, gy + .8, bz), t0: 0, n: 160, speed: 7, size: .32, life: 1.5, cols: [0xfff2b0, 0xffb040, 0xff6a20, 0xaaaaaa, 0x888888], g: 3, drag: 2.2, seed: 81, glow: true, grow: .8 });
  burst({ o: V(bx, gy + .8, bz), t0: 0, n: 90, speed: 5, size: .2, life: .7, cols: [0xffffff, 0xfff0a0, 0xffb040], g: 0, drag: 3, seed: 82, glow: true });
  burst({ o: V(bx, gy + .3, bz), t0: .05, n: 40, speed: 6, size: .35, life: 1.6, cols: [0x86603e, 0x6aa840, 0x7a7a7a], g: 9, drag: .6, seed: 83, floor: gy });
  burst({ o: V(bx, gy + 1.2, bz), t0: .1, n: 34, speed: 2.4, size: .5, life: 2.2, cols: [0xb8b8b8, 0xd0d0d0, 0x9a9a9a], g: -.8, drag: 1.8, seed: 84, grow: 1.2 });
  torchLight.position.set(bx, gy + 2, bz); torchLight.intensity = 60 * (1 - seg(t, 0, .7)) + 6;
  const front = (r, h, a = 0) => [px + Math.sin(yaw + a) * r, gy + h, pz + Math.cos(yaw + a) * r];
  camPath(t, [{ t: 0, p: front(3.6, 1.8, .9), l: [bx, gy + 1.2, bz], fov: 46 }, { t: D, p: front(5.6, 3.2, 1.0), l: [px, gy + 1.0, pz], fov: 50 }]);
  shake(t, .25 * (1 - seg(t, 0, 1.2)));
  const dead = seg(t, .9, 1.4);
  return { scene: mc, focus: V(px, gy, pz), hud: { a: 1 - dead, items: ['sword', 'shield', 'log'], armor: 1, hearts: lerp(9, 0, seg(t, .1, .7)) }, flash: Math.max(1 - seg(t, 0, .35), seg(t, D - .5, D)), dead, deadText: true };
};
SH.bedroom_wake = (t, D) => {
  resetRoom(); boyInBed(0);
  const jolt = eout(seg(t, .15, .55));
  boyInBed(jolt);
  boy.headG.rotation.z = lerp(.08, 0, jolt);
  const breath = cue('bedroom_wake', 'Breathing'), dream = cue('bedroom_wake', 'dream') - .3, sweat = cue('bedroom_wake', 'Sweating');
  boy.body.scale.set(1 + .04 * Math.sin(t * 9) * seg(t, breath - .2, breath) * (1 - seg(t, dream, dream + .4)), 1, .82);
  const relief = eio(seg(t, dream - .1, dream + .5));
  boy.face(relief > .5 ? 'smile' : 'open', relief > .5 ? lerp(1, .15, seg(t, dream + .2, dream + .7)) : 1.25, [0, 0]);
  boy.armR.rotation.set(-relief * 2.2, 0, -.5 + relief * .2);
  boy.drops.forEach((d, i) => { const st = sweat + i * .25 - .1; d.visible = t > st; const u = (t - st) * .3; d.position.set([-.32, .34, .28][i], .5 - u * .4, .05 + i * .05); });
  camPath(t, [{ t: 0, p: [1.9, 1.5, -.9], l: [1.9, 1.25, -3.0], fov: 42 }, { t: .7, p: [1.55, 1.85, -1.1], l: [1.4, 1.65, -3.0], fov: 42 }, { t: D, p: [1.75, 2.05, -.2], l: [1.45, 1.45, -3.0], fov: 46 }]);
  if (t < .8) shake(t, .03 * (1 - seg(t, .3, .8)));
  return { scene: room, vign: .55, flash: 1 - seg(t, 0, .45) };
};
SH.bedroom_end = (t, D) => {
  const lampCut = cue('bedroom_end', 'turn') - .35;
  return { scene: room, cuts: [[0, lampCut], [lampCut, D]], cutFn: (k, tt) => endCut(k, tt, D), vign: .45, fadeOut: seg(t, D - 1.1, D) };
};
function endCut(k, t, D) {
  resetRoom();
  const off = cue('bedroom_end', 'shut') + .35, lamp = cue('bedroom_end', 'lamp') - .1, dec = cue('bedroom_end', 'decide') - .4;
  const scr = seg(t, off, off + .2);
  screenMat.color.setScalar(1 - scr); monitorLight.intensity = 6 * (1 - scr); room.userData.led.visible = t < off;
  const lmp = seg(t, lamp, lamp + .15);
  lampLight.intensity = 9 * lmp; lampShadeMat.emissive.setRGB(.95 * lmp, .7 * lmp, .35 * lmp);
  roomAmb.color.lerpColors(new THREE.Color(0x8a92d8), new THREE.Color(0xe8c8a8), lmp); roomAmb.intensity = lerp(1.5, 1.6, lmp);
  if (k === 0) {
    // standing at the desk, presses the monitor's power button
    boy.root.position.set(DESK.x + .35, 0, DESK.z + .95); boy.root.rotation.y = Math.PI + .15;
    const reach = eio(seg(t, off - .55, off - .1)) * (1 - eio(seg(t, off + .25, off + .7)));
    boy.armR.rotation.set(-reach * 1.35, 0, -.18 + reach * .05);
    boy.headG.rotation.y = -.35 * seg(t, off + .3, off + .9); // glances back toward bed
    boy.face('flat', .7);
    chair.position.set(DESK.x - .6, 0, DESK.z + 1.0);
    camPath(t, [{ t: 0, p: [-.2, 1.9, -.3], l: [DESK.x, 1.3, DESK.z], fov: 44 }, { t: D * .4, p: [-.5, 1.75, -.9], l: [DESK.x, 1.3, DESK.z - .1], fov: 42 }]);
    return {};
  }
  chair.position.set(DESK.x, 0, DESK.z + 1.05);
  boyInBed(lerp(.85, 0, eio(seg(t, dec, dec + 1.4))));
  boy.headG.rotation.z = lerp(0, .08, seg(t, dec, dec + 1.4));
  boy.face('smile', t < dec + 1 ? 1 : lerp(1, .0, seg(t, dec + 1, dec + 1.8)));
  // reaches to the lamp on the nightstand (to his right = +x side)
  const r = eio(seg(t, lamp - .55, lamp - .05)) * (1 - eio(seg(t, lamp + .35, lamp + .8)));
  boy.armL.rotation.set(0, 0, lerp(.5, 1.55, r));
  camPath(t, [
    { t: lamp - .9, p: [2.1, 1.8, -.3], l: [3.0, 1.0, -3.3], fov: 48 },
    { t: dec + .4, p: [2.2, 1.7, -.2], l: [2.2, 1.0, -3.0], fov: 44 },
    { t: D, p: [1.3, 2.4, 2.8], l: [2.3, 1.0, -2.8], fov: 48 },
  ]);
  return {};
}

// ------------------------------------------------------------------ 2D overlays
let FONT_OK = false;
const fontP = new FontFace('Inter', 'url(file:///usr/share/fonts/opentype/inter/Inter-Black.otf)', { weight: '900' }).load().then(f => { document.fonts.add(f); FONT_OK = true; });
function drawCaption(ctx, shot, t) {
  const words = shot.words; if (!words.length) return;
  // chunks of <=3 words, break after punctuation
  const chunks = []; let cur = [];
  for (const w of words) { cur.push(w); const txt = cur.map(x => x.w).join(' '); if (cur.length >= 3 || /[.,!?]$/.test(w.w) || txt.length > 15) { chunks.push(cur); cur = []; } }
  if (cur.length) chunks.push(cur);
  let ch = null; for (const c of chunks) if (t >= c[0].a - .03) ch = c;
  if (!ch || t > ch[ch.length - 1].b + .5) return;
  const pop = eout(seg(t, ch[0].a - .03, ch[0].a + .09));
  let size = 92; ctx.font = `900 ${size}px Inter`;
  const ws = ch.map(w => w.w.toUpperCase());
  let total = ws.reduce((s, w) => s + ctx.measureText(w).width, 0) + 28 * (ws.length - 1);
  if (total > W - 90) { size = Math.floor(size * (W - 90) / total); ctx.font = `900 ${size}px Inter`; total = ws.reduce((s, w) => s + ctx.measureText(w).width, 0) + 28 * (ws.length - 1); }
  ctx.save(); ctx.translate(W / 2, H * .655); const sc = .85 + .15 * pop; ctx.scale(sc, sc); ctx.globalAlpha = pop;
  let x = -total / 2;
  ctx.lineJoin = 'round'; ctx.textBaseline = 'alphabetic';
  ws.forEach((w, i) => {
    const wd = ctx.measureText(w).width; const act = (t >= ch[i].a && t < ch[i].b) || (i === ws.length - 1 && t >= ch[i].b);
    ctx.lineWidth = 16; ctx.strokeStyle = '#120c08'; ctx.strokeText(w, x, 0);
    ctx.fillStyle = act ? '#ffd83a' : '#ffffff'; ctx.fillText(w, x, 0); x += wd + 28;
  });
  ctx.restore();
}
function drawTitle(ctx, title, t) {
  if (!title || t < title.a || t > title.b) return;
  const a = seg(t, title.a, title.a + .25) * (1 - seg(t, title.b - .3, title.b));
  const s = back(seg(t, title.a, title.a + .35));
  ctx.save(); ctx.translate(W / 2, 300); ctx.scale(s, s); ctx.globalAlpha = a;
  ctx.font = '900 150px Inter'; ctx.textAlign = 'center'; ctx.lineJoin = 'round';
  ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.fillText(title.text, 8, 10);
  ctx.lineWidth = 18; ctx.strokeStyle = '#120c08'; ctx.strokeText(title.text, 0, 0);
  ctx.fillStyle = title.col || '#ffffff'; ctx.fillText(title.text, 0, 0); ctx.restore();
}
const HEART = ['.XX.XX.', 'XXXXXXX', 'XXXXXXX', '.XXXXX.', '..XXX..', '...X...'];
const ARM = ['XXX.XXX', 'XXXXXXX', 'XXXXXXX', 'XXXXXXX', '.XXXXX.', '.XXXXX.'];
function pixelIcon(ctx, rows, x, y, s, fill, half) { rows.forEach((r, j) => [...r].forEach((c, i) => { if (c !== 'X') return; ctx.fillStyle = half && i > 3 ? '#3a1414' : fill; ctx.fillRect(x + i * s, y + j * s, s, s); })); }
function itemIcon(ctx, it, x, y, s) {
  ctx.save(); ctx.translate(x, y);
  if (it === 'log') { ctx.fillStyle = '#6a5232'; ctx.fillRect(s * .18, s * .18, s * .64, s * .64); ctx.fillStyle = '#b08c58'; ctx.fillRect(s * .3, s * .3, s * .4, s * .4); ctx.fillStyle = '#8a6a3e'; ctx.fillRect(s * .4, s * .4, s * .2, s * .2); }
  if (it === 'sword') { ctx.translate(s / 2, s / 2); ctx.rotate(-Math.PI / 4); ctx.fillStyle = '#eef2f4'; ctx.fillRect(-s * .07, -s * .4, s * .14, s * .55); ctx.fillStyle = '#9aa4ac'; ctx.fillRect(-s * .02, -s * .38, s * .04, s * .5); ctx.fillStyle = '#6a4a2a'; ctx.fillRect(-s * .2, s * .15, s * .4, s * .07); ctx.fillStyle = '#5a3a1a'; ctx.fillRect(-s * .05, s * .2, s * .1, s * .2); }
  if (it === 'shield') { ctx.fillStyle = '#9a9aa4'; ctx.fillRect(s * .2, s * .12, s * .6, s * .76); ctx.fillStyle = '#b08450'; ctx.fillRect(s * .26, s * .18, s * .48, s * .64); ctx.fillStyle = '#c0c0c8'; ctx.fillRect(s * .44, s * .42, s * .12, s * .16); }
  ctx.restore();
}
function drawHUD(ctx, hud) {
  if (!hud || hud.a <= 0) return;
  ctx.save(); ctx.globalAlpha = hud.a;
  const slot = 96, n = 9, x0 = (W - slot * n) / 2, y0 = H - 250;
  ctx.fillStyle = 'rgba(20,20,20,.75)'; ctx.fillRect(x0 - 8, y0 - 8, slot * n + 16, slot + 16);
  for (let i = 0; i < n; i++) { ctx.fillStyle = 'rgba(140,140,140,.55)'; ctx.fillRect(x0 + i * slot + 4, y0 + 4, slot - 8, slot - 8); ctx.strokeStyle = 'rgba(60,60,60,.9)'; ctx.lineWidth = 4; ctx.strokeRect(x0 + i * slot + 4, y0 + 4, slot - 8, slot - 8); }
  (hud.items || []).forEach((it, i) => { const p = hud.pop && hud.popSlot === i ? 1 + .35 * Math.sin(hud.pop * Math.PI) : 1; ctx.save(); ctx.translate(x0 + i * slot + slot / 2, y0 + slot / 2); ctx.scale(p, p); itemIcon(ctx, it, -slot * .4, -slot * .4, slot * .8); ctx.restore(); });
  ctx.strokeStyle = '#fff'; ctx.lineWidth = 7; ctx.strokeRect(x0 - 2, y0 - 2, slot + 4, slot + 4);
  ctx.fillStyle = '#202020'; ctx.fillRect(x0, y0 - 30, slot * n, 14); ctx.fillStyle = '#80e040'; ctx.fillRect(x0, y0 - 30, slot * n * .35, 14);
  const hearts = hud.hearts ?? 10;
  for (let i = 0; i < 10; i++) { const v = hearts - i; const col = '#e8262e'; if (v <= 0) { pixelIcon(ctx, HEART, x0 + i * 40, y0 - 82, 5, '#3a1414'); continue; } pixelIcon(ctx, HEART, x0 + i * 40, y0 - 82, 5, col, v < 1); ctx.fillStyle = 'rgba(255,255,255,.7)'; ctx.fillRect(x0 + i * 40 + 5, y0 - 77, 5, 5); }
  const ar = hud.armor ?? 0;
  for (let i = 0; i < 10; i++) { if (ar <= i / 10) continue; pixelIcon(ctx, ARM, x0 + slot * n - 40 * (10 - i), y0 - 82, 5, '#d8d8e0'); }
  ctx.restore();
}
function vignette(ctx, a) {
  if (!a) return; const g = ctx.createRadialGradient(W / 2, H * .45, H * .22, W / 2, H * .5, H * .75);
  g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, `rgba(0,0,0,${a})`); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
}

// ------------------------------------------------------------------ frame assembly
function renderShot(idx, t, ctx) {
  const s = TL[idx]; const fn = SH[s.id];
  clearEmissive();
  const tt = clamp(t, 0, s.dur);
  let info = fn(tt, s.dur);
  if (info.cuts) {
    const XF = .32; let k = info.cuts.findIndex(([a, b]) => tt >= a && tt < b); if (k < 0) k = tt < info.cuts[0][0] ? 0 : info.cuts.length - 1;
    const draw = (kk, c) => { clearEmissive(); const r = info.cutFn(kk, tt); renderer.render(info.scene, cam); c.drawImage(renderer.domElement, 0, 0); return r; };
    const bnd = info.cuts[k][0];
    if (k > 0 && tt - bnd < XF / 2) { draw(k - 1, ctx); const tmp = small; tmp.width = W; tmp.height = H; const r = draw(k, tmp.getContext('2d')); ctx.globalAlpha = .5 + (tt - bnd) / XF; ctx.drawImage(tmp, 0, 0); ctx.globalAlpha = 1; }
    else if (k < info.cuts.length - 1 && info.cuts[k][1] - tt < XF / 2) { draw(k + 1, ctx); const tmp = small; tmp.width = W; tmp.height = H; draw(k, tmp.getContext('2d')); ctx.globalAlpha = .5 + (info.cuts[k][1] - tt) / XF; ctx.drawImage(tmp, 0, 0); ctx.globalAlpha = 1; }
    else draw(k, ctx);
  } else {
    if (info.scene === mc) { updateParticles(tt); }
    renderer.render(info.scene, cam); ctx.drawImage(renderer.domElement, 0, 0);
  }
  return info;
}
// particles must also update for cut shots: wrap cutFn
const _render = renderer.render.bind(renderer);
renderer.render = (scene, camera) => { if (scene === mc) { updateParticles(curT); placeSky(); } _render(scene, camera); };
let curT = 0;
const XFADE = { 1: { d: .6, type: 'fade' }, 2: { d: 1.1, type: 'pixel' }, 3: { d: .45, type: 'fade' }, 4: { d: .45, type: 'fade' }, 5: { d: .45, type: 'fade' }, 6: { d: .6, type: 'fade' }, 7: { d: .6, type: 'fade' }, 8: { d: .5, type: 'fade' }, 9: { d: .3, type: 'fade' }, 10: { d: .4, type: 'fade' }, 11: { d: .5, type: 'fade' }, 14: { d: .7, type: 'fade' } };
function pixelate(srcCanvas, ctx, block) {
  if (block <= 1) { ctx.drawImage(srcCanvas, 0, 0); return; }
  const sw = Math.max(1, Math.round(W / block)), sh = Math.max(1, Math.round(H / block));
  small.width = sw; small.height = sh; const sc = small.getContext('2d'); sc.imageSmoothingEnabled = true; sc.drawImage(srcCanvas, 0, 0, sw, sh);
  ctx.imageSmoothingEnabled = false; ctx.drawImage(small, 0, 0, sw, sh, 0, 0, W, H); ctx.imageSmoothingEnabled = true;
}
let lastFrame = -10;
window.renderFrame = (f) => {
  const T = f / FPS;
  let idx = TL.findIndex(s => T >= s.start && T < s.start + s.dur); if (idx < 0) idx = TL.length - 1;
  const s = TL[idx]; const t = T - s.start;
  // transition with neighbour?
  let other = null, mix = 0, type = 'fade';
  const xin = XFADE[idx], xout = XFADE[idx + 1];
  if (xin && t < xin.d / 2) { other = idx - 1; mix = .5 - t / xin.d; type = xin.type; }           // mix = weight of other
  else if (xout && s.dur - t < xout.d / 2) { other = idx + 1; mix = .5 - (s.dur - t) / xout.d; type = xout.type; }
  curT = t;
  let info;
  if (other === null) { info = renderShot(idx, t, actxA); }
  else {
    const ot = other < idx ? TL[other].dur + t : t - s.dur;
    if (type === 'pixel') {
      // first half: outgoing pixelates; second half: incoming de-pixelates, with crossfade in the middle
      curT = ot; const oinfo = renderShot(other, ot, actxB); curT = t; info = renderShot(idx, t, actxA);
      const prog = other > idx ? mix : 1 - mix;  // 0..1 across whole transition (0 = start of out-going side)
      const pa = other > idx ? layerA : layerB, pb = other > idx ? layerB : layerA;   // pa outgoing, pb incoming
      const blk = 1 + 70 * Math.sin(clamp(prog) * Math.PI);
      const tmpOut = mk(); const tctx = tmpOut.getContext('2d');
      pixelate(pa, tctx, blk); const outImg = tmpOut; const tmpIn = mk(); pixelate(pb, tmpIn.getContext('2d'), blk);
      actxA.globalAlpha = 1; actxA.drawImage(outImg, 0, 0); actxA.globalAlpha = ss(seg(prog, .38, .62)); actxA.drawImage(tmpIn, 0, 0); actxA.globalAlpha = 1;
      if (other > idx) info = info; else info = info;
    } else {
      curT = ot; renderShot(other, ot, actxB); curT = t; info = renderShot(idx, t, actxA);
      actxA.globalAlpha = mix; actxA.drawImage(layerB, 0, 0); actxA.globalAlpha = 1;
    }
  }
  // motion blur (temporal smear) for fast shots
  if (info.mblur && f === lastFrame + 1) { const pc = prev3d.getContext('2d'); pc.globalAlpha = 1 - info.mblur; pc.drawImage(layerA, 0, 0); pc.globalAlpha = 1; octx.drawImage(prev3d, 0, 0); }
  else { octx.drawImage(layerA, 0, 0); prev3d.getContext('2d').drawImage(layerA, 0, 0); }
  lastFrame = f;
  vignette(octx, info.vign ?? .38);
  if (info.flash) { octx.fillStyle = `rgba(255,255,255,${clamp(info.flash)})`; octx.fillRect(0, 0, W, H); }
  if (info.dead) {
    octx.fillStyle = `rgba(150,0,0,${.55 * info.dead})`; octx.fillRect(0, 0, W, H);
    octx.save(); octx.globalAlpha = info.dead; octx.font = '900 120px Inter'; octx.textAlign = 'center'; octx.lineJoin = 'round';
    octx.lineWidth = 16; octx.strokeStyle = '#120c08'; octx.strokeText('YOU DIED', W / 2, 520); octx.fillStyle = '#fff'; octx.fillText('YOU DIED', W / 2, 520);
    octx.font = '900 52px Inter'; octx.lineWidth = 10; octx.strokeText('blown up by a creeper', W / 2, 610); octx.fillStyle = '#ffd0d0'; octx.fillText('blown up by a creeper', W / 2, 610); octx.restore();
  }
  drawHUD(octx, info.hud);
  drawTitle(octx, info.title, t);
  if (info.hiss) { octx.save(); octx.globalAlpha = info.hiss; octx.font = '900 110px Inter'; octx.textAlign = 'center'; octx.lineJoin = 'round'; const j = Math.sin(t * 50) * 4; octx.lineWidth = 16; octx.strokeStyle = '#0c1a08'; octx.strokeText('SSSSSS...', W / 2 + j, 330); octx.fillStyle = '#7ee05a'; octx.fillText('SSSSSS...', W / 2 + j, 330); octx.restore(); }
  drawCaption(octx, s, t);
  if (info.fadeOut) { octx.fillStyle = `rgba(0,0,0,${info.fadeOut})`; octx.fillRect(0, 0, W, H); }
  // fade-in at very start
  if (T < .4) { octx.fillStyle = `rgba(0,0,0,${1 - T / .4})`; octx.fillRect(0, 0, W, H); }
  return true;
};
window.OUT = out;
window.TOTAL_FRAMES = Math.round(TOTAL * FPS);
fontP.finally(() => { window.READY = true; });

// Shared renderer, materials, characters and 2D overlay helpers.
import * as THREE from 'three';
import { RoomEnvironment } from './node_modules/three/examples/jsm/environments/RoomEnvironment.js';
export { THREE };

export const W = 1080, H = 1920, FPS = 30;
export const TL = window.TL;
export const SS = window.SUPERSAMPLE || 1.5;

// ------------------------------------------------------------------ helpers
export const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const ss = x => { x = clamp(x); return x * x * (3 - 2 * x); };
export const eio = x => { x = clamp(x); return x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; };
export const eout = x => 1 - Math.pow(1 - clamp(x), 3);
export const back = x => { x = clamp(x); const c = 2.2; return 1 + (c + 1) * Math.pow(x - 1, 3) + c * Math.pow(x - 1, 2); };
export const seg = (t, a, b) => clamp((t - a) / (b - a));
export const S = id => TL.find(s => s.id === id);
export const D = id => S(id).dur;
const nw = w => w.toLowerCase().replace(/[^a-z0-9']/g, '');
export function cue(shot, word, n = 0, fb = 0) {
  let k = 0;
  for (const w of S(shot).words) if (nw(w.w) === word) { if (k++ === n) return w.a; }
  return fb;
}
export const wordsEnd = (shot, fb = 0) => { const ws = S(shot).words; return ws.length ? ws[ws.length - 1].b : fb; };
export const wordsStart = (shot, fb = 0) => { const ws = S(shot).words; return ws.length ? ws[0].a : fb; };
// deterministic pseudo random
export const rnd = (i) => { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

// ------------------------------------------------------------------ renderer
export const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(SS); renderer.setSize(W, H, false);
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0;
export const mkc = (w = W, h = H) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
export const scene = new THREE.Scene(); scene.background = new THREE.Color(0x9fc8ff);
const pmrem = new THREE.PMREMGenerator(renderer);
export const envTex = pmrem.fromScene(new RoomEnvironment(), .04).texture;
scene.environment = envTex; scene.environmentIntensity = .55;

// ------------------------------------------------------------------ materials
export const INK = 0x15100d;
export const outlineMat = new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide });
export const std = (color, rough = .8, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: 0, ...extra });
export const metal = (color, rough = .35) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: .85 });
export const emis = (color, i = 1) => new THREE.MeshStandardMaterial({ color: 0x000000, emissive: color, emissiveIntensity: i, roughness: .5 });
export function tm(geo, mat, parent, outline = .03, shadow = true) {
  const m = new THREE.Mesh(geo, mat); m.castShadow = shadow; m.receiveShadow = true; parent.add(m);
  if (outline) { const o = new THREE.Mesh(geo, outlineMat); o.scale.setScalar(1 + outline); m.add(o); m.userData.ol = o; }
  return m;
}
export function box(w, h, d, mat, parent, ol = 0, shadow = true) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.castShadow = shadow; m.receiveShadow = true; parent.add(m);
  if (ol) { const o = new THREE.Mesh(new THREE.BoxGeometry(w + ol * 2, h + ol * 2, d + ol * 2), outlineMat); m.add(o); }
  return m;
}
// rounded box for soft "cartoon real" props
export function rbox(w, h, d, r, mat, parent, ol = 0, shadow = true) {
  const s = new THREE.Shape(); const x = -w / 2, y = -h / 2; r = Math.min(r, w / 2 - .001, h / 2 - .001);
  s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r); s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r); s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
  const bev = Math.min(r, d / 2 - .001) * .8;
  const g = new THREE.ExtrudeGeometry(s, { depth: d - bev * 2, bevelEnabled: true, bevelThickness: bev, bevelSize: bev * .6, bevelSegments: 3, curveSegments: 6 });
  g.translate(0, 0, -(d - bev * 2) / 2);
  const m = new THREE.Mesh(g, mat); m.castShadow = shadow; m.receiveShadow = true; parent.add(m);
  if (ol) { const o = new THREE.Mesh(g, outlineMat); o.scale.set(1 + ol / w * 2, 1 + ol / h * 2, 1 + ol / d * 2); m.add(o); }
  return m;
}
export function cyl(rt, rb, h, mat, parent, ol = 0, seg = 24, shadow = true) { return tm(new THREE.CylinderGeometry(rt, rb, h, seg), mat, parent, ol, shadow); }
export function sph(r, mat, parent, ol = 0, seg = 24) { return tm(new THREE.SphereGeometry(r, seg, Math.round(seg * .7)), mat, parent, ol); }
export const REDRAW = [];
export function canvasTex(w, h, draw, rep) {
  const c = mkc(w, h); draw(c.getContext('2d'), c); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.userData.canvas = c; REDRAW.push([c, draw, t]);
  if (rep) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep[0], rep[1]); }
  return t;
}
export function rrect(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
// flat textured card (signs, posters)
export function card(w, h, tex, parent, opts = {}) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), opts.basic ? new THREE.MeshBasicMaterial({ map: tex, transparent: !!opts.transparent, toneMapped: !opts.glow }) : std(0xffffff, opts.rough ?? .7, { map: tex, transparent: !!opts.transparent }));
  m.receiveShadow = !opts.basic; parent.add(m); return m;
}
export function noise(g, w, h, n, col, a, sz = 2, seed = 1) { g.fillStyle = col; for (let i = 0; i < n; i++) { g.globalAlpha = a * (.4 + rnd(i * 3 + seed) * .6); g.fillRect(rnd(i + seed * 7) * w, rnd(i * 1.7 + seed * 13) * h, sz, sz); } g.globalAlpha = 1; }

// ------------------------------------------------------------------ fonts
export let FONT_OK = false;
const fontLoads = ['ExtraBold:800', 'Black:900', 'Bold:700'].map(s => { const [n, w] = s.split(':'); return new FontFace('Poppins', `url(fonts/Poppins-${n}.ttf)`, { weight: w }).load().then(f => document.fonts.add(f)); });
export const fontP = Promise.all(fontLoads).then(() => {
  FONT_OK = true;
  for (const [c, draw, t] of REDRAW) { const g = c.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, c.width, c.height); g.globalAlpha = 1; g.filter = 'none'; draw(g, c); t.needsUpdate = true; }
});

// ------------------------------------------------------------------ faces
// face drawn at u=.25 (+z) of a 2048x1024 sphere texture; coordinates in 1024x512 space
const HEADW = '#f4f5f8';
export function drawFace(g, expr, mouth, f) {
  g.fillStyle = HEADW; g.fillRect(0, 0, 1024, 512);
  // soft cheek shading ring for depth
  const cx = 256, cy = 262;
  const ink = '#15100d'; g.strokeStyle = ink; g.fillStyle = ink; g.lineCap = 'round'; g.lineJoin = 'round';
  const L = (pts, w = 8) => { g.lineWidth = w; g.beginPath(); g.moveTo(pts[0], pts[1]); for (let i = 2; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]); g.stroke(); };
  const Q = (x0, y0, qx, qy, x1, y1, w = 8) => { g.lineWidth = w; g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo(qx, qy, x1, y1); g.stroke(); };
  const ell = (x, y, rx, ry, col = ink) => { g.fillStyle = col; g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); g.fill(); };
  const ex = 52, ey = cy - 18;
  // ---- eyes
  const dot = (dx = 0, dy = 0, rx = 13, ry = 19) => { for (const s of [-1, 1]) { ell(cx + s * ex + dx, ey + dy, rx, ry); ell(cx + s * ex + dx + 4, ey + dy - 7, 4.5, 5.5, '#ffffff'); } };
  const big = (pr = 9, dx = 0, dy = 0, r = 27) => { for (const s of [-1, 1]) { g.fillStyle = '#ffffff'; g.beginPath(); g.ellipse(cx + s * ex, ey, r, r * 1.12, 0, 0, Math.PI * 2); g.fill(); g.lineWidth = 6; g.stroke(); ell(cx + s * ex + dx, ey + dy + 2, pr, pr * 1.1); } };
  const lids = (h = .5, dx = 0) => { for (const s of [-1, 1]) { ell(cx + s * ex + dx, ey + 4, 14, 15); g.fillStyle = HEADW; g.fillRect(cx + s * ex - 24, ey - 30, 48, 30 * h + 4); L([cx + s * ex - 20, ey - 26 + 30 * h + 6, cx + s * ex + 20, ey - 26 + 30 * h + 6], 7); } };
  const happy = () => { for (const s of [-1, 1]) { g.lineWidth = 9; g.beginPath(); g.arc(cx + s * ex, ey + 10, 17, 1.12 * Math.PI, 1.88 * Math.PI); g.stroke(); } };
  const brows = (l, r, y = ey - 46, w = 9) => { // l/r = [innerDy, outerDy]
    L([cx - ex - 24, y + l[1], cx - ex + 20, y + l[0]], w); L([cx + ex + 24, y + r[1], cx + ex - 20, y + r[0]], w);
  };
  const sweat = (x = cx + 128, y = cy - 70, s = 1) => { g.fillStyle = '#8fd0ff'; g.strokeStyle = ink; g.lineWidth = 4; g.beginPath(); g.moveTo(x, y - 30 * s); g.quadraticCurveTo(x + 20 * s, y + 4 * s, x, y + 12 * s); g.quadraticCurveTo(x - 20 * s, y + 4 * s, x, y - 30 * s); g.fill(); g.stroke(); g.strokeStyle = ink; g.fillStyle = ink; };
  const blush = (a = .3) => { g.fillStyle = `rgba(255,120,120,${a})`; ell(cx - 98, cy + 22, 26, 14, `rgba(255,130,130,${a})`); ell(cx + 98, cy + 22, 26, 14, `rgba(255,130,130,${a})`); g.fillStyle = ink; };
  const star = (x, y, r) => { g.fillStyle = '#ffd23a'; g.lineWidth = 5; g.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * .45 : r; g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); } g.closePath(); g.fill(); g.stroke(); g.fillStyle = ink; };
  // ---- mouths
  const my = cy + 50;
  const openM = (w, h, y = my, smile = 0) => {
    g.fillStyle = '#3a1414'; g.lineWidth = 7; g.beginPath();
    if (smile) { g.moveTo(cx - w, y - h * .3); g.quadraticCurveTo(cx, y - h * .5, cx + w, y - h * .3); g.quadraticCurveTo(cx + w * .9, y + h * 1.2, cx, y + h * 1.1); g.quadraticCurveTo(cx - w * .9, y + h * 1.2, cx - w, y - h * .3); }
    else g.ellipse(cx, y, w, h, 0, 0, Math.PI * 2);
    g.fill(); g.stroke();
    g.save(); g.clip(); ell(cx, y + h * (smile ? 1 : .75), w * .62, h * .5, '#e86a78'); if (smile || h > 18) { g.fillStyle = '#ffffff'; g.fillRect(cx - w, y - h * (smile ? .6 : 1.1), w * 2, h * .38); } g.restore();
    g.fillStyle = ink;
  };
  const smileLine = (w = 30, d = 14, y = my) => Q(cx - w, y, cx, y + d * 2, cx + w, y, 8);
  const flatM = (w = 22, y = my + 6) => L([cx - w, y, cx + w, y], 8);
  const wobble = (w = 30, y = my + 6) => { g.lineWidth = 7; g.beginPath(); g.moveTo(cx - w, y); for (let i = 1; i <= 6; i++) g.lineTo(cx - w + i * w / 3, y + (i % 2 ? -7 : 5)); g.stroke(); };
  const smirk = (y = my) => Q(cx - 22, y + 8, cx + 10, y + 16, cx + 34, y - 6, 8);
  const talkO = mouth > 0; const mo = mouth; // 1 half open, 2 open

  // features under expression
  if (f.stubble) { g.fillStyle = 'rgba(60,60,70,.35)'; for (let i = 0; i < 260; i++) { const a = rnd(i) * Math.PI, r = 90 + rnd(i * 3) * 60; g.fillRect(cx + Math.cos(a) * r * 1.05 - 2, cy + 10 + Math.sin(a) * r * .75, 3, 3); } g.fillStyle = ink; }
  if (f.beard) { g.fillStyle = f.beard; g.beginPath(); g.moveTo(cx - 128, cy - 6); g.quadraticCurveTo(cx - 120, cy + 150, cx, cy + 165); g.quadraticCurveTo(cx + 120, cy + 150, cx + 128, cy - 6); g.quadraticCurveTo(cx + 70, cy + 40, cx, cy + 36); g.quadraticCurveTo(cx - 70, cy + 40, cx - 128, cy - 6); g.fill(); g.lineWidth = 6; g.stroke(); g.fillStyle = ink; }

  switch (expr) {
    case 'star': star(cx - ex, ey, 30); star(cx + ex, ey, 30); blush(.35); openM(42, 26, my, 1); break;
    case 'proud': happy(); brows([-6, 0], [-6, 0]); blush(.35); mo ? openM(30 + mo * 6, 10 + mo * 9, my, 1) : smileLine(36, 18); break;
    case 'happy': happy(); blush(.3); mo ? openM(28 + mo * 6, 10 + mo * 9, my, 1) : openM(36, 22, my, 1); break;
    case 'grin': lids(.45, 6); brows([4, -8], [4, -8]); blush(.25); { g.fillStyle = '#fff'; g.lineWidth = 7; g.beginPath(); g.moveTo(cx - 70, my - 12); g.quadraticCurveTo(cx, my + 70, cx + 70, my - 12); g.quadraticCurveTo(cx, my + 14, cx - 70, my - 12); g.fill(); g.stroke(); L([cx - 40, my + 8, cx - 36, my + 28], 4); L([cx, my + 14, cx, my + 38], 4); L([cx + 40, my + 8, cx + 36, my + 28], 4); g.fillStyle = ink; } break;
    case 'sly': lids(.55, 8); brows([10, -10], [-12, 6]); mo ? openM(20 + mo * 4, 7 + mo * 6) : smirk(); break;
    case 'smug': lids(.5, 0); brows([-4, -12], [-4, -12]); blush(.2); mo ? openM(22 + mo * 4, 7 + mo * 6, my, 1) : smirk(); break;
    case 'yell': big(10, 0, 0, 26); brows([-20, 0], [-20, 0]); openM(42 + mo * 4, 40 + mo * 4); break;
    case 'angry': dot(0, 4, 12, 15); brows([16, -6], [16, -6], ey - 40, 11); openM(36 + mo * 4, 18 + mo * 9 + (mo ? 0 : 6)); break;
    case 'sad': dot(0, 8, 12, 15); brows([-16, 4], [-16, 4]); mo ? openM(18 + mo * 4, 6 + mo * 6) : Q(cx - 26, my + 18, cx, my - 4, cx + 26, my + 18, 8); break;
    case 'sigh': lids(.62); brows([-12, 2], [-12, 2]); mo ? openM(18 + mo * 4, 6 + mo * 7) : wobble(24); break;
    case 'think': dot(14, -10, 12, 17); brows([0, -6], [-14, 2]); mo ? openM(16 + mo * 4, 6 + mo * 6) : L([cx - 6, my + 8, cx + 26, my + 2], 8); break;
    case 'realize': big(8, 0, 0, 30); brows([-22, -10], [-22, -10]); mo ? openM(16 + mo * 6, 8 + mo * 8) : ell(cx, my + 6, 10, 13); break;
    case 'nervous': dot(0, 0, 12, 17); brows([-14, 2], [-14, 2]); sweat(); mo ? openM(26 + mo * 5, 6 + mo * 7, my, 1) : wobble(32); break;
    case 'panic': big(6, 0, 0, 28); brows([-22, 0], [-22, 0]); sweat(); sweat(cx - 130, cy - 40, .8); mo ? openM(30 + mo * 5, 14 + mo * 9) : wobble(34); break;
    case 'confident': dot(0, 0, 12, 18); brows([-8, -14], [-8, -14]); blush(.25); mo ? openM(28 + mo * 5, 9 + mo * 8, my, 1) : smileLine(36, 16); break;
    case 'confused': dot(0, 0, 11, 16); brows([0, -2], [-26, -18]); mo ? openM(14 + mo * 4, 8 + mo * 6) : wobble(18); break;
    case 'flat': lids(.6); mo ? openM(16 + mo * 4, 5 + mo * 6) : flatM(20); break;
    case 'blank': for (const s of [-1, 1]) ell(cx + s * ex, ey, 8, 9); mo ? openM(14 + mo * 4, 5 + mo * 6) : flatM(14); break;
    case 'squint': for (const s of [-1, 1]) { L([cx + s * ex - 20, ey + 2, cx + s * ex + 20, ey + 2], 9); } brows([12, 0], [12, 0], ey - 36); mo ? openM(20 + mo * 4, 6 + mo * 7) : flatM(18); break;
    case 'shocked': big(7, 0, 0, 32); brows([-30, -20], [-30, -20]); openM(26 + mo * 4, 32 + mo * 4); break;
    case 'teary': for (const s of [-1, 1]) { ell(cx + s * ex, ey, 22, 26); ell(cx + s * ex + 6, ey - 8, 8, 9, '#fff'); ell(cx + s * ex - 7, ey + 8, 4, 4, '#fff'); g.fillStyle = 'rgba(120,190,255,.85)'; g.fillRect(cx + s * ex - 6, ey + 22, 12, 40); g.fillStyle = ink; } brows([-16, -2], [-16, -2]); blush(.35); mo ? openM(24 + mo * 5, 8 + mo * 8, my, 1) : wobble(26); break;
    case 'stern': dot(0, 4, 12, 16); brows([10, -2], [10, -2], ey - 40, 11); mo ? openM(24 + mo * 4, 7 + mo * 7) : flatM(24); break;
    case 'bored': lids(.55, 6); brows([0, 0], [0, 0], ey - 40); mo ? openM(18 + mo * 4, 6 + mo * 6) : L([cx - 18, my + 8, cx + 22, my + 4], 8); break;
    case 'friendly': happy(); brows([-6, -2], [-6, -2]); blush(.2); mo ? openM(26 + mo * 5, 9 + mo * 8, my, 1) : smileLine(30, 14); break;
    default: dot(); brows([-2, -4], [-2, -4]); mo ? openM(24 + mo * 5, 8 + mo * 8) : smileLine(22, 8);
  }
  // mustache over mouth
  if (f.mustache) {
    g.fillStyle = f.mustache; g.lineWidth = 6; g.strokeStyle = ink;
    g.beginPath(); g.moveTo(cx, my - 26); g.bezierCurveTo(cx - 30, my - 46, cx - 80, my - 34, cx - 92, my - 4); g.bezierCurveTo(cx - 70, my - 14, cx - 40, my - 6, cx, my - 12);
    g.bezierCurveTo(cx + 40, my - 6, cx + 70, my - 14, cx + 92, my - 4); g.bezierCurveTo(cx + 80, my - 34, cx + 30, my - 46, cx, my - 26); g.fill(); g.stroke(); g.fillStyle = ink;
  }
  if (f.shades) {
    g.fillStyle = '#101418'; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(cx + s * 12, ey - 28); g.lineTo(cx + s * 98, ey - 30); g.quadraticCurveTo(cx + s * 96, ey + 30, cx + s * 58, ey + 28); g.quadraticCurveTo(cx + s * 16, ey + 24, cx + s * 12, ey - 28); g.fill(); }
    L([cx - 14, ey - 24, cx + 14, ey - 24], 8); g.fillStyle = 'rgba(255,255,255,.55)'; for (const s of [-1, 1]) g.fillRect(cx + s * 60 - 20, ey - 18, 14, 8); g.fillStyle = ink;
  }
}

// ------------------------------------------------------------------ characters
const limbMat = std(0x17120f, .6);
const handMat = std(0xf4f5f8, .7);
function torsoTex(o) {
  return canvasTex(512, 512, g => {
    const c = o.top;
    if (c === 'stripes') { for (let i = 0; i < 16; i++) { g.fillStyle = i % 2 ? '#24242b' : '#f2f2ee'; g.fillRect(0, i * 32, 512, 32); } noise(g, 512, 512, 600, '#000', .06, 3); g.fillStyle = '#f7f4ea'; rrect(g, 290, 150, 70, 44, 6); g.fill(); g.fillStyle = '#c0392b'; g.font = 'bold 34px sans-serif'; g.textAlign = 'center'; g.fillText(o.num || '47', 325, 185); }
    if (c === 'tee') { g.fillStyle = o.color; g.fillRect(0, 0, 512, 512); noise(g, 512, 512, 900, '#000', .07, 3); g.fillStyle = 'rgba(255,255,255,.9)'; g.font = 'bold 70px sans-serif'; g.textAlign = 'center'; g.fillText('★', 256, 300); g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(0, 470, 512, 42); }
    if (c === 'guard' || c === 'police') {
      g.fillStyle = o.color; g.fillRect(0, 0, 512, 512); noise(g, 512, 512, 1500, '#000', .08, 3);
      g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 5; g.beginPath(); g.moveTo(256, 120); g.lineTo(256, 512); g.stroke();
      for (let i = 0; i < 4; i++) { g.fillStyle = '#e8e8ea'; g.beginPath(); g.arc(256, 190 + i * 80, 9, 0, 7); g.fill(); }
      for (const s of [-1, 1]) { g.fillStyle = 'rgba(0,0,0,.18)'; rrect(g, 256 + s * 95 - 40, 210, 80, 70, 8); g.fill(); g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 4; g.stroke(); }
      // patch on the sleeve-ish sides
      g.fillStyle = c === 'police' ? '#d7b13e' : '#e0e6ef'; g.beginPath(); g.arc(70, 230, 30, 0, 7); g.fill(); g.beginPath(); g.arc(442, 230, 30, 0, 7); g.fill();
    }
    if (c === 'jan') { g.fillStyle = '#7a8a96'; g.fillRect(0, 0, 512, 512); noise(g, 512, 512, 1200, '#000', .08, 3); }
  });
}
const eggProfile = (h, r) => [...Array(25)].map((_, i) => { const a = i / 24 * Math.PI; const y = -Math.cos(a); const rr = Math.sin(a) * (y < 0 ? 1 : .88 - .1 * y); return new THREE.Vector2(Math.max(.001, rr * r), (y + 1) * h / 2); });

export const FIGS = [];
export function figure(o) {
  const root = new THREE.Group(); scene.add(root);
  const body = new THREE.Group(); root.add(body);
  const TH = .82, TR = .31;
  const torso = tm(new THREE.LatheGeometry(eggProfile(TH, TR), 48), std(0xffffff, .85, { map: torsoTex(o) }), body, .045);
  torso.rotation.y = Math.PI;
  const extras = new THREE.Group(); body.add(extras);
  if (o.belt) { const b = tm(new THREE.TorusGeometry(TR * .97, .035, 10, 40), std(0x17171a, .5), extras, .15); b.rotation.x = Math.PI / 2; b.position.y = .2; const bk = box(.1, .07, .03, metal(0xd9b24a), extras, .01); bk.position.set(0, .2, TR * .99); if (o.keys) { const k = tm(new THREE.TorusGeometry(.05, .012, 6, 16), metal(0xc9ccd2), extras, .2); k.position.set(-.22, .14, .2); k.rotation.y = -.8; } }
  if (o.badge) { const st = new THREE.Shape(); for (let i = 0; i < 10; i++) { const a = Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? .028 : .06; i ? st.lineTo(Math.cos(a) * r, Math.sin(a) * r) : st.moveTo(Math.cos(a) * r, Math.sin(a) * r); } const b = tm(new THREE.ExtrudeGeometry(st, { depth: .015, bevelEnabled: false }), metal(0xf0c040, .3), extras, .12); b.position.set(-.13, .56, .245); b.rotation.y = -.45; }
  if (o.collar) { const c = tm(new THREE.TorusGeometry(.15, .04, 8, 24), std(o.collar, .8), extras, .12); c.rotation.x = Math.PI / 2; c.position.y = TH - .02; }
  // vest (open front), shown later
  const vest = new THREE.Group(); body.add(vest); vest.visible = false;
  {
    const vt = canvasTex(512, 256, g => { g.fillStyle = '#ffd21f'; g.fillRect(0, 0, 512, 256); noise(g, 512, 256, 900, '#8a6a00', .12, 3); for (const y of [92, 168]) { g.fillStyle = '#d9dde2'; g.fillRect(0, y, 512, 26); g.fillStyle = 'rgba(255,255,255,.6)'; g.fillRect(0, y + 4, 512, 6); } g.fillStyle = '#3a3a3a'; g.fillRect(0, 0, 512, 8); g.fillRect(0, 248, 512, 8); });
    const prof = eggProfile(TH, TR).filter(p => p.y > .14 && p.y < TH * .9).map(p => new THREE.Vector2(p.x * 1.07 + .006, p.y));
    const vg = new THREE.LatheGeometry(prof, 48, .42, Math.PI * 2 - .84);
    const vm = new THREE.Mesh(vg, std(0xffffff, .6, { map: vt, side: THREE.DoubleSide })); vm.castShadow = true; vest.add(vm);
    const vo = new THREE.Mesh(vg, outlineMat); vo.scale.set(1.05, 1.01, 1.05); vest.add(vo);
    const tag = card(.15, .075, canvasTex(256, 128, g => { g.fillStyle = '#fff'; rrect(g, 4, 4, 248, 120, 16); g.fill(); g.strokeStyle = '#c0392b'; g.lineWidth = 8; g.stroke(); g.fillStyle = '#c0392b'; g.fillRect(4, 4, 248, 34); g.fillStyle = '#fff'; g.font = 'bold 24px sans-serif'; g.textAlign = 'center'; g.fillText('HELLO MY NAME IS', 128, 30); g.fillStyle = '#15100d'; g.font = 'bold 54px Poppins, sans-serif'; g.fillText('MR. MOP', 128, 100); }), vest);
    tag.position.set(.13, .55, .29); tag.rotation.y = .42; tag.visible = false; vest.userData.tag = tag;
  }
  const headG = new THREE.Group(); body.add(headG); headG.position.y = TH + .38;
  const fc = mkc(2048, 1024); const fctx = fc.getContext('2d'); fctx.scale(2, 2);
  const ftex = new THREE.CanvasTexture(fc); ftex.colorSpace = THREE.SRGBColorSpace; ftex.anisotropy = 8;
  const head = tm(new THREE.SphereGeometry(.44, 64, 40), std(0xffffff, .75, { map: ftex }), headG, .045);
  head.rotation.y = 0;
  if (o.tuft) { const t = tm(new THREE.TorusGeometry(.09, .025, 8, 16, Math.PI * 1.3), limbMat, headG, .25); t.position.set(.02, .46, 0); t.rotation.set(0, Math.PI / 2, .4); }
  let hat = null;
  if (o.hat === 'guard' || o.hat === 'police') {
    hat = new THREE.Group(); headG.add(hat); hat.position.y = .26; hat.rotation.x = -.12;
    const col = o.hat === 'police' ? 0x1b2a4a : 0x2c4f86;
    cyl(.47, .4, .2, std(col, .6), hat, .05, 32).position.y = .14;
    cyl(.41, .41, .07, std(0x111111, .4), hat, .06, 32).position.y = .03;
    const brim = tm(new THREE.CylinderGeometry(.42, .42, .03, 32, 1, false, -Math.PI / 2, Math.PI), std(0x0d0d0d, .3), hat, .08); brim.position.set(0, -.005, .08); brim.scale.set(1, 1, .8);
    const st = new THREE.Shape(); for (let i = 0; i < 10; i++) { const a = Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? .04 : .09; i ? st.lineTo(Math.cos(a) * r, Math.sin(a) * r) : st.moveTo(Math.cos(a) * r, Math.sin(a) * r); }
    const s = tm(new THREE.ExtrudeGeometry(st, { depth: .02, bevelEnabled: false }), metal(0xf2c53d, .25), hat, .1); s.position.set(0, .14, .43); s.rotation.x = -.1;
  }
  if (o.hat === 'cap') {
    hat = new THREE.Group(); headG.add(hat); hat.position.y = .1; hat.rotation.y = Math.PI; hat.rotation.x = .1;
    tm(new THREE.SphereGeometry(.455, 40, 20, 0, Math.PI * 2, 0, 1.3), std(o.capColor || 0xd8402e, .7), hat, .04);
    const brim = tm(new THREE.CylinderGeometry(.3, .3, .03, 24, 1, false, -Math.PI / 2, Math.PI), std(o.capColor || 0xd8402e, .7), hat, .1); brim.position.set(0, .14, .38); brim.scale.set(1, 1, .9);
  }
  const limb = (len, r = .036) => { const g = new THREE.Group(); const m = tm(new THREE.CylinderGeometry(r, r, len, 10), limbMat, g, .5); m.position.y = -len / 2; const j = sph(r * 1.02, limbMat, g, 0, 10); j.position.y = -len; return g; };
  const arm = s => {
    const sh = new THREE.Group(); body.add(sh); sh.position.set(s * .27, .6, 0);
    const up = limb(.3); sh.add(up);
    const el = new THREE.Group(); up.add(el); el.position.y = -.3;
    const fo = limb(.27); el.add(fo);
    const hand = sph(.075, handMat, fo, .1, 20); hand.position.y = -.3;
    const grip = new THREE.Group(); hand.add(grip);
    return { sh, up, el, fo, hand, grip };
  };
  const armL = arm(1), armR = arm(-1);
  const footMat = o.shoes ? std(o.shoes, .5) : limbMat;
  const leg = s => {
    const hip = new THREE.Group(); root.add(hip); hip.position.set(s * .12, .58, 0);
    const up = limb(.29, .038); hip.add(up); const kn = new THREE.Group(); up.add(kn); kn.position.y = -.29; const lo = limb(.27, .038); kn.add(lo);
    const foot = tm(new THREE.SphereGeometry(.085, 20, 12), footMat, lo, .1); foot.scale.set(1, .62, 1.55); foot.position.set(0, -.28, .05);
    if (o.shoes) { const sole = tm(new THREE.SphereGeometry(.086, 20, 8, 0, Math.PI * 2, Math.PI * .55, Math.PI * .45), std(0xf2f2f2, .6), foot, 0); }
    return { hip, up, kn, lo, foot };
  };
  const legL = leg(1), legR = leg(-1);
  const F = { o, root, body, headG, head, torso, armL, armR, legL, legR, vest, hat, extras, key: '' };
  F.face = (e, m = 0) => { const k = e + m; if (k === F.key) return; F.key = k; drawFace(fctx, e, m, o); ftex.needsUpdate = true; };
  F.reset = () => {
    root.position.set(0, 0, 0); root.rotation.set(0, 0, 0); root.visible = false; root.scale.setScalar(o.scale || 1);
    body.position.set(0, .56, 0); body.rotation.set(0, 0, 0); headG.rotation.set(0, 0, 0); headG.position.y = TH + .38; body.scale.set(1, 1, 1);
    for (const [a, s] of [[armL, 1], [armR, -1]]) { a.sh.rotation.set(0, 0, s * .22); a.el.rotation.set(0, 0, 0); a.grip.clear(); }
    for (const l of [legL, legR]) { l.hip.rotation.set(0, 0, 0); l.kn.rotation.set(0, 0, 0); l.hip.visible = true; }
    vest.visible = false; vest.userData.tag.visible = false; F.expr = 'neutral'; F.mouth = 0;
  };
  F.place = (x, z, ry = 0, y = 0) => { root.visible = true; root.position.set(x, y, z); root.rotation.y = ry; return F; };
  // arm pose: shoulder pitch (forward +), roll (out +), elbow bend
  F.arm = (side, pitch, roll, elbow = 0, yaw = 0) => { const a = side === 'L' ? armL : armR, s = side === 'L' ? 1 : -1; a.sh.rotation.set(-pitch, s * yaw, s * roll); a.el.rotation.set(-elbow, 0, 0); };
  F.walk = (ph, amt = 1, armAmt = 1) => {
    const sw = Math.sin(ph) * .55 * amt;
    legL.hip.rotation.x = sw; legR.hip.rotation.x = -sw;
    legL.kn.rotation.x = Math.max(0, -Math.sin(ph + .9)) * .8 * amt; legR.kn.rotation.x = Math.max(0, Math.sin(ph + .9)) * .8 * amt;
    body.position.y = .56 + Math.abs(Math.cos(ph)) * .035 * amt; body.rotation.z = Math.sin(ph) * .04 * amt;
    if (armAmt) { F.arm('L', -sw * .8 * armAmt, .2, .25 * armAmt); F.arm('R', sw * .8 * armAmt, .2, .25 * armAmt); }
  };
  F.sit = (h = .5) => { for (const l of [legL, legR]) { l.hip.rotation.x = -1.45; l.kn.rotation.x = 1.45; } root.position.y = h - .58 + .02; };
  F.look = (yaw = 0, pitch = 0, roll = 0) => { headG.rotation.set(pitch, yaw, roll); };
  FIGS.push(F); F.reset(); F.face('neutral');
  return F;
}
export function talk(F, entry, t, expr) {
  let m = 0;
  if (entry && entry.env && entry.env.length) { const i = Math.floor(t * 30); const v = entry.env[Math.min(entry.env.length - 1, Math.max(0, i))] || 0; const v2 = entry.env[Math.min(entry.env.length - 1, i + 1)] || 0; const e = (v + v2) / 2; m = e > .55 ? 2 : e > .2 ? 1 : 0; }
  F.face(expr, m);
}

// ------------------------------------------------------------------ camera
export const cam = new THREE.PerspectiveCamera(40, W / H, .03, 400);
export function camPath(t, keys) {
  if (t <= keys[0].t) return applyCam(keys[0]);
  if (t >= keys[keys.length - 1].t) return applyCam(keys[keys.length - 1]);
  let i = 0; while (t > keys[i + 1].t) i++;
  const a = keys[i], b = keys[i + 1], u = (b.ease === 'lin' ? clamp : eio)((t - a.t) / (b.t - a.t));
  const k0 = keys[Math.max(0, i - 1)], k3 = keys[Math.min(keys.length - 1, i + 2)];
  const cr = (p0, p1, p2, p3) => p1.map((_, j) => .5 * ((2 * p1[j]) + (-p0[j] + p2[j]) * u + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * u * u + (-p0[j] + 3 * p1[j] - 3 * p2[j] + p3[j]) * u * u * u));
  const p = cr(k0.p, a.p, b.p, k3.p), l = a.l.map((v, j) => lerp(v, b.l[j], u));
  cam.position.set(...p); cam.lookAt(...l); cam.fov = lerp(a.fov ?? 40, b.fov ?? 40, u); cam.updateProjectionMatrix();
}
export function applyCam(a) { cam.position.set(...a.p); cam.lookAt(...a.l); cam.fov = a.fov ?? 40; cam.updateProjectionMatrix(); }
export function shake(t, amt) { if (!amt) return; cam.position.x += Math.sin(t * 61) * amt; cam.position.y += Math.cos(t * 53) * amt * .8; cam.rotateZ(Math.sin(t * 37) * amt * .4); }
export const handheld = (t, a = .006) => { cam.position.x += Math.sin(t * 1.3) * a; cam.position.y += Math.sin(t * 1.7 + 1) * a; cam.position.z += Math.sin(t * .9 + 2) * a * .6; };
export function toScreen(v) { const p = v.clone().project(cam); return [(p.x + 1) / 2 * W, (1 - p.y) / 2 * H, p.z]; }
export function headScreen(F, up = .62) { const v = new THREE.Vector3(0, up, 0); F.headG.updateWorldMatrix(true, false); F.headG.localToWorld(v); return toScreen(v); }

// ------------------------------------------------------------------ 2D overlays
const SPK_COL = { NARR: '#ffffff', PRIS: '#ffe14d', G1: '#9fd4ff', G2: '#b8f2a6', POL: '#a8b8ff', OP: '#ffb36b' };
export function drawCaption(ctx, shot, t, y = H * .72) {
  const words = shot.words; if (!words.length) return;
  const chunks = []; let cur = [];
  words.forEach((w, i) => { cur.push(w); const nx = words[i + 1]; if (nx && /^(Mr\.|Mop)/.test(nx.w) && /^(Mr\.)$/.test(w.w)) return; if (cur.length >= 2 || /[.,!?]$/.test(w.w) || w.w.length > 8 || (nx && nx.w.length > 8)) { chunks.push(cur); cur = []; } });
  if (cur.length) chunks.push(cur);
  let ch = null; for (const c of chunks) if (t >= c[0].a - .05) ch = c;
  if (!ch || t > ch[ch.length - 1].b + .4) return;
  const txt = ch.map(w => w.w.replace(/\.\.\.$/, '').replace(/^\.\.\./, '')).join(' ');
  const pop = eout(seg(t, ch[0].a - .05, ch[0].a + .08));
  const shout = txt === txt.toUpperCase() && /[A-Z]/.test(txt);
  ctx.save(); ctx.translate(W / 2, y); const sc = (.86 + .14 * pop) * (shout ? 1.08 : 1); ctx.scale(sc, sc); if (shout) ctx.rotate(Math.sin(t * 40) * .008);
  let size = shout ? 92 : 84; ctx.font = `800 ${size}px Poppins`; const tw = ctx.measureText(txt).width; if (tw > W - 110) { size *= (W - 110) / tw; ctx.font = `800 ${size}px Poppins`; }
  ctx.textAlign = 'center'; ctx.lineJoin = 'round'; ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = 'rgba(0,0,0,.5)'; ctx.fillText(txt, 4, 8);
  ctx.lineWidth = 14; ctx.strokeStyle = '#15100d'; ctx.strokeText(txt, 0, 0);
  ctx.fillStyle = SPK_COL[shot.spk] || '#fff'; ctx.fillText(txt, 0, 0);
  ctx.restore();
}
export function popText(ctx, txt, t, a, b, o = {}) {
  if (t < a || t > b) return;
  const s = back(seg(t, a, a + .3)) * (1 - .15 * seg(t, b - .2, b)); const al = seg(t, a, a + .06) * (1 - seg(t, b - .18, b));
  ctx.save(); ctx.translate(o.x ?? W / 2, o.y ?? 380); ctx.rotate(o.rot ?? -.05); ctx.scale(s, s); ctx.globalAlpha = al;
  if (o.burst) { ctx.fillStyle = o.burst; ctx.strokeStyle = '#15100d'; ctx.lineWidth = 10; ctx.beginPath(); const n = 14; for (let i = 0; i <= n * 2; i++) { const r = (i % 2 ? .66 : 1) * (o.bw || 330); const an = i / (n * 2) * Math.PI * 2; ctx.lineTo(Math.cos(an) * r, Math.sin(an) * r * .6); } ctx.closePath(); ctx.fill(); ctx.stroke(); }
  ctx.font = `900 ${o.size || 150}px Poppins`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
  ctx.lineWidth = o.lw || 22; ctx.strokeStyle = '#15100d'; ctx.strokeText(txt, 0, 0);
  ctx.fillStyle = o.col || '#ff5a2a'; ctx.fillText(txt, 0, 0);
  if (o.sub) { ctx.font = `800 ${o.subSize || 54}px Poppins`; ctx.lineWidth = 12; ctx.strokeText(o.sub, 0, (o.size || 150) * .66); ctx.fillStyle = '#ffffff'; ctx.fillText(o.sub, 0, (o.size || 150) * .66); }
  ctx.restore();
}
// floating symbol above a head: '!', '?', '...', bulb, sweat, notes, sparkle
export function symbol(ctx, kind, x, y, t, a, b, sc = 1) {
  if (t < a || t > b) return;
  x = clamp(x, 170 * sc, W - 170 * sc); y = clamp(y, 210 * sc, H - 200);
  const s = back(seg(t, a, a + .25)) * sc, al = 1 - seg(t, b - .15, b);
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s); ctx.globalAlpha = al; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  const out = (txt, size, col) => { ctx.font = `900 ${size}px Poppins`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineWidth = 16; ctx.strokeStyle = '#15100d'; ctx.strokeText(txt, 0, 0); ctx.fillStyle = col; ctx.fillText(txt, 0, 0); };
  if (kind === '!') { ctx.rotate(Math.sin(t * 30) * .06); out('!', 170, '#ff4b3a'); }
  if (kind === '!!') { ctx.rotate(Math.sin(t * 30) * .06); out('!!', 150, '#ff4b3a'); }
  if (kind === '?') { ctx.rotate(Math.sin(t * 6) * .1); out('?', 150, '#ffe14d'); }
  if (kind === '...') { ctx.fillStyle = '#fff'; ctx.strokeStyle = '#15100d'; ctx.lineWidth = 8; rrect(ctx, -120, -60, 240, 110, 50); ctx.fill(); ctx.stroke(); for (let i = 0; i < 3; i++) { ctx.globalAlpha = al * (((t * 3 - i * .33) % 1 + 1) % 1 < .6 ? 1 : .3); ctx.fillStyle = '#15100d'; ctx.beginPath(); ctx.arc(-55 + i * 55, -5, 15, 0, 7); ctx.fill(); } ctx.globalAlpha = al; ctx.fillStyle = '#fff'; for (const [cx, cy, r] of [[-70, 80, 20], [-100, 125, 12]]) { ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.fill(); ctx.stroke(); } }
  if (kind === 'bulb') {
    const gl = .6 + .4 * Math.sin(t * 20);
    ctx.save(); ctx.globalAlpha = al * .5 * gl; const rg = ctx.createRadialGradient(0, -20, 10, 0, -20, 190); rg.addColorStop(0, 'rgba(255,240,140,1)'); rg.addColorStop(1, 'rgba(255,240,140,0)'); ctx.fillStyle = rg; ctx.beginPath(); ctx.arc(0, -20, 190, 0, 7); ctx.fill(); ctx.restore();
    ctx.strokeStyle = '#15100d'; ctx.lineWidth = 9; for (let i = 0; i < 8; i++) { const an = -Math.PI / 2 + (i - 3.5) * .38; ctx.beginPath(); ctx.moveTo(Math.cos(an) * 105, -20 + Math.sin(an) * 105); ctx.lineTo(Math.cos(an) * 140, -20 + Math.sin(an) * 140); ctx.stroke(); }
    ctx.fillStyle = '#ffe766'; ctx.lineWidth = 9; ctx.beginPath(); ctx.arc(0, -30, 70, Math.PI * .8, Math.PI * 2.2); ctx.lineTo(28, 60); ctx.lineTo(-28, 60); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#9aa3ad'; rrect(ctx, -32, 58, 64, 44, 10); ctx.fill(); ctx.stroke(); ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(-30, 74); ctx.lineTo(30, 74); ctx.moveTo(-30, 88); ctx.lineTo(30, 88); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,.8)'; ctx.beginPath(); ctx.ellipse(-28, -50, 12, 22, -.5, 0, 7); ctx.fill();
  }
  if (kind === 'notes') { for (let i = 0; i < 3; i++) { const u = ((t * .7 + i / 3) % 1); ctx.save(); ctx.globalAlpha = al * Math.sin(u * Math.PI); ctx.translate(i * 50 - 40 + Math.sin(u * 7 + i) * 20, -u * 220); ctx.rotate(Math.sin(u * 5) * .3); out(i % 2 ? '♫' : '♪', 80, '#ffffff'); ctx.restore(); } }
  if (kind === 'sparkle') { for (let i = 0; i < 6; i++) { const an = i / 6 * Math.PI * 2 + t * .8, r = 120 + 30 * Math.sin(t * 3 + i); const tw = .5 + .5 * Math.sin(t * 9 + i * 2); ctx.save(); ctx.translate(Math.cos(an) * r, Math.sin(an) * r * .7); ctx.scale(tw, tw); ctx.fillStyle = '#fff6c0'; ctx.strokeStyle = '#15100d'; ctx.lineWidth = 5; ctx.beginPath(); for (let k = 0; k < 8; k++) { const a2 = k * Math.PI / 4, rr = k % 2 ? 10 : 38; ctx.lineTo(Math.cos(a2) * rr, Math.sin(a2) * rr); } ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore(); } }
  if (kind === 'anger') { ctx.strokeStyle = '#e8342a'; ctx.lineWidth = 14; for (let i = 0; i < 4; i++) { ctx.save(); ctx.rotate(i * Math.PI / 2); ctx.beginPath(); ctx.moveTo(14, 40); ctx.quadraticCurveTo(14, 14, 40, 14); ctx.stroke(); ctx.restore(); } }
  if (kind === 'cloud') { ctx.fillStyle = '#5b6170'; ctx.strokeStyle = '#15100d'; ctx.lineWidth = 8; ctx.beginPath(); for (const [cx, cy, r] of [[-70, 0, 55], [0, -30, 70], [70, 0, 55], [0, 20, 60]]) { ctx.moveTo(cx + r, cy); ctx.arc(cx, cy, r, 0, 7); } ctx.fill(); ctx.stroke(); ctx.strokeStyle = '#7fc0ff'; ctx.lineWidth = 7; for (let i = 0; i < 5; i++) { const yy = ((t * 2.2 + i * .37) % 1) * 140; ctx.beginPath(); ctx.moveTo(-80 + i * 40, 70 + yy); ctx.lineTo(-88 + i * 40, 96 + yy); ctx.stroke(); } }
  ctx.restore();
}

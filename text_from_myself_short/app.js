// "I Got a Text From My Own Number at 3 AM" - deterministic toon renderer.
// window.renderFrame(f) draws global frame f into window.OUT.
import * as THREE from 'three';

const W = 1080, H = 1920, FPS = 30;
const TL = window.TL;
const TOTAL = TL[TL.length - 1].start + TL[TL.length - 1].dur;
const SS = window.SUPERSAMPLE || 1.5;

// ------------------------------------------------------------------ helpers
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const lerp = (a, b, t) => a + (b - a) * t;
const ss = x => { x = clamp(x); return x * x * (3 - 2 * x); };
const eio = x => { x = clamp(x); return x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; };
const eout = x => 1 - Math.pow(1 - clamp(x), 3);
const back = x => { x = clamp(x); const c = 2.2; return 1 + (c + 1) * Math.pow(x - 1, 3) + c * Math.pow(x - 1, 2); };
const seg = (t, a, b) => clamp((t - a) / (b - a));
const S = id => TL.find(s => s.id === id);
const D = id => S(id).dur;
function cue(shot, word, n = 0, fb = 0) {
  let k = 0;
  for (const w of S(shot).words) if (w.w.toLowerCase().replace(/[^a-z0-9:']/g, '') === word) { if (k++ === n) return w.a; }
  return fb;
}
const wordsEnd = (shot, fb = 0) => { const ws = S(shot).words; return ws.length ? ws[ws.length - 1].b : fb; };

// ------------------------------------------------------------------ renderer
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(SS); renderer.setSize(W, H, false);
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.NoToneMapping;
const mkc = (w = W, h = H) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const out = mkc(); document.body.appendChild(out); const octx = out.getContext('2d');
const layerA = mkc(), layerB = mkc(), tmpC = mkc();
const scene = new THREE.Scene(); scene.background = new THREE.Color(0x0c1022);

// ------------------------------------------------------------------ toon materials
const gradMap = (() => { const d = new Uint8Array([105, 175, 255]); const t = new THREE.DataTexture(d, 3, 1, THREE.RedFormat); t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true; return t; })();
const toon = (color, extra = {}) => new THREE.MeshToonMaterial({ color, gradientMap: gradMap, ...extra });
const INK = 0x1a120e;
const outlineMat = new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide });
function tm(geo, mat, parent, outline = .03, shadow = true) {
  const m = new THREE.Mesh(geo, mat); m.castShadow = shadow; m.receiveShadow = true; parent.add(m);
  if (outline) { const o = new THREE.Mesh(geo, outlineMat); o.scale.setScalar(1 + outline); m.add(o); }
  return m;
}
// box with constant-thickness outline (scaled hull would be uneven on long boxes)
function box(w, h, d, mat, parent, ol = .018, shadow = true) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.castShadow = shadow; m.receiveShadow = true; parent.add(m);
  if (ol) { const o = new THREE.Mesh(new THREE.BoxGeometry(w + ol * 2, h + ol * 2, d + ol * 2), outlineMat); m.add(o); }
  return m;
}
function canvasTex(w, h, draw) { const c = mkc(w, h); draw(c.getContext('2d'), c); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.userData.canvas = c; return t; }
function rrect(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }

// ------------------------------------------------------------------ lights
const hemi = new THREE.HemisphereLight(0x8c9ce0, 0x2a2440, 1.8); scene.add(hemi);
const moon = new THREE.DirectionalLight(0xb8c8ff, 1.5); moon.position.set(6, 9, -10); moon.castShadow = true;
moon.shadow.mapSize.set(2048, 2048); moon.shadow.camera.left = -30; moon.shadow.camera.right = 50; moon.shadow.camera.top = 20; moon.shadow.camera.bottom = -20; moon.shadow.camera.far = 80; moon.shadow.bias = -.0006; moon.shadow.radius = 4;
scene.add(moon); scene.add(moon.target); moon.target.position.set(10, 0, 0);
const phoneLight = new THREE.PointLight(0xd8eaff, 0, 3.2, 1.6); scene.add(phoneLight);
const hallLamp = new THREE.PointLight(0xffb070, 5, 9, 1.4); hallLamp.position.set(20, 1.9, -1.5); scene.add(hallLamp);
const doorGlow = new THREE.PointLight(0xffd08a, 0, 3, 2); doorGlow.position.set(20, .15, -7.6); scene.add(doorGlow);

// ------------------------------------------------------------------ face textures
const SKIN = '#f6cfa6';
function faceTex(expr, skin = SKIN) {
  return canvasTex(1024, 512, g => {
    g.fillStyle = skin; g.fillRect(0, 0, 1024, 512);
    const cx = 256, cy = 236; g.strokeStyle = '#2a1810'; g.fillStyle = '#2a1810'; g.lineCap = 'round'; g.lineJoin = 'round';
    const eye = (x, y, r = 13) => { g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); };
    const arc = (x, y, r, a0, a1, w = 9) => { g.lineWidth = w; g.beginPath(); g.arc(x, y, r, a0, a1); g.stroke(); };
    const line = (x0, y0, x1, y1, w = 9) => { g.lineWidth = w; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); };
    const ex = 46;
    if (expr === 'sleep') { arc(cx - ex, cy - 4, 18, .15 * Math.PI, .85 * Math.PI); arc(cx + ex, cy - 4, 18, .15 * Math.PI, .85 * Math.PI); line(cx - 12, cy + 52, cx + 12, cy + 52, 8); }
    if (expr === 'groggy') { line(cx - ex - 20, cy, cx - ex + 20, cy, 10); line(cx + ex - 20, cy, cx + ex + 20, cy, 10); eye(cx - ex, cy + 6, 9); eye(cx + ex, cy + 6, 9); line(cx - 14, cy + 54, cx + 16, cy + 52, 8); }
    if (expr === 'neutral') { eye(cx - ex, cy); eye(cx + ex, cy); line(cx - 16, cy + 54, cx + 16, cy + 54, 8); }
    if (expr === 'smirk') { arc(cx - ex, cy + 8, 16, 1.15 * Math.PI, 1.85 * Math.PI); arc(cx + ex, cy + 8, 16, 1.15 * Math.PI, 1.85 * Math.PI); arc(cx + 6, cy + 30, 30, .1 * Math.PI, .75 * Math.PI, 9); }
    if (expr === 'laugh') { arc(cx - ex, cy + 8, 16, 1.15 * Math.PI, 1.85 * Math.PI); arc(cx + ex, cy + 8, 16, 1.15 * Math.PI, 1.85 * Math.PI); g.beginPath(); g.moveTo(cx - 30, cy + 40); g.quadraticCurveTo(cx, cy + 100, cx + 30, cy + 40); g.closePath(); g.fill(); g.fillStyle = '#d0505a'; g.beginPath(); g.ellipse(cx, cy + 64, 13, 8, 0, 0, Math.PI * 2); g.fill(); }
    if (expr === 'worried') { eye(cx - ex, cy + 4, 12); eye(cx + ex, cy + 4, 12); line(cx - ex - 20, cy - 34, cx - ex + 16, cy - 44, 8); line(cx + ex + 20, cy - 34, cx + ex - 16, cy - 44, 8); g.lineWidth = 8; g.beginPath(); g.moveTo(cx - 20, cy + 58); g.quadraticCurveTo(cx - 10, cy + 48, cx, cy + 56); g.quadraticCurveTo(cx + 10, cy + 64, cx + 20, cy + 54); g.stroke(); }
    if (expr === 'scared' || expr === 'realize') {
      for (const s of [-1, 1]) { g.fillStyle = '#ffffff'; g.beginPath(); g.arc(cx + s * ex, cy, 25, 0, Math.PI * 2); g.fill(); g.lineWidth = 6; g.stroke(); g.fillStyle = '#2a1810'; g.beginPath(); g.arc(cx + s * ex, cy + 2, 8, 0, Math.PI * 2); g.fill(); }
      if (expr === 'scared') { line(cx - ex - 22, cy - 40, cx - ex + 16, cy - 50, 8); line(cx + ex + 22, cy - 40, cx + ex - 16, cy - 50, 8); g.beginPath(); g.ellipse(cx, cy + 66, 14, 19, 0, 0, Math.PI * 2); g.fill(); }
      else { line(cx - ex - 18, cy - 46, cx - ex + 18, cy - 46, 8); line(cx + ex - 18, cy - 46, cx + ex + 18, cy - 46, 8); line(cx - 12, cy + 60, cx + 12, cy + 60, 8); }
    }
    if (expr === 'determined') { eye(cx - ex, cy + 4, 12); eye(cx + ex, cy + 4, 12); line(cx - ex - 20, cy - 40, cx - ex + 18, cy - 30, 8); line(cx + ex + 20, cy - 40, cx + ex - 18, cy - 30, 8); line(cx - 16, cy + 56, cx + 16, cy + 56, 8); }
    // cheeks
    if (expr !== 'scared') { g.fillStyle = 'rgba(240,120,110,.28)'; g.beginPath(); g.ellipse(cx - 84, cy + 38, 22, 13, 0, 0, Math.PI * 2); g.fill(); g.beginPath(); g.ellipse(cx + 84, cy + 38, 22, 13, 0, 0, Math.PI * 2); g.fill(); }
  });
}
const EXPR = ['sleep', 'groggy', 'neutral', 'smirk', 'laugh', 'worried', 'scared', 'realize', 'determined'];

// ------------------------------------------------------------------ stick figure
const limbMat = toon(0x3a2418);
function stickFigure(o) {
  const root = new THREE.Group(); scene.add(root);
  const body = new THREE.Group(); root.add(body); body.position.y = .62;
  const egg = new THREE.LatheGeometry([...Array(25)].map((_, i) => { const a = i / 24 * Math.PI; const y = -Math.cos(a); const r = Math.sin(a) * (y < 0 ? 1 : .86 - .1 * y); return new THREE.Vector2(r * .34, (y + 1) * .44); }), 40);
  const torso = tm(egg, toon(o.shirt), body, .035);
  if (o.buttons) for (let i = 0; i < 3; i++) { const b = new THREE.Mesh(new THREE.SphereGeometry(.028, 12, 8), new THREE.MeshBasicMaterial({ color: o.buttons })); const y = .28 + i * .17; const r = .34 * Math.sin(Math.acos(clamp(y / .44 - 1, -1, 1))) * (y > .44 ? .86 - .1 * (y / .44 - 1) : 1); b.position.set(0, y, r - .004); torso.add(b); }
  if (o.collar) { const c = tm(new THREE.TorusGeometry(.14, .035, 8, 24), toon(o.collar), torso, .1); c.rotation.x = Math.PI / 2; c.position.y = .84; }
  const headG = new THREE.Group(); body.add(headG); headG.position.y = 1.16;
  const faceMats = {}; EXPR.forEach(e => faceMats[e] = toon(0xffffff, { map: faceTex(e, o.skin || SKIN) }));
  const head = tm(new THREE.SphereGeometry(.4, 48, 28), faceMats.neutral, headG, .035);
  if (o.hair) {
    const hair = tm(new THREE.SphereGeometry(.415, 48, 20, 0, Math.PI * 2, 0, 1.25), toon(o.hair), headG, .03);
    hair.rotation.x = -.38; hair.position.y = .012;
    if (o.bun) { const b = tm(new THREE.SphereGeometry(.17, 24, 16), toon(o.hair), headG, .06); b.position.set(0, .4, -.2); }
  }
  const limb = (len, r = .034) => { const g = new THREE.Group(); const m = tm(new THREE.CylinderGeometry(r, r, len, 10), limbMat, g, .45, true); m.position.y = -len / 2; return g; };
  const arm = s => {
    const sh = new THREE.Group(); body.add(sh); sh.position.set(s * .3, .62, 0);
    const up = limb(.3); sh.add(up);
    const el = new THREE.Group(); up.add(el); el.position.y = -.3;
    const fo = limb(.28); el.add(fo);
    const hand = tm(new THREE.SphereGeometry(.06, 16, 12), toon(o.skin ? new THREE.Color(o.skin).getHex() : 0xf6cfa6), fo, .12); hand.position.y = -.3;
    return { sh, up, el, fo, hand };
  };
  const armL = arm(1), armR = arm(-1);
  const leg = s => { const g = limb(.62, .036); root.add(g); g.position.set(s * .12, .64, 0); const foot = tm(new THREE.SphereGeometry(.06, 12, 8), limbMat, g, .1); foot.scale.set(1, .6, 1.6); foot.position.set(0, -.63, .04); return g; };
  const legL = leg(1), legR = leg(-1);
  const F = { root, body, headG, head, torso, armL, armR, legL, legR, faceMats };
  F.face = e => { head.material = faceMats[e] || faceMats.neutral; };
  F.reset = () => {
    root.position.set(0, 0, 0); root.rotation.set(0, 0, 0); root.visible = true; root.scale.setScalar(o.scale || 1);
    body.position.set(0, .62, 0); body.rotation.set(0, 0, 0); headG.rotation.set(0, 0, 0); headG.position.y = 1.16;
    for (const a of [armL, armR]) { a.sh.rotation.set(0, 0, 0); a.el.rotation.set(0, 0, 0); a.sh.visible = true; } torso.scale.set(1, 1, 1);
    armL.sh.rotation.z = .2; armR.sh.rotation.z = -.2; legL.rotation.set(0, 0, 0); legR.rotation.set(0, 0, 0); legL.visible = legR.visible = true; F.face('neutral');
  };
  F.reset();
  return F;
}

// ------------------------------------------------------------------ props: phone, clock
const phoneScreenTex = canvasTex(256, 512, () => { });
function paintPhoneScreen(lit) { const c = phoneScreenTex.userData.canvas, g = c.getContext('2d'); g.fillStyle = lit ? '#eef4ff' : '#0b0d14'; g.fillRect(0, 0, 256, 512); if (lit) { g.fillStyle = '#2f7cf6'; rrect(g, 24, 150, 208, 90, 26); g.fill(); g.fillStyle = '#c8d4ea'; rrect(g, 24, 270, 160, 50, 22); g.fill(); g.fillStyle = '#1a1f2e'; g.font = 'bold 56px sans-serif'; g.textAlign = 'center'; g.fillText('3:07', 128, 100); } phoneScreenTex.needsUpdate = true; }
paintPhoneScreen(false);
const phoneScreenMat = new THREE.MeshBasicMaterial({ map: phoneScreenTex, toneMapped: false });
function makePhone(parent) {
  const g = new THREE.Group(); parent.add(g);
  box(.16, .3, .022, toon(0x22242c), g, .008);
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(.14, .27), phoneScreenMat); scr.position.z = .0115; g.add(scr);
  return g;
}
const clockTex = canvasTex(256, 128, () => { });
let clockShown = '';
function paintClock(txt, flip = 0) {
  if (clockShown === txt + flip) return; clockShown = txt + flip;
  const g = clockTex.userData.canvas.getContext('2d'); g.fillStyle = '#120808'; g.fillRect(0, 0, 256, 128);
  g.fillStyle = '#ff3b2a'; g.font = 'bold 92px "Poppins"'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.shadowColor = '#ff3b2a'; g.shadowBlur = 14; g.fillText(txt, 128, 70); clockTex.needsUpdate = true;
}
paintClock('3:07');

// ------------------------------------------------------------------ BEDROOM (origin)
const bed = new THREE.Group(); scene.add(bed);
const BED = { x: -1.55, z: -1.85 };
let windowSash, windowHand, curtainL, curtainR, curtainGeoBase, nightPhone, bedPhoneSpot = new THREE.Vector3(-.28, .74, -2.55), blanket;
{
  const wallT = canvasTex(512, 512, g => { g.fillStyle = '#6d7fc0'; g.fillRect(0, 0, 512, 512); g.fillStyle = 'rgba(255,255,255,.05)'; for (let i = 0; i < 512; i += 64) g.fillRect(i, 0, 26, 512); });
  wallT.wrapS = wallT.wrapT = THREE.RepeatWrapping; wallT.repeat.set(3, 1.5);
  const floorT = canvasTex(512, 512, g => { g.fillStyle = '#8a5e40'; g.fillRect(0, 0, 512, 512); for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? '#835a3c' : '#93664a'; g.fillRect(0, i * 64, 512, 61); g.fillStyle = '#5e3e2a'; g.fillRect(0, i * 64 + 61, 512, 3); } });
  floorT.wrapS = floorT.wrapT = THREE.RepeatWrapping; floorT.repeat.set(2, 2);
  const wm = toon(0xffffff, { map: wallT });
  box(7, .2, 7, toon(0xffffff, { map: floorT }), bed, 0).position.set(0, -.1, 0);
  // back wall with window hole (x 0.7..2.1, y 1.0..2.3)
  const WX0 = .7, WX1 = 2.1, WY0 = 1.0, WY1 = 2.3;
  box(WX0 + 3.5, 3.2, .2, wm, bed, 0).position.set((-3.5 + WX0) / 2, 1.6, -3.1);
  box(3.5 - WX1, 3.2, .2, wm, bed, 0).position.set((WX1 + 3.5) / 2, 1.6, -3.1);
  box(WX1 - WX0, WY0, .2, wm, bed, 0).position.set((WX0 + WX1) / 2, WY0 / 2, -3.1);
  box(WX1 - WX0, 3.2 - WY1, .2, wm, bed, 0).position.set((WX0 + WX1) / 2, (WY1 + 3.2) / 2, -3.1);
  box(.2, 3.2, 7, wm, bed, 0).position.set(-3.5, 1.6, .4);
  // right wall with doorway at z 0.8..1.8
  box(.2, 3.2, 3.9, wm, bed, 0).position.set(3.5, 1.6, -1.15);
  box(.2, 3.2, 1.2, wm, bed, 0).position.set(3.5, 1.6, 2.4);
  box(.2, .9, 1.0, wm, bed, 0).position.set(3.5, 2.75, 1.3);
  const trimM = toon(0xe8e2f0);
  box(7, .14, .06, trimM, bed, 0).position.set(0, .07, -2.98);
  // window frame + sash + glass + outside view
  const frameM = toon(0xf2efe8);
  [[WX0 - .05, (WY0 + WY1) / 2, .1, WY1 - WY0 + .1], [WX1 + .05, (WY0 + WY1) / 2, .1, WY1 - WY0 + .1]].forEach(([x, y, w, h]) => box(w, h, .26, frameM, bed).position.set(x, y, -3.05));
  box(WX1 - WX0 + .2, .1, .3, frameM, bed).position.set((WX0 + WX1) / 2, WY1 + .05, -3.05);
  box(WX1 - WX0 + .34, .09, .42, frameM, bed).position.set((WX0 + WX1) / 2, WY0 - .04, -2.98);
  windowSash = new THREE.Group(); bed.add(windowSash);
  box(WX1 - WX0, .07, .06, frameM, windowSash).position.set(0, -.3, 0);
  box(WX1 - WX0, .07, .06, frameM, windowSash).position.set(0, .3, 0);
  box(.06, .6, .06, frameM, windowSash).position.set(-(WX1 - WX0) / 2 + .03, 0, 0);
  box(.06, .6, .06, frameM, windowSash).position.set((WX1 - WX0) / 2 - .03, 0, 0);
  box(.04, .6, .04, frameM, windowSash, .01).position.set(0, 0, 0);
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(WX1 - WX0 - .1, .56), new THREE.MeshBasicMaterial({ color: 0x9fc0ff, transparent: true, opacity: .16 })); windowSash.add(glass);
  windowSash.userData = { x: (WX0 + WX1) / 2, closedY: WY0 + .33, openY: WY0 + .95 };
  // lower fixed pane is the sash itself when closed; upper fixed pane:
  const up = new THREE.Group(); bed.add(up); up.position.set((WX0 + WX1) / 2, WY1 - .33, -3.12);
  box(.04, .6, .04, frameM, up, .01); box(WX1 - WX0, .06, .04, frameM, up, .01).position.y = -.3;
  const g2 = new THREE.Mesh(new THREE.PlaneGeometry(WX1 - WX0 - .1, .56), new THREE.MeshBasicMaterial({ color: 0x9fc0ff, transparent: true, opacity: .16 })); up.add(g2);
  const outside = canvasTex(1024, 768, g => {
    const gr = g.createLinearGradient(0, 0, 0, 768); gr.addColorStop(0, '#0c1236'); gr.addColorStop(1, '#2c3a7a'); g.fillStyle = gr; g.fillRect(0, 0, 1024, 768);
    for (let i = 0; i < 70; i++) { g.fillStyle = `rgba(255,255,255,${.4 + (i % 5) / 8})`; g.fillRect((i * 389) % 1024, (i * 211) % 420, 3, 3); }
    g.fillStyle = '#fff6d8'; g.shadowColor = '#fff6d8'; g.shadowBlur = 40; g.beginPath(); g.arc(760, 170, 62, 0, Math.PI * 2); g.fill(); g.shadowBlur = 0;
    g.fillStyle = '#2c3a7a'; g.beginPath(); g.arc(735, 158, 56, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#0a0d1e'; let x = 0; let k = 0; while (x < 1024) { const w = 90 + (k * 53) % 90, h = 160 + (k * 97) % 220; g.fillRect(x, 768 - h, w, h); g.fillStyle = '#f5c862'; for (let wy = 768 - h + 24; wy < 740; wy += 46) for (let wx = x + 14; wx < x + w - 20; wx += 34) if (((wx * 7 + wy * 3 + k) % 11) < 2) g.fillRect(wx, wy, 14, 20); g.fillStyle = '#0a0d1e'; x += w + 6; k++; }
  });
  const view = new THREE.Mesh(new THREE.PlaneGeometry(7, 5.2), new THREE.MeshBasicMaterial({ map: outside, toneMapped: false })); view.position.set(1.4, 1.7, -5.2); bed.add(view);
  // the thing's hand (silhouette) outside the window
  const handT = canvasTex(512, 512, g => {
    g.fillStyle = '#05060c'; g.beginPath(); g.ellipse(256, 380, 80, 110, 0, 0, Math.PI * 2); g.fill();
    const fingers = [[-62, 20, 210, -.28], [-22, 0, 250, -.1], [20, 0, 250, .08], [60, 20, 215, .26]];
    g.lineCap = 'round'; g.strokeStyle = '#05060c';
    fingers.forEach(([dx, dy, len, a]) => { g.lineWidth = 30; g.beginPath(); g.moveTo(256 + dx, 330 + dy); g.lineTo(256 + dx + Math.sin(a) * len, 330 + dy - Math.cos(a) * len); g.stroke(); });
    g.lineWidth = 30; g.beginPath(); g.moveTo(170, 400); g.lineTo(90, 330); g.stroke();
    g.fillRect(200, 420, 112, 92);
  });
  windowHand = new THREE.Mesh(new THREE.PlaneGeometry(.75, .75), new THREE.MeshBasicMaterial({ map: handT, transparent: true, depthWrite: false })); windowHand.position.set(1.4, 1.2, -3.2); bed.add(windowHand);
  // curtains
  const cm = toon(0xd85a5a, { side: THREE.DoubleSide });
  curtainGeoBase = new THREE.PlaneGeometry(.55, 1.65, 8, 16);
  const mkCurt = x => { const geo = curtainGeoBase.clone(); const m = new THREE.Mesh(geo, cm); m.position.set(x, 1.62, -2.88); m.castShadow = true; bed.add(m); m.userData.base = curtainGeoBase.attributes.position.array.slice(); return m; };
  curtainL = mkCurt(WX0 - .12); curtainR = mkCurt(WX1 + .12);
  box(1.9, .05, .05, toon(0x3a2a22), bed, .01).position.set(1.4, 2.48, -2.86);
  // bed
  const wood = toon(0x9c6a42);
  box(1.4, .36, 2.5, wood, bed).position.set(BED.x, .22, BED.z + .1);
  box(1.4, 1.1, .12, wood, bed).position.set(BED.x, .55, -3.0);
  box(1.3, .2, 2.4, toon(0xf4f1ea), bed, .015).position.set(BED.x, .5, BED.z + .1);
  const pil = tm(new THREE.CapsuleGeometry(.17, .6, 6, 14), toon(0xffffff), bed, .04); pil.rotation.z = Math.PI / 2; pil.scale.set(1, 1, .55); pil.position.set(BED.x, .72, -2.65);
  blanket = box(1.36, .16, 1.7, toon(0x4f6fd0), bed, .015); blanket.position.set(BED.x, .66, BED.z + .45);
  // nightstand + phone + clock + lamp
  box(.6, .62, .5, toon(0xb07a4c), bed).position.set(-.35, .31, -2.65);
  box(.5, .06, .02, toon(0x7a5232), bed, 0).position.set(-.35, .45, -2.39);
  const clk = box(.34, .17, .12, toon(0x1c1c22), bed, .012); clk.position.set(-.44, .71, -2.75); clk.rotation.y = .25;
  const face = new THREE.Mesh(new THREE.PlaneGeometry(.3, .14), new THREE.MeshBasicMaterial({ map: clockTex, toneMapped: false })); face.position.z = .062; clk.add(face);
  nightPhone = makePhone(bed); nightPhone.rotation.x = -Math.PI / 2; nightPhone.position.copy(bedPhoneSpot);
  // desk & poster for set dressing
  box(1.2, .06, .6, toon(0xb07a4c), bed).position.set(2.6, .78, -1.0);
  [[2.1, -.8], [3.1, -.8], [2.1, -1.2], [3.1, -1.2]].forEach(([x, z]) => box(.05, .76, .05, toon(0x7a5232), bed, .01).position.set(x, .38, z));
  const poster = canvasTex(256, 340, g => { g.fillStyle = '#f2c14e'; g.fillRect(0, 0, 256, 340); g.fillStyle = '#e4572e'; g.beginPath(); g.arc(128, 150, 80, 0, Math.PI * 2); g.fill(); g.fillStyle = '#29335c'; g.fillRect(0, 260, 256, 80); });
  const p = new THREE.Mesh(new THREE.PlaneGeometry(.7, .93), toon(0xffffff, { map: poster })); p.position.set(-1.0, 2.1, -2.99); bed.add(p);
  // bedroom door (open, swung into room)
  const door = new THREE.Group(); bed.add(door); door.position.set(3.42, 0, .82); door.rotation.y = -1.3;
  box(.05, 2.25, .96, toon(0xe8dcc8), door).position.set(0, 1.12, .48);
}
const you = stickFigure({ shirt: 0x7fb2ec, buttons: 0x2d4f8a, collar: 0xffffff, hair: 0x5a3a24, scale: .85 });
const youPhone = makePhone(you.armR.fo); youPhone.position.set(0, -.36, .06); youPhone.rotation.x = .2;

// ------------------------------------------------------------------ HALLWAY (x≈20, runs toward -z)
const HX = 20;
let frontDoor, knob, deadbolt, momDoor, underLight, feetShadow;
{
  const hall = new THREE.Group(); scene.add(hall);
  const wallT = canvasTex(256, 256, g => { g.fillStyle = '#b89a7c'; g.fillRect(0, 0, 256, 256); g.fillStyle = 'rgba(0,0,0,.05)'; for (let i = 0; i < 256; i += 32) g.fillRect(i, 0, 12, 256); });
  wallT.wrapS = wallT.wrapT = THREE.RepeatWrapping; wallT.repeat.set(5, 1.4);
  const wm = toon(0xffffff, { map: wallT });
  box(2.6, .2, 11, toon(0x7a5238), hall, 0).position.set(HX, -.1, -2.5);
  box(1.1, .02, 9, toon(0x8e2f3a), hall, 0).position.set(HX, .01, -2.5);
  box(.2, 3, 11, wm, hall, 0).position.set(HX + 1.3, 1.5, -2.5);
  // left wall with mom's door hole z -3.5..-2.6
  box(.2, 3, 4.5, wm, hall, 0).position.set(HX - 1.3, 1.5, -5.75);
  box(.2, 3, 5.6, wm, hall, 0).position.set(HX - 1.3, 1.5, .2);
  box(.2, .8, .9, wm, hall, 0).position.set(HX - 1.3, 2.6, -3.05);
  // end wall around front door (door 1.0 x 2.2)
  box(.8, 3, .2, wm, hall, 0).position.set(HX - .9, 1.5, -8.0);
  box(.8, 3, .2, wm, hall, 0).position.set(HX + .9, 1.5, -8.0);
  box(1.0, .8, .2, wm, hall, 0).position.set(HX, 2.6, -8.0);
  box(2.6, .1, 11, toon(0xe8dcc8), hall, 0).position.set(HX, 3.0, -2.5);
  const fr = toon(0xf4eee2);
  box(.1, 2.25, .26, fr, hall).position.set(HX - .55, 1.12, -7.98); box(.1, 2.25, .26, fr, hall).position.set(HX + .55, 1.12, -7.98); box(1.2, .1, .26, fr, hall).position.set(HX, 2.25, -7.98);
  // front door pivots on its left hinge
  frontDoor = new THREE.Group(); hall.add(frontDoor); frontDoor.position.set(HX - .5, 0, -8.0);
  const dm = toon(0x6a3d2a);
  box(1.0, 2.2, .08, dm, frontDoor).position.set(.5, 1.1, 0);
  [[.27, 1.55], [.73, 1.55], [.27, .6], [.73, .6]].forEach(([x, y]) => box(.34, y > 1 ? .8 : .7, .02, toon(0x7c4b34), frontDoor, .01).position.set(x, y, .05));
  knob = new THREE.Group(); frontDoor.add(knob); knob.position.set(.86, 1.0, .06);
  const kb = tm(new THREE.SphereGeometry(.055, 20, 14), toon(0xe2b04a), knob, .08); kb.position.z = .06; kb.scale.set(1, 1, .8);
  const kbar = tm(new THREE.CylinderGeometry(.012, .012, .09, 8), toon(0xe2b04a), knob, .2); kbar.rotation.x = Math.PI / 2; kbar.position.set(0, -.02, .06); kbar.rotation.z = 0; knob.userData.bar = kbar;
  const plate = tm(new THREE.CylinderGeometry(.05, .05, .02, 20), toon(0xc89838), knob, .1); plate.rotation.x = Math.PI / 2;
  deadbolt = new THREE.Group(); frontDoor.add(deadbolt); deadbolt.position.set(.86, 1.3, .06);
  tm(new THREE.CylinderGeometry(.045, .045, .03, 20), toon(0xc89838), deadbolt, .1).rotation.x = Math.PI / 2;
  const turn = box(.02, .07, .03, toon(0xe2b04a), deadbolt, .006); turn.position.z = .03; deadbolt.userData.turn = turn;
  const peep = tm(new THREE.CylinderGeometry(.02, .02, .02, 12), toon(0xc89838), frontDoor, .1); peep.rotation.x = Math.PI / 2; peep.position.set(.5, 1.6, .05);
  // light from under the door + shadows of feet
  underLight = new THREE.Mesh(new THREE.PlaneGeometry(.95, .5), new THREE.MeshBasicMaterial({ map: canvasTex(256, 128, g => { const gr = g.createLinearGradient(0, 0, 0, 128); gr.addColorStop(0, 'rgba(255,214,150,.9)'); gr.addColorStop(1, 'rgba(255,214,150,0)'); g.fillStyle = gr; g.fillRect(0, 0, 256, 128); }), transparent: true, depthWrite: false, toneMapped: false }));
  underLight.rotation.x = -Math.PI / 2; underLight.position.set(HX, .025, -7.72); hall.add(underLight);
  feetShadow = new THREE.Mesh(new THREE.PlaneGeometry(.95, .5), new THREE.MeshBasicMaterial({ map: canvasTex(256, 128, g => { g.fillStyle = 'rgba(10,8,14,.92)'; g.fillRect(70, 0, 40, 70); g.fillRect(146, 0, 40, 70); }), transparent: true, depthWrite: false }));
  feetShadow.rotation.x = -Math.PI / 2; feetShadow.position.set(HX, .028, -7.72); hall.add(feetShadow);
  // mom's door (ajar), side table, frames, little lamp
  momDoor = new THREE.Group(); hall.add(momDoor); momDoor.position.set(HX - 1.22, 0, -2.6);
  box(.06, 2.2, .9, toon(0xe8dcc8), momDoor).position.set(0, 1.1, -.45);
  const mk = tm(new THREE.SphereGeometry(.045, 14, 10), toon(0xe2b04a), momDoor, .1); mk.position.set(.06, 1.0, -.8);
  box(.06, 2.3, .08, fr, hall).position.set(HX - 1.2, 1.15, -2.56); box(.06, 2.3, .08, fr, hall).position.set(HX - 1.2, 1.15, -3.54);
  box(.5, .06, .9, toon(0x9c6a42), hall).position.set(HX + 1.0, .8, -1.5);
  box(.05, .78, .05, toon(0x7a5232), hall, .01).position.set(HX + 1.0, .39, -1.1); box(.05, .78, .05, toon(0x7a5232), hall, .01).position.set(HX + 1.0, .39, -1.9);
  const lb = tm(new THREE.CylinderGeometry(.13, .2, .26, 20), toon(0xffe0a0, { emissive: 0xffb050, emissiveIntensity: .9 }), hall, .04); lb.position.set(HX + 1.0, 1.1, -1.5);
  const pic = (z, col) => { const t = canvasTex(128, 160, g => { g.fillStyle = col; g.fillRect(0, 0, 128, 160); g.fillStyle = 'rgba(255,255,255,.5)'; g.beginPath(); g.arc(64, 70, 28, 0, Math.PI * 2); g.fill(); g.fillRect(28, 104, 72, 60); }); const m = box(.04, .5, .4, toon(0x3a2a22), hall, .01); m.position.set(HX + 1.19, 1.8, z); const pl = new THREE.Mesh(new THREE.PlaneGeometry(.32, .42), toon(0xffffff, { map: t })); pl.rotation.y = -Math.PI / 2; pl.position.x = -.025; m.add(pl); };
  pic(-3.6, '#6f9fd8'); pic(-4.6, '#d88f6f'); pic(-5.6, '#7fbf7f');
}

// ------------------------------------------------------------------ MOM'S ROOM (x≈40)
const MX = 40;
const mom = stickFigure({ shirt: 0xe58aa8, buttons: 0xffffff, hair: 0x6b4630, bun: true, scale: .85, skin: '#f3c9a2' });
{
  const r = new THREE.Group(); scene.add(r);
  const wm = toon(0x7a6fb0);
  box(5, .2, 5, toon(0x7a5238), r, 0).position.set(MX, -.1, 0);
  box(5, 3, .2, wm, r, 0).position.set(MX, 1.5, -2.5); box(.2, 3, 5, wm, r, 0).position.set(MX - 2.5, 1.5, 0); box(.2, 3, 5, wm, r, 0).position.set(MX + 2.5, 1.5, 0);
  const wood = toon(0x8a5a3a);
  box(1.6, .36, 2.3, wood, r).position.set(MX, .22, -1.2); box(1.6, 1.0, .12, wood, r).position.set(MX, .55, -2.4);
  box(1.5, .2, 2.2, toon(0xf4f1ea), r, .015).position.set(MX, .5, -1.2);
  const pil = tm(new THREE.CapsuleGeometry(.17, .7, 6, 14), toon(0xffffff), r, .04); pil.rotation.z = Math.PI / 2; pil.scale.set(1, 1, .55); pil.position.set(MX, .72, -2.1);
  box(1.56, .3, 1.6, toon(0xa45d8c), r, .015).position.set(MX, .74, -.85);
  const win = canvasTex(256, 256, g => { g.fillStyle = '#1a2456'; g.fillRect(0, 0, 256, 256); g.fillStyle = '#f2efe8'; g.fillRect(0, 120, 256, 14); g.fillRect(120, 0, 14, 256); g.lineWidth = 18; g.strokeStyle = '#f2efe8'; g.strokeRect(0, 0, 256, 256); });
  const wp = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: win })); wp.position.set(MX + 1.4, 1.9, -2.39); r.add(wp);
}

// ------------------------------------------------------------------ camera
const cam = new THREE.PerspectiveCamera(40, W / H, .03, 200);
function camPath(t, keys) {
  if (t <= keys[0].t) return applyCam(keys[0]);
  if (t >= keys[keys.length - 1].t) return applyCam(keys[keys.length - 1]);
  let i = 0; while (t > keys[i + 1].t) i++;
  const a = keys[i], b = keys[i + 1], u = eio((t - a.t) / (b.t - a.t));
  const k0 = keys[Math.max(0, i - 1)], k3 = keys[Math.min(keys.length - 1, i + 2)];
  const cr = (p0, p1, p2, p3) => p1.map((_, j) => .5 * ((2 * p1[j]) + (-p0[j] + p2[j]) * u + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * u * u + (-p0[j] + 3 * p1[j] - 3 * p2[j] + p3[j]) * u * u * u));
  const p = cr(k0.p, a.p, b.p, k3.p), l = a.l.map((v, j) => lerp(v, b.l[j], u));
  cam.position.set(...p); cam.lookAt(...l); cam.fov = lerp(a.fov ?? 40, b.fov ?? 40, u); cam.updateProjectionMatrix();
}
function applyCam(a) { cam.position.set(...a.p); cam.lookAt(...a.l); cam.fov = a.fov ?? 40; cam.updateProjectionMatrix(); }
function shake(t, amt) { if (!amt) return; cam.position.x += Math.sin(t * 61) * amt; cam.position.y += Math.cos(t * 53) * amt * .8; cam.rotation.z += Math.sin(t * 37) * amt * .4; }
const handheld = (t, a = .006) => { cam.position.x += Math.sin(t * 1.3) * a; cam.position.y += Math.sin(t * 1.7 + 1) * a; };

// ------------------------------------------------------------------ world state per frame
function resetWorld(t) {
  you.reset(); mom.reset();
  phoneLight.intensity = 0; paintPhoneScreen(false); nightPhone.visible = true; youPhone.visible = false;
  nightPhone.position.copy(bedPhoneSpot); nightPhone.rotation.set(-Math.PI / 2, 0, .3);
  windowSash.position.set(windowSash.userData.x, windowSash.userData.closedY, -3.02);
  windowHand.visible = false; windowHand.position.set(1.4, 1.3, -3.25);
  frontDoor.rotation.set(0, 0, 0); frontDoor.position.set(HX - .5, 0, -8.0); knob.rotation.set(0, 0, 0); deadbolt.userData.turn.rotation.z = 0;
  underLight.visible = true; feetShadow.visible = false; doorGlow.intensity = .6; momDoor.rotation.y = -.5;
  setCurtains(t, 0);
  // mom always asleep in her bed
  mom.root.position.set(MX, .7, -.55); mom.root.rotation.x = -Math.PI / 2; mom.face('sleep'); mom.legL.visible = mom.legR.visible = false; mom.torso.scale.set(1, 1, .5); mom.armL.sh.visible = mom.armR.sh.visible = false;
  mom.armL.sh.rotation.z = .1; mom.armR.sh.rotation.z = -.1;
  paintClock(G >= S('clock').start + cue('clock', '3:08', 0, 1.2) ? '3:08' : '3:07');
}
function setCurtains(t, wind) {
  for (const [c, s] of [[curtainL, 1], [curtainR, -1]]) {
    const pos = c.geometry.attributes.position, b = c.userData.base;
    for (let i = 0; i < pos.count; i++) {
      const x = b[i * 3], y = b[i * 3 + 1]; const down = (.825 - y) / 1.65;
      const z = Math.sin(x * 14 + t * 2) * .03 + wind * down * (Math.sin(t * 5 + y * 3 + s) * .25 + .45);
      pos.setXYZ(i, x + s * wind * down * .15 * Math.sin(t * 3 + y * 2), y, z);
    }
    pos.needsUpdate = true; c.geometry.computeVertexNormals();
  }
}
function youLying() {
  you.root.position.set(BED.x, .7, -.95); you.root.rotation.x = -Math.PI / 2; you.legL.visible = you.legR.visible = false; you.face('sleep'); you.torso.scale.set(1, 1, .5); you.armL.sh.visible = you.armR.sh.visible = false;
  you.armL.sh.rotation.z = .1; you.armR.sh.rotation.z = -.1; blanket.position.set(BED.x, .74, BED.z + .45); blanket.scale.set(1, 1.6, 1);
}
function youSitting() {  // sitting up in bed, legs under blanket
  you.root.position.set(BED.x, .02, -2.42); you.legL.visible = you.legR.visible = false; you.body.position.y = .62; you.root.rotation.y = .25;
  blanket.position.set(BED.x, .7, BED.z + .55); blanket.scale.set(1, 1.3, .9);
}
function holdPhone(raise = 1, lit = true) {
  you.armR.sh.rotation.set(-1.0 * raise, 0, -.25 * raise - .2 * (1 - raise)); you.armR.el.rotation.set(-1.4 * raise, 0, .4 * raise);
  you.armL.sh.rotation.set(-.9 * raise, 0, .25 * raise + .2 * (1 - raise)); you.armL.el.rotation.set(-1.3 * raise, 0, -.5 * raise);
  youPhone.visible = true; nightPhone.visible = false;
  if (lit) { paintPhoneScreen(true); const p = new THREE.Vector3(); youPhone.getWorldPosition(p); phoneLight.position.copy(p).add(new THREE.Vector3(0, .15, .25)); phoneLight.intensity = 1.6; }
}

// ------------------------------------------------------------------ 2D overlays
let FONT_OK = false;
const fontLoads = ['ExtraBold:800', 'Black:900', 'Bold:700'].map(s => { const [n, w] = s.split(':'); return new FontFace('Poppins', `url(fonts/Poppins-${n}.ttf)`, { weight: w }).load().then(f => document.fonts.add(f)); });
const fontP = Promise.all(fontLoads).then(() => { FONT_OK = true; clockShown = ''; paintClock('3:07'); });

// one or two words at a time, like the reference
function drawCaption(ctx, shot, t, y = H * .7, backing = false) {
  const words = shot.words; if (!words.length) return;
  const chunks = []; let cur = [];
  words.forEach((w, i) => { cur.push(w); const nxt = words[i + 1]; if (nxt && /^(AM|PM)/.test(nxt.w)) return; if (cur.length >= 2 || /[.,!?:]$/.test(w.w) || w.w.length > 7) { chunks.push(cur); cur = []; } });
  if (cur.length) chunks.push(cur);
  let ch = null; for (const c of chunks) if (t >= c[0].a - .04) ch = c;
  if (!ch || t > ch[ch.length - 1].b + .35) return;
  const txt = ch.map(w => w.w.replace(/[.,!?:]+$/, '').replace(/\.\.\.$/, '')).join(' ').toLowerCase();
  const pop = eout(seg(t, ch[0].a - .04, ch[0].a + .07));
  const mom = ch[0].mom;
  ctx.save(); ctx.translate(W / 2, y); const sc = .88 + .12 * pop; ctx.scale(sc, sc);
  let size = 82; ctx.font = `800 ${size}px Poppins`; const tw = ctx.measureText(txt).width; if (tw > W - 120) { size *= (W - 120) / tw; ctx.font = `800 ${size}px Poppins`; }
  ctx.textAlign = 'center'; ctx.lineJoin = 'round';
  if (backing) { const bw = ctx.measureText(txt).width + 70; ctx.fillStyle = 'rgba(10,10,16,.6)'; rrect(ctx, -bw / 2, -size * .95, bw, size * 1.3, size * .45); ctx.fill(); }
  ctx.fillStyle = 'rgba(0,0,0,.45)'; ctx.fillText(txt, 4, 7);
  ctx.lineWidth = 12; ctx.strokeStyle = '#17110d'; ctx.strokeText(txt, 0, 0);
  ctx.fillStyle = mom ? '#ffc4d8' : (ch[0].q ? '#bfe0ff' : '#ffffff'); ctx.fillText(txt, 0, 0);
  ctx.restore();
}
// big pop text (like "114°")
function popText(ctx, txt, t, a, b, o = {}) {
  if (t < a || t > b) return;
  const s = back(seg(t, a, a + .3)) * (1 - .15 * seg(t, b - .2, b)); const al = seg(t, a, a + .08) * (1 - seg(t, b - .18, b));
  ctx.save(); ctx.translate(o.x ?? W / 2, o.y ?? 360); ctx.rotate(o.rot ?? -.04); ctx.scale(s, s); ctx.globalAlpha = al;
  if (o.burst) { ctx.fillStyle = o.burst; ctx.strokeStyle = '#17110d'; ctx.lineWidth = 10; ctx.beginPath(); const n = 14; for (let i = 0; i <= n * 2; i++) { const r = (i % 2 ? .62 : 1) * (o.bw || 330); const an = i / (n * 2) * Math.PI * 2; ctx.lineTo(Math.cos(an) * r, Math.sin(an) * r * .55); } ctx.closePath(); ctx.fill(); ctx.stroke(); }
  ctx.font = `900 ${o.size || 150}px Poppins`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
  ctx.lineWidth = o.lw || 22; ctx.strokeStyle = '#17110d'; ctx.strokeText(txt, 0, 0);
  ctx.fillStyle = o.col || '#ff5a2a'; ctx.fillText(txt, 0, 0);
  if (o.sub) { ctx.font = `800 ${o.subSize || 54}px Poppins`; ctx.lineWidth = 12; ctx.strokeText(o.sub, 0, (o.size || 150) * .62); ctx.fillStyle = '#ffffff'; ctx.fillText(o.sub, 0, (o.size || 150) * .62); }
  ctx.restore();
}
// speech bubble (white, rounded, tail)
function speech(ctx, lines, t, a, b, x, y, tail = [0, 1]) {
  if (t < a || t > b) return;
  const s = back(seg(t, a, a + .3)), al = 1 - seg(t, b - .2, b);
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s); ctx.globalAlpha = al;
  ctx.font = '700 54px Poppins'; const w = Math.max(...lines.map(l => ctx.measureText(l).width)) + 80, h = lines.length * 66 + 50;
  ctx.fillStyle = '#ffffff'; ctx.strokeStyle = '#17110d'; ctx.lineWidth = 7;
  rrect(ctx, -w / 2, -h / 2, w, h, 40); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(tail[0] * 40 - 22, h / 2 - 4); ctx.lineTo(tail[0] * 80 + tail[1] * 0, h / 2 + 60); ctx.lineTo(tail[0] * 40 + 22, h / 2 - 4); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillRect(tail[0] * 40 - 18, h / 2 - 12, 36, 12);
  ctx.fillStyle = '#17110d'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  lines.forEach((l, i) => ctx.fillText(l, 0, -h / 2 + 25 + 33 + i * 66 - 4));
  ctx.restore();
}
function zzz(ctx, t, x, y) {
  ctx.save(); ctx.font = '900 70px Poppins'; ctx.textAlign = 'center'; ctx.lineJoin = 'round';
  for (let i = 0; i < 3; i++) { const u = ((t * .5 + i / 3) % 1); ctx.globalAlpha = Math.sin(u * Math.PI); const s = .6 + u * .6; ctx.save(); ctx.translate(x + u * 120 + Math.sin(u * 6) * 14, y - u * 220); ctx.scale(s, s); ctx.lineWidth = 12; ctx.strokeStyle = '#17110d'; ctx.strokeText('z', 0, 0); ctx.fillStyle = '#ffffff'; ctx.fillText('z', 0, 0); ctx.restore(); }
  ctx.restore();
}

// ---------- the phone UI (dark mode chat with "Me")
function drawPhone(ctx, st, t) {
  const slide = st.slide ?? 1; if (slide <= 0) return;
  const pw = 820, ph = 1500, px = (W - pw) / 2, py = 190 + (1 - eout(slide)) * 1500;
  ctx.save();
  if (st.zoom) { ctx.translate(W / 2, st.zoomY || 700); ctx.scale(st.zoom, st.zoom); ctx.translate(-W / 2, -(st.zoomY || 700)); }
  // body
  ctx.fillStyle = 'rgba(0,0,0,.35)'; rrect(ctx, px + 14, py + 22, pw, ph, 96); ctx.fill();
  ctx.fillStyle = '#17181d'; rrect(ctx, px, py, pw, ph, 96); ctx.fill(); ctx.lineWidth = 8; ctx.strokeStyle = '#08080a'; ctx.stroke();
  const sx = px + 26, sy = py + 26, sw = pw - 52, sh = ph - 52;
  ctx.save(); rrect(ctx, sx, sy, sw, sh, 74); ctx.clip();
  ctx.fillStyle = '#0d0e12'; ctx.fillRect(sx, sy, sw, sh);
  // status bar
  ctx.fillStyle = '#ffffff'; ctx.font = '700 34px Poppins'; ctx.textAlign = 'left'; ctx.fillText(st.clock || '3:07', sx + 64, sy + 62);
  ctx.fillStyle = '#000'; rrect(ctx, sx + sw / 2 - 90, sy + 18, 180, 52, 26); ctx.fill();
  ctx.fillStyle = '#fff'; for (let i = 0; i < 4; i++) ctx.fillRect(sx + sw - 170 + i * 14, sy + 56 - i * 7, 9, 10 + i * 7);
  rrect(ctx, sx + sw - 100, sy + 34, 52, 26, 7); ctx.lineWidth = 3; ctx.strokeStyle = '#fff'; ctx.stroke(); ctx.fillRect(sx + sw - 96, sy + 38, 28, 18);
  // header
  ctx.fillStyle = '#1b1c22'; ctx.fillRect(sx, sy + 86, sw, 190);
  ctx.strokeStyle = '#4b8df8'; ctx.lineWidth = 7; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(sx + 66, sy + 150); ctx.lineTo(sx + 46, sy + 172); ctx.lineTo(sx + 66, sy + 194); ctx.stroke();
  const ax = sx + sw / 2, ay = sy + 160; const ag = ctx.createLinearGradient(0, ay - 50, 0, ay + 50); ag.addColorStop(0, '#a3a8b8'); ag.addColorStop(1, '#6f7484'); ctx.fillStyle = ag; ctx.beginPath(); ctx.arc(ax, ay, 50, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.font = '700 40px Poppins'; ctx.textAlign = 'center'; ctx.fillText('ME', ax, ay + 14);
  ctx.font = '600 34px Poppins'; ctx.fillStyle = '#ffffff'; ctx.fillText(st.title || 'Me (My Number)', ax, sy + 252);
  if (st.highlight) { const k = st.highlight; ctx.save(); ctx.globalAlpha = k; ctx.strokeStyle = '#ff5a2a'; ctx.lineWidth = 8; rrect(ctx, ax - 220, sy + 212, 440, 56, 28); ctx.stroke(); ctx.restore(); }
  // messages
  let y = sy + 330;
  ctx.textAlign = 'left';
  for (const m of st.msgs) {
    if (t < m.t) continue;
    const k = back(seg(t, m.t, m.t + .28));
    ctx.font = '600 46px Poppins'; const lines = m.text.split('\n'); const tw = Math.max(...lines.map(l => ctx.measureText(l).width));
    const bw = tw + 64, bh = lines.length * 58 + 40, bx = m.side === 'out' ? sx + sw - 40 - bw : sx + 40;
    ctx.save(); ctx.translate(m.side === 'out' ? bx + bw : bx, y + bh); ctx.scale(k, k); ctx.translate(-(m.side === 'out' ? bx + bw : bx), -(y + bh));
    if (m.glow) { ctx.shadowColor = '#ff5a2a'; ctx.shadowBlur = 40 * m.glow; }
    ctx.fillStyle = m.side === 'out' ? '#2f7cf6' : '#2c2d35'; rrect(ctx, bx, y, bw, bh, 40); ctx.fill(); ctx.shadowBlur = 0;
    ctx.fillStyle = '#ffffff'; lines.forEach((l, i) => ctx.fillText(l, bx + 32, y + 64 + i * 58));
    ctx.restore();
    y += bh + 26;
    if (m.note && t > m.t + .3) { ctx.font = '600 28px Poppins'; ctx.fillStyle = '#8b8e99'; ctx.textAlign = m.side === 'out' ? 'right' : 'left'; ctx.fillText(m.note, m.side === 'out' ? sx + sw - 50 : sx + 50, y + 4); ctx.textAlign = 'left'; y += 44; }
  }
  if (st.typingDots && t > st.typingDots[0] && t < st.typingDots[1]) {
    ctx.fillStyle = '#2c2d35'; rrect(ctx, sx + 40, y, 150, 90, 40); ctx.fill();
    for (let i = 0; i < 3; i++) { ctx.fillStyle = `rgba(255,255,255,${.4 + .6 * Math.max(0, Math.sin(t * 8 - i * .8))})`; ctx.beginPath(); ctx.arc(sx + 80 + i * 35, y + 45, 11, 0, Math.PI * 2); ctx.fill(); }
  }
  // compose bar + keyboard
  const kb = st.kbd ?? 0;
  const cy = sy + sh - 150 - kb * 520;
  ctx.fillStyle = '#16171c'; ctx.fillRect(sx, cy - 20, sw, 170 + kb * 520);
  ctx.strokeStyle = '#3a3c46'; ctx.lineWidth = 4; rrect(ctx, sx + 40, cy + 4, sw - 80, 90, 45); ctx.stroke();
  ctx.font = '500 40px Poppins'; ctx.textAlign = 'left';
  if (st.compose) { ctx.fillStyle = '#ffffff'; ctx.fillText(st.compose, sx + 80, cy + 64); const cw = ctx.measureText(st.compose).width; if (Math.floor(t * 2.5) % 2 === 0) ctx.fillRect(sx + 84 + cw, cy + 26, 4, 50); }
  else { ctx.fillStyle = '#6b6e7a'; ctx.fillText('Text Message', sx + 80, cy + 64); }
  if (st.compose) { const bp = st.sendPress ? 1 - .2 * Math.sin(clamp(st.sendPress) * Math.PI) : 1; ctx.save(); ctx.translate(sx + sw - 92, cy + 49); ctx.scale(bp, bp); ctx.fillStyle = '#2f7cf6'; ctx.beginPath(); ctx.arc(0, 0, 34, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 7; ctx.beginPath(); ctx.moveTo(0, 16); ctx.lineTo(0, -16); ctx.moveTo(-13, -3); ctx.lineTo(0, -16); ctx.lineTo(13, -3); ctx.stroke(); ctx.restore(); }
  if (kb > 0) {
    const ky = cy + 130; const rows = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm']; ctx.font = '500 40px Poppins'; ctx.textAlign = 'center';
    rows.forEach((r, ri) => { const kw = 68, gap = 7, rw = r.length * (kw + gap); const x0 = sx + (sw - rw) / 2; [...r].forEach((ch, i) => { const pressed = st.key === ch; ctx.fillStyle = pressed ? '#8a8d98' : '#4a4c56'; rrect(ctx, x0 + i * (kw + gap), ky + ri * 104, kw, 90, 12); ctx.fill(); ctx.fillStyle = '#fff'; ctx.fillText(ch, x0 + i * (kw + gap) + kw / 2, ky + ri * 104 + 60); }); });
    ctx.fillStyle = st.key === ' ' ? '#8a8d98' : '#4a4c56'; rrect(ctx, sx + 200, ky + 312, sw - 400, 90, 12); ctx.fill();
  }
  ctx.restore();
  // thumbs holding the phone
  const thumb = (x, y, r) => { ctx.save(); ctx.translate(x, y); ctx.rotate(r); ctx.fillStyle = SKIN; ctx.strokeStyle = '#17110d'; ctx.lineWidth = 8; rrect(ctx, -60, -150, 120, 300, 60); ctx.fill(); ctx.stroke(); ctx.restore(); };
  thumb(px - 10, py + ph - 260, .25); thumb(px + pw + 10, py + ph - 260, -.25);
  ctx.restore();
}

const PHONECAM = d => [{ t: 0, p: [-.35, 1.75, -.2], l: [-1.5, 1.35, -2.4], fov: 38 }, { t: d, p: [-.45, 1.72, -.45], l: [-1.5, 1.35, -2.4], fov: 37 }];
// ------------------------------------------------------------------ SHOTS
// Each returns {cuts?:[[a,b],...], cut(k,t)} or does its setup and returns {} ; overlay(ctx,t) draws 2D; blur for background.
const MSG = { door: "don't open the door", ans: "whatever it says,\ndon't answer", win: 'lock your window', who: 'who is this??', you: 'you.\n60 seconds from now.', turn: "now it's your turn" };
const T = {}; // absolute message times (global seconds) for the running chat
const gs = (id, local) => S(id).start + local;
T.door = gs('says', cue('says', "don't", 0, .5) - .05);
T.ans = gs('text2', cue('text2', 'whatever', 0, .8) - .05);
T.win = gs('window', cue('window', 'lock', 0, .8) - .05);
T.who = gs('reply', cue('reply', 'who', 0, 1.5) - .05);
T.you = gs('answer', cue('answer', 'you', 0, 1.2) - .05);
T.turn = gs('last', cue('last', 'now', 0, 1) - .05);
function chatState(G, extra = {}) {
  const msgs = [{ side: 'in', text: MSG.door, t: T.door }, { side: 'in', text: MSG.ans, t: T.ans }, { side: 'in', text: MSG.win, t: T.win }, { side: 'out', text: MSG.who, t: T.who }, { side: 'in', text: MSG.you, t: T.you }, { side: 'in', text: MSG.turn, t: T.turn }];
  // keep the newest 4 visible so they fit
  const shown = msgs.filter(m => G >= m.t); const vis = shown.slice(-4);
  return { msgs: vis, ...extra };
}

const SH = {};
let G = 0; // global time of current render

SH.hook = (t, d) => {
  youLying();
  const buzz = t > .45; nightPhone.position.x = bedPhoneSpot.x + (buzz ? Math.sin(t * 90) * .006 * (Math.sin(t * 9) > 0 ? 1 : 0) : 0);
  if (buzz) { paintPhoneScreen(true); phoneLight.position.set(bedPhoneSpot.x, 1.0, bedPhoneSpot.z + .1); phoneLight.intensity = 3.5 + Math.sin(t * 9) * .8; }
  camPath(t, [{ t: 0, p: [1.4, 2.5, 2.4], l: [-1.1, .7, -2.0], fov: 44 }, { t: d, p: [.7, 1.8, .5], l: [-.8, .75, -2.3], fov: 40 }]);
  return { overlay: (c, t) => popText(c, '3:07 AM', t, .5, d + .5, { y: 330, size: 160, col: '#ff5a2a' }) };
};
SH.own = (t, d) => {
  const sw = cue('own', 'from', 0, .9);
  youSitting(); you.face(t < .35 ? 'sleep' : 'groggy'); holdPhone(eout(seg(t, 0, .5)));
  you.headG.rotation.x = .25;
  camPath(t, [{ t: 0, p: [-.85, 1.72, -.15], l: [-1.55, 1.45, -2.42], fov: 38 }, { t: d, p: [-.95, 1.7, -.45], l: [-1.55, 1.45, -2.42], fov: 36 }]);
  return {
    blur: 10 * ss(seg(t, sw - .3, sw)), overlay: (c, t) => {
      drawPhone(c, chatState(G, { slide: seg(t, sw - .35, sw + .15), highlight: ss(seg(t, sw + .2, sw + .5)) }), G);
    }
  };
};
SH.says = (t, d) => {
  youSitting(); you.face('groggy'); holdPhone(1); you.headG.rotation.x = .25;
  camPath(t, PHONECAM(d));
  return { blur: 10, overlay: (c, t) => drawPhone(c, chatState(G, { highlight: 1 - seg(t, 0, .6), zoom: 1 + .08 * eout(seg(t, cue('says', "don't", 0, .5), d)), zoomY: 600 }), G) };
};
SH.laugh = (t, d) => {
  const th = cue('laugh', 'then', 0, d - .6);
  youSitting(); holdPhone(1 - .5 * ss(seg(t, .2, .8))); you.face(t < th ? (Math.sin(t * 14) > -.3 && t < 1.6 ? 'laugh' : 'smirk') : 'neutral');
  you.body.rotation.x = t < th ? Math.max(0, Math.sin(t * 14)) * .04 : 0; you.headG.rotation.x = t < th ? .05 : 0; you.headG.rotation.y = t > th ? -.35 * ss(seg(t, th, th + .3)) : 0;
  camPath(t, [{ t: 0, p: [.3, 1.6, .5], l: [-1.4, 1.25, -2.4], fov: 40 }, { t: d, p: [0, 1.6, .1], l: [-1.45, 1.3, -2.4], fov: 38 }]);
  return { overlay: (c, t) => { speech(c, ['lol. glitch.'], t, .35, th - .1, 400, 640, [1, 1]); } };
};
const knockTimes = [.25, .7, 1.15];
SH.knock = (t, d) => {
  // cut 1: front door taking the knocks; cut 2: your scared face
  const c2 = cue('knock', 'on', 0, 2.4) + .15;
  return {
    cuts: [[0, c2], [c2, d]], cut: (k, t) => {
      if (k === 0) {
        const hit = knockTimes.reduce((a, kt) => a + Math.exp(-Math.max(0, t - kt) * 18) * (t >= kt ? 1 : 0), 0);
        frontDoor.rotation.y = hit * .012; feetShadow.visible = true; doorGlow.intensity = 1.2;
        camPath(t, [{ t: 0, p: [HX, 1.45, .5], l: [HX, 1.15, -8], fov: 40 }, { t: c2, p: [HX, 1.35, -3.0], l: [HX, 1.1, -8], fov: 40 }]);
        shake(t, hit * .025);
        return { overlay: (c, t) => knockTimes.forEach((kt, i) => popText(c, 'KNOCK', t, kt, kt + .55, { x: W / 2 + (i - 1) * 170, y: 520 + i * 150, rot: (i - 1) * .12, size: 110, col: '#ffd23a', burst: i === 2 ? '#ff5a2a' : null, bw: 300 })) };
      }
      youSitting(); holdPhone(.5); you.face('scared'); you.headG.rotation.y = -.5; you.root.rotation.y = .25;
      camPath(t, [{ t: c2, p: [-.85, 1.72, -.15], l: [-1.55, 1.45, -2.42], fov: 38 }, { t: d, p: [-.95, 1.7, -.45], l: [-1.55, 1.45, -2.42], fov: 36 }]);
      return {};
    }
  };
};
SH.text2 = (t, d) => {
  youSitting(); you.face('worried'); holdPhone(1); you.headG.rotation.x = .25;
  camPath(t, PHONECAM(d));
  return { blur: 10, overlay: (c, t) => drawPhone(c, chatState(G, { slide: seg(t, 0, .3) * 0 + 1 }), G) };
};
SH.mom = (t, d) => {
  feetShadow.visible = true; doorGlow.intensity = 1.2;
  camPath(t, [{ t: 0, p: [HX + .5, .45, -3.6], l: [HX, .7, -8], fov: 44 }, { t: d, p: [HX + .4, .5, -4.4], l: [HX, .75, -8], fov: 42 }]);
  return {};
};
SH.momsay = (t, d) => {
  feetShadow.visible = true; doorGlow.intensity = 1.2;
  camPath(t, [{ t: 0, p: [HX + .4, .5, -4.4], l: [HX, .75, -8], fov: 42 }, { t: d, p: [HX + .3, .65, -5.0], l: [HX, .9, -8], fov: 40 }]);
  const ws = S('momsay').words; const a = ws.length ? ws[0].a : .2, b = ws.length ? ws[ws.length - 1].b : d;
  return { overlay: (c, t) => speech(c, ["Honey, it's me.", 'I forgot my keys.'], t, a - .1, d + .3, W / 2, 470, [0, 1]) };
};
SH.momvo = (t, d) => {
  youSitting(); holdPhone(.5); you.face('worried'); you.headG.rotation.y = -.45;
  camPath(t, [{ t: 0, p: [-.85, 1.72, -.15], l: [-1.55, 1.45, -2.42], fov: 38 }, { t: d, p: [-.95, 1.7, -.45], l: [-1.55, 1.45, -2.42], fov: 36 }]);
  return {};
};
SH.hall = (t, d) => {
  const c2 = cue('hall', 'right', 0, d * .5) - .1;
  return {
    cuts: [[0, c2], [c2, d]], cut: (k, t) => {
      if (k === 0) { feetShadow.visible = true; camPath(t, [{ t: 0, p: [HX + .8, 1.6, 1.8], l: [HX - .6, 1.1, -5], fov: 42 }, { t: c2, p: [HX + .8, 1.55, .9], l: [HX - 1.2, 1.1, -3.1], fov: 40 }]); return {}; }
      camPath(t, [{ t: c2, p: [MX + 1.6, 2.0, 1.9], l: [MX, .8, -1.4], fov: 42 }, { t: d, p: [MX + 1.3, 1.8, 1.3], l: [MX, .8, -1.5], fov: 40 }]);
      return { overlay: (c, t) => zzz(c, t, 520, 900) };
    }
  };
};
SH.window = (t, d) => {
  youSitting(); you.face('scared'); holdPhone(1); you.headG.rotation.x = .25;
  camPath(t, PHONECAM(d));
  return { blur: 10, overlay: (c, t) => drawPhone(c, chatState(G), G) };
};
SH.open = (t, d) => {
  windowSash.position.y = windowSash.userData.openY; setCurtains(G, 1);
  const c2 = cue('open', 'is', 0, d * .6) - .1;
  return {
    cuts: [[0, c2], [c2, d]], cut: (k, t) => {
      windowSash.position.y = windowSash.userData.openY; setCurtains(G, 1);
      if (k === 0) { youSitting(); holdPhone(.5); you.face('worried'); you.headG.rotation.y = -.9 * ss(seg(t, .1, .6)); camPath(t, [{ t: 0, p: [-.2, 1.7, 1.0], l: [-1.2, 1.3, -2.4], fov: 42 }, { t: c2, p: [-.3, 1.7, .7], l: [-1.0, 1.3, -2.5], fov: 40 }]); return {}; }
      youSitting(); holdPhone(.5); you.face('scared'); you.headG.rotation.y = -.9;
      camPath(t, [{ t: c2, p: [1.1, 1.6, .8], l: [1.4, 1.5, -3.1], fov: 40 }, { t: d, p: [1.2, 1.6, .2], l: [1.4, 1.55, -3.1], fov: 40 }]);
      return {};
    }
  };
};
SH.slam = (t, d) => {
  const gl = wordsEnd('slam', 3); const tap0 = gl + .3, tap1 = gl + .75, tap2 = gl + 1.2;
  const slamT = cue('slam', 'shut', 0, .7);
  const c2 = slamT + .35;
  return {
    cuts: [[0, c2], [c2, d]], cut: (k, t) => {
      // you at window
      you.root.position.set(1.75, 0, -2.35); you.root.rotation.y = Math.PI; you.face(k === 0 ? 'determined' : 'scared');
      const push = ss(seg(t, slamT - .45, slamT));
      windowSash.position.y = lerp(windowSash.userData.openY, windowSash.userData.closedY, push);
      you.armL.sh.rotation.set(-2.2 * (1 - .3 * push), 0, .3); you.armR.sh.rotation.set(-2.2 * (1 - .3 * push), 0, -.3);
      setCurtains(G, 1 - push);
      if (k === 0) {
        camPath(t, [{ t: 0, p: [-.6, 1.75, .6], l: [1.55, 1.25, -2.8], fov: 42 }, { t: c2, p: [-.4, 1.7, .2], l: [1.55, 1.25, -2.8], fov: 40 }]);
        shake(t, t > slamT ? Math.exp(-(t - slamT) * 10) * .04 : 0);
        return { overlay: (c, t) => popText(c, 'SLAM!', t, slamT, slamT + .5, { y: 520, size: 140, col: '#ffffff', burst: '#5aa0ff', bw: 330 }) };
      }
      you.armL.sh.rotation.set(-.3, 0, .3); you.armR.sh.rotation.set(-.3, 0, -.3);
      you.root.position.set(.55, 0, -1.9); you.root.rotation.y = Math.PI * .8;
      // the hand slides into view and taps
      windowHand.visible = true; const app = ss(seg(t, cue('slam', 'something', 0, c2 + .5) - .2, cue('slam', 'glass', 0, tap0 - .3)));
      const tapK = [tap0, tap1, tap2].reduce((a, kt) => a + (t >= kt ? Math.exp(-(t - kt) * 14) : 0), 0);
      windowHand.position.set(1.48, lerp(.7, 1.28, app), -3.17 + tapK * .03); windowHand.rotation.z = -.15;
      camPath(t, [{ t: c2, p: [2.2, 1.55, -1.2], l: [1.35, 1.3, -3.1], fov: 44 }, { t: d, p: [2.1, 1.5, -1.5], l: [1.38, 1.28, -3.1], fov: 40 }]);
      return { overlay: (c, t) => [tap0, tap1, tap2].forEach((kt, i) => popText(c, 'tap', t, kt, kt + .6, { x: 300 + i * 240, y: 420 + (i % 2) * 90, rot: (i - 1) * .15, size: 100, col: '#ffffff' })) };
    }
  };
};
SH.reply = (t, d) => {
  const sendAt = T.who - S('reply').start;
  youSitting(); you.face('scared'); holdPhone(1); you.headG.rotation.x = .25;
  camPath(t, PHONECAM(d));
  const ty = seg(t, .2, sendAt - .2); const full = MSG.who; const n = Math.floor(ty * full.length);
  const typing = t < sendAt ? full.slice(0, n) : '';
  return { blur: 10, overlay: (c, t) => drawPhone(c, chatState(G, { kbd: ss(seg(t, 0, .25)) * (1 - ss(seg(t, sendAt + .1, sendAt + .4))), compose: typing, key: t < sendAt && n < full.length ? full[n] : null, sendPress: seg(t, sendAt - .2, sendAt) }), G) };
};
SH.answer = (t, d) => {
  const at = T.you - S('answer').start;
  youSitting(); you.face('scared'); holdPhone(1); you.headG.rotation.x = .25;
  camPath(t, PHONECAM(d));
  return { blur: 10, overlay: (c, t) => { drawPhone(c, chatState(G, { typingDots: [S('answer').start, T.you], zoom: 1 + .18 * eout(seg(t, at + .2, d)), zoomY: 1050 }), G); } };
};
SH.knob = (t, d) => {
  const turnA = cue('knob', 'doorknob', 0, 2.5);
  feetShadow.visible = true; doorGlow.intensity = 1.2;
  const u = seg(t, turnA - .2, d); knob.rotation.z = -Math.sin(u * Math.PI * 2.5) * .7 * ss(seg(t, turnA - .2, turnA + .4));
  camPath(t, [{ t: 0, p: [HX - .1, 1.3, -5.2], l: [HX + .2, 1.05, -8], fov: 40 }, { t: d, p: [HX + .15, 1.12, -6.7], l: [HX + .34, 1.02, -8], fov: 38 }]);
  frontDoor.rotation.y = Math.max(0, Math.sin(t * 30)) * .004 * ss(seg(t, turnA, turnA + .5));
  return {};
};
SH.lock = (t, d) => {
  feetShadow.visible = t < d - .4; doorGlow.intensity = 1.2;
  knob.rotation.z = -Math.sin(t * 9) * .7 * (1 - ss(seg(t, .5, 1.0)));
  frontDoor.rotation.y = (t < .9 ? Math.abs(Math.sin(t * 22)) * .01 : 0);
  camPath(t, [{ t: 0, p: [HX + .05, 1.25, -6.6], l: [HX + .32, 1.15, -8], fov: 40 }, { t: d, p: [HX + .1, 1.25, -6.8], l: [HX + .34, 1.15, -8], fov: 38 }]);
  return { overlay: (c, t) => popText(c, 'LOCKED', t, .2, d, { y: 420, size: 130, col: '#7dff7a', rot: -.05 }) };
};
SH.last = (t, d) => {
  youSitting(); you.face('worried'); holdPhone(1); you.headG.rotation.x = .25;
  camPath(t, PHONECAM(d));
  const at = T.turn - S('last').start;
  return { blur: 10, overlay: (c, t) => drawPhone(c, chatState(G, { zoom: 1 + .1 * eout(seg(t, at, d)), zoomY: 1000 }), G) };
};
SH.clock = (t, d) => {
  const flip = cue('clock', '3:08', 0, 1.2); const c2 = cue('clock', 'and', 0, d * .55) - .05;
  return {
    cuts: [[0, c2], [c2, d]], cut: (k, t) => {
      youSitting(); holdPhone(.5);
      if (k === 0) {
        paintClock(t < flip ? '3:07' : '3:08');
        camPath(t, [{ t: 0, p: [-.05, 1.05, -1.6], l: [-.44, .72, -2.75], fov: 38 }, { t: c2, p: [-.15, .95, -1.9], l: [-.44, .72, -2.75], fov: 36 }]);
        return { overlay: (c, t) => popText(c, '3:08', t, flip, c2 + .2, { y: 400, size: 190, col: '#ff3b2a' }) };
      }
      paintClock('3:08'); you.face(t < cue('clock', 'understand', 0, d - .5) ? 'scared' : 'realize');
      camPath(t, [{ t: c2, p: [-.85, 1.72, -.15], l: [-1.55, 1.45, -2.42], fov: 38 }, { t: d, p: [-.95, 1.7, -.45], l: [-1.55, 1.45, -2.42], fov: 36 }]);
      return {};
    }
  };
};
SH.past = (t, d) => {
  // flashback of the laugh, sepia + label
  paintClock('3:07');
  youSitting(); holdPhone(.5); you.face(Math.sin(t * 14) > -.3 ? 'laugh' : 'smirk'); you.body.rotation.x = Math.max(0, Math.sin(t * 14)) * .04;
  camPath(t, [{ t: 0, p: [.3, 1.6, .5], l: [-1.4, 1.25, -2.4], fov: 40 }, { t: d, p: [.1, 1.6, .2], l: [-1.45, 1.3, -2.4], fov: 38 }]);
  return { filter: 'sepia(.85) saturate(.8) brightness(1.05)', overlay: (c, t) => { popText(c, '60 SECONDS AGO', t, .1, d + .5, { y: 250, size: 92, col: '#ffe08a', lw: 16 }); speech(c, ['lol. glitch.'], t, .5, d, 400, 640, [1, 1]); } };
};
SH.type = (t, d) => {
  youSitting(); you.face('determined'); holdPhone(1); you.headG.rotation.x = .25;
  camPath(t, PHONECAM(d));
  return { blur: 10, overlay: (c, t) => drawPhone(c, { msgs: [], title: 'New Message to: Me', clock: '3:08', kbd: ss(seg(t, .2, .6)) }, G) };
};
SH.send = (t, d) => {
  const full = MSG.door, ty0 = .1, ty1 = 1.5, sendAt = 1.75;
  const n = Math.floor(seg(t, ty0, ty1) * full.length);
  const c2 = sendAt + .9;
  return {
    cuts: [[0, c2], [c2, d]], cut: (k, t) => {
      if (k === 0) {
        youSitting(); you.face('determined'); holdPhone(1); you.headG.rotation.x = .25;
        camPath(t, PHONECAM(c2));
        const sent = t >= sendAt;
        return { blur: 10, overlay: (c, t) => drawPhone(c, { msgs: sent ? [{ side: 'out', text: full, t: G - (t - sendAt), note: 'Delivered' }] : [], title: 'Me (My Number)', clock: '3:08', kbd: 1 - ss(seg(t, sendAt, sendAt + .3)), compose: sent ? '' : full.slice(0, n), key: !sent && n < full.length ? full[n] : null, sendPress: seg(t, sendAt - .2, sendAt) }, G) };
      }
      // wide: dark room; you set the phone down; then black
      youSitting(); you.face('realize'); holdPhone(.3, false);
      camPath(t, [{ t: c2, p: [.9, 1.7, .4], l: [-.9, .8, -2.4], fov: 40 }, { t: d, p: [1.4, 2.0, 1.6], l: [-1.0, .7, -2.4], fov: 44 }]);
      return { fadeOut: ss(seg(t, d - 1.0, d - .35)) };
    }
  };
};

// ------------------------------------------------------------------ frame assembly
function renderInto(ctx, info, t) {
  renderer.render(scene, cam);
  ctx.save();
  if (info.blur || info.filter) ctx.filter = (info.blur ? `blur(${info.blur}px) brightness(${1 - info.blur * .03}) ` : '') + (info.filter || '');
  if (info.blur) ctx.drawImage(renderer.domElement, -30, -30, W + 60, H + 60); else ctx.drawImage(renderer.domElement, 0, 0, W, H);
  ctx.restore();
  if (info.overlay) info.overlay(ctx, t);
}
function renderShot(idx, t, ctx) {
  const s = TL[idx], tt = clamp(t, 0, s.dur);
  resetWorld(S(s.id).start + tt);
  let info = SH[s.id](tt, s.dur) || {};
  if (info.cuts) {
    const XF = .18; const cuts = info.cuts;
    let k = cuts.findIndex(([a, b]) => tt >= a && tt < b); if (k < 0) k = tt < cuts[0][0] ? 0 : cuts.length - 1;
    const one = (kk, c) => { resetWorld(S(s.id).start + tt); const r = info.cut(kk, tt) || {}; renderInto(c, r, tt); return r; };
    const bnd = cuts[k][0];
    if (k > 0 && tt - bnd < XF / 2) { one(k - 1, ctx); const c2 = tmpC.getContext('2d'); const r = one(k, c2); ctx.globalAlpha = .5 + (tt - bnd) / XF; ctx.drawImage(tmpC, 0, 0); ctx.globalAlpha = 1; return r; }
    if (k < cuts.length - 1 && cuts[k][1] - tt < XF / 2) { one(k + 1, ctx); const c2 = tmpC.getContext('2d'); const r = one(k, c2); ctx.globalAlpha = .5 + (cuts[k][1] - tt) / XF; ctx.drawImage(tmpC, 0, 0); ctx.globalAlpha = 1; return r; }
    return one(k, ctx);
  }
  renderInto(ctx, info, tt);
  return info;
}
// crossfade lengths into shot i (seconds); default soft .22s
const XIN = { own: .3, laugh: .3, text2: .25, momvo: .2, window: .25, reply: .25, last: .3, clock: .3, past: .4, type: .4 };
window.renderFrame = (f) => {
  const Tg = f / FPS; G = Tg;
  let idx = TL.findIndex(s => Tg >= s.start && Tg < s.start + s.dur); if (idx < 0) idx = TL.length - 1;
  const s = TL[idx], t = Tg - s.start;
  const xin = idx > 0 ? (XIN[s.id] ?? .2) : 0, nx = TL[idx + 1], xout = nx ? (XIN[nx.id] ?? .2) : 0;
  let info, other = null, mix = 0;
  if (xin && t < xin / 2) { other = idx - 1; mix = .5 - t / xin; }
  else if (xout && s.dur - t < xout / 2) { other = idx + 1; mix = .5 - (s.dur - t) / xout; }
  if (other === null) info = renderShot(idx, t, layerA.getContext('2d'));
  else {
    const ot = other < idx ? TL[other].dur + t : t - s.dur;
    renderShot(other, ot, layerB.getContext('2d')); info = renderShot(idx, t, layerA.getContext('2d'));
    const a = layerA.getContext('2d'); a.globalAlpha = mix; a.drawImage(layerB, 0, 0); a.globalAlpha = 1;
  }
  octx.drawImage(layerA, 0, 0);
  // soft vignette
  const g = octx.createRadialGradient(W / 2, H * .45, H * .28, W / 2, H * .5, H * .78); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(5,5,20,.42)'); octx.fillStyle = g; octx.fillRect(0, 0, W, H);
  drawCaption(octx, s, t, H * .7, !!info.blur);
  if (info.fadeOut) { octx.fillStyle = `rgba(0,0,0,${info.fadeOut})`; octx.fillRect(0, 0, W, H); }
  if (Tg < .3) { octx.fillStyle = `rgba(0,0,0,${1 - Tg / .3})`; octx.fillRect(0, 0, W, H); }
  return true;
};
window.OUT = out;
window.TOTAL_FRAMES = Math.round(TOTAL * FPS);
fontP.finally(() => { window.READY = true; });

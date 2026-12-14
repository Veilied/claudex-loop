// Environments: backyard, police car (in/out), prison cell, cell-block hallway (+cell 204), lobby.
import { THREE, scene, std, metal, emis, tm, box, rbox, cyl, sph, canvasTex, rrect, card, noise, rnd, outlineMat, INK } from './core.js';

export const SETS = {};
function mkSet(name, bg) { const g = new THREE.Group(); g.name = name; scene.add(g); SETS[name] = { g, bg, fog: null, env: .55, exp: 1 }; return g; }
export function useSet(name) {
  for (const k in SETS) SETS[k].g.visible = k === name;
  const s = SETS[name]; scene.background = s.bg; scene.fog = s.fog; scene.environmentIntensity = s.env;
}
const additive = (tex, color = 0xffffff, op = 1) => new THREE.MeshBasicMaterial({ map: tex, color, transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
const gradTex = canvasTex(64, 256, g => { const gr = g.createLinearGradient(0, 0, 0, 256); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(.25, 'rgba(255,255,255,.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 256); });
const glowTex = canvasTex(128, 128, g => { const rg = g.createRadialGradient(64, 64, 0, 64, 64, 64); rg.addColorStop(0, 'rgba(255,255,255,1)'); rg.addColorStop(.25, 'rgba(255,255,255,.5)'); rg.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = rg; g.fillRect(0, 0, 128, 128); });
export function glow(parent, color, size, op = .8) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color, transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })); s.scale.setScalar(size); parent.add(s); return s; }
function beam(parent, color, len, r0, r1, op = .35) { const m = new THREE.Mesh(new THREE.CylinderGeometry(r0, r1, len, 24, 1, true), additive(gradTex, color, op)); parent.add(m); return m; }
function sunLight(parent, color, i, pos, target, ext, mapSize = 2048) {
  const l = new THREE.DirectionalLight(color, i); l.position.set(...pos); l.target.position.set(...target); parent.add(l); parent.add(l.target);
  l.castShadow = true; l.shadow.mapSize.set(mapSize, mapSize); Object.assign(l.shadow.camera, { left: -ext, right: ext, top: ext, bottom: -ext, near: .5, far: 120 }); l.shadow.bias = -.0004; l.shadow.normalBias = .02; l.shadow.radius = 5;
  return l;
}

// ------------------------------------------------------------------ textures
const T = {};
T.grass = canvasTex(512, 512, g => { g.fillStyle = '#5ea83b'; g.fillRect(0, 0, 512, 512); for (let i = 0; i < 9000; i++) { const x = rnd(i) * 512, y = rnd(i * 2.3) * 512, c = rnd(i * 5.1); g.strokeStyle = c < .33 ? '#4f9530' : c < .66 ? '#73bf4a' : '#8acd5c'; g.globalAlpha = .55; g.lineWidth = 2; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (rnd(i * 7) - .5) * 6, y - 6 - rnd(i * 9) * 8); g.stroke(); } g.globalAlpha = 1; }, [14, 14]);
T.mow = canvasTex(256, 256, g => { for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? 'rgba(255,255,255,.07)' : 'rgba(0,0,0,.05)'; g.fillRect(0, i * 32, 256, 32); } });
T.wood = canvasTex(512, 512, g => { for (let i = 0; i < 8; i++) { g.fillStyle = ['#b9824f', '#c48d58', '#b07a49', '#c99460'][i % 4]; g.fillRect(i * 64, 0, 62, 512); g.fillStyle = 'rgba(60,30,10,.55)'; g.fillRect(i * 64 + 62, 0, 2, 512); for (let k = 0; k < 14; k++) { g.strokeStyle = 'rgba(90,50,20,.18)'; g.lineWidth = 1.5; g.beginPath(); const x = i * 64 + 6 + rnd(i * 20 + k) * 52; g.moveTo(x, 0); g.bezierCurveTo(x + 6, 170, x - 6, 340, x + 3, 512); g.stroke(); } g.fillStyle = '#5a4030'; g.beginPath(); g.arc(i * 64 + 31, 60, 3, 0, 7); g.arc(i * 64 + 31, 440, 3, 0, 7); g.fill(); } });
T.siding = canvasTex(512, 512, g => { g.fillStyle = '#e9eef1'; g.fillRect(0, 0, 512, 512); for (let i = 0; i < 16; i++) { const gr = g.createLinearGradient(0, i * 32, 0, i * 32 + 32); gr.addColorStop(0, 'rgba(0,0,0,.16)'); gr.addColorStop(.25, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(255,255,255,.12)'); g.fillStyle = gr; g.fillRect(0, i * 32, 512, 32); } noise(g, 512, 512, 2000, '#7a8a90', .08, 2); }, [4, 2]);
T.block = (top = '#e7e1cf', bot = '#6f8f8a', split = .45, rep = [3, 2]) => canvasTex(512, 512, g => {
  for (let r = 0; r < 8; r++) for (let c = -1; c < 4; c++) { const y = r * 64, x = c * 128 + (r % 2) * 64; const base = (1 - y / 512) > split ? top : bot; g.fillStyle = base; g.fillRect(x + 3, y + 3, 122, 58); g.fillStyle = 'rgba(255,255,255,.08)'; g.fillRect(x + 3, y + 3, 122, 8); g.fillStyle = 'rgba(0,0,0,.08)'; g.fillRect(x + 3, y + 53, 122, 8); }
  g.globalCompositeOperation = 'destination-over'; g.fillStyle = '#9a958a'; g.fillRect(0, 0, 512, 512); g.globalCompositeOperation = 'source-over';
  noise(g, 512, 512, 4000, '#000', .07, 2); noise(g, 512, 512, 800, '#fff', .06, 3);
}, rep);
T.cellWall = T.block('#e8e2cf', '#79968f', .42, [2, 1]);
T.hallWall = T.block('#ece6d4', '#5d7f99', .5, [6, 1]);
T.lobbyWall = T.block('#efe9da', '#9c7b5e', .62, [3, 1]);
T.concrete = canvasTex(512, 512, g => { g.fillStyle = '#9d9a93'; g.fillRect(0, 0, 512, 512); for (let i = 0; i < 30; i++) { const rg = g.createRadialGradient(rnd(i) * 512, rnd(i * 3) * 512, 0, rnd(i) * 512, rnd(i * 3) * 512, 40 + rnd(i * 5) * 90); rg.addColorStop(0, `rgba(${rnd(i * 9) > .5 ? '60,55,50' : '200,195,185'},.12)`); rg.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = rg; g.fillRect(0, 0, 512, 512); } noise(g, 512, 512, 6000, '#000', .1, 2); g.strokeStyle = 'rgba(40,40,40,.25)'; g.lineWidth = 2; g.strokeRect(0, 0, 512, 512); }, [3, 3]);
T.tile = (a = '#d8d6cf', b = '#c9c7bf', rep = [3, 12]) => canvasTex(512, 512, g => { for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) { g.fillStyle = (r + c) % 2 ? a : b; g.fillRect(c * 128, r * 128, 128, 128); } noise(g, 512, 512, 7000, '#6a6860', .25, 2); noise(g, 512, 512, 2500, '#ffffff', .3, 2); g.strokeStyle = 'rgba(90,88,80,.5)'; g.lineWidth = 3; for (let i = 0; i <= 4; i++) { g.beginPath(); g.moveTo(i * 128, 0); g.lineTo(i * 128, 512); g.moveTo(0, i * 128); g.lineTo(512, i * 128); g.stroke(); } }, rep);
T.ceil = canvasTex(256, 256, g => { g.fillStyle = '#e9e7e0'; g.fillRect(0, 0, 256, 256); noise(g, 256, 256, 3000, '#8a8880', .3, 2); g.strokeStyle = '#b8b6ae'; g.lineWidth = 5; g.strokeRect(0, 0, 256, 256); }, [6, 20]);
T.asphalt = canvasTex(512, 512, g => { g.fillStyle = '#4a4c52'; g.fillRect(0, 0, 512, 512); noise(g, 512, 512, 9000, '#000', .25, 2); noise(g, 512, 512, 4000, '#9a9ca2', .25, 2); g.fillStyle = '#f2d24a'; for (let i = 0; i < 4; i++) g.fillRect(250, i * 128 + 20, 12, 70); }, [1, 10]);
T.sky = canvasTex(1024, 512, g => { const gr = g.createLinearGradient(0, 0, 0, 512); gr.addColorStop(0, '#3f8ee8'); gr.addColorStop(.55, '#8fc4f4'); gr.addColorStop(.75, '#d6ecfb'); gr.addColorStop(1, '#eaf5ff'); g.fillStyle = gr; g.fillRect(0, 0, 1024, 512);
  for (let i = 0; i < 14; i++) { const x = rnd(i * 5) * 1024, y = 90 + rnd(i * 7) * 170, s = 30 + rnd(i * 11) * 40; g.fillStyle = 'rgba(255,255,255,.92)'; for (let k = 0; k < 6; k++) { g.beginPath(); g.ellipse(x + (k - 2.5) * s * .55, y - Math.sin(k / 5 * Math.PI) * s * .5, s * .6, s * .45, 0, 0, 7); g.fill(); } g.fillStyle = 'rgba(180,200,225,.35)'; g.beginPath(); g.ellipse(x, y + s * .25, s * 1.6, s * .2, 0, 0, 7); g.fill(); } });
T.dirt = canvasTex(256, 256, g => { g.fillStyle = '#8a6a48'; g.fillRect(0, 0, 256, 256); noise(g, 256, 256, 3000, '#4a3220', .4, 2); });

// ------------------------------------------------------------------ generic props
const ORANGE = 0xff6a1a;
export function cone(parent, x, z, s = 1, ry = 0, y = 0) {
  const g = new THREE.Group(); parent.add(g); g.position.set(x, y, z); g.scale.setScalar(s); g.rotation.y = ry;
  rbox(.42, .05, .42, .04, std(0x1b1b1d, .7), g, .01).position.y = .025;
  const c = tm(new THREE.CylinderGeometry(.03, .16, .62, 28, 1, true), std(ORANGE, .45), g, .06); c.position.y = .36; c.material.side = THREE.DoubleSide;
  const band = tm(new THREE.CylinderGeometry(.085, .11, .1, 28, 1, true), std(0xf8f8f8, .25), g, 0); band.position.y = .42;
  sph(.035, std(ORANGE, .45), g, 0, 12).position.y = .67;
  return g;
}
export function mop(parent) {
  const g = new THREE.Group(); parent.add(g);
  cyl(.022, .022, 1.55, std(0xc79a62, .5), g, .25, 10).position.y = .1;
  const h = new THREE.Group(); g.add(h); h.position.y = -.68;
  cyl(.09, .07, .1, metal(0x9aa0a8), h, .12, 14);
  const strM = std(0xe9e3d2, .95);
  for (let i = 0; i < 26; i++) { const a = i / 26 * Math.PI * 2, r = .05 + rnd(i) * .05; const s = tm(new THREE.CylinderGeometry(.022, .018, .32, 6), strM, h, .2); s.position.set(Math.cos(a) * r, -.15, Math.sin(a) * r); s.rotation.set(Math.sin(a) * .35, 0, -Math.cos(a) * .35); }
  return g;
}
export function bucket(parent, x, z) {
  const g = new THREE.Group(); parent.add(g); g.position.set(x, 0, z);
  const b = tm(new THREE.CylinderGeometry(.24, .2, .38, 24, 1, true), std(0xf0c419, .5, { side: THREE.DoubleSide }), g, .06); b.position.y = .22;
  tm(new THREE.CircleGeometry(.23, 24), std(0x5a7a8a, .1, { metalness: .2 }), g, 0).rotation.x = -Math.PI / 2; g.children[g.children.length - 1].position.y = .34;
  const wh = tm(new THREE.TorusGeometry(.24, .012, 6, 24, Math.PI), metal(0xb0b4ba), g, .2); wh.position.y = .42;
  for (const [dx, dz] of [[.18, .18], [-.18, .18], [.18, -.18], [-.18, -.18]]) sph(.04, std(0x222222), g, 0, 8).position.set(dx, .04, dz);
  return g;
}
export function trashBag(parent, x, y, z, s = 1) {
  const g = new THREE.Group(); parent.add(g); g.position.set(x, y, z); g.scale.setScalar(s);
  const m = std(0x1d1f24, .25, { metalness: .1 });
  const b = sph(.3, m, g, .05, 24); b.scale.set(1, 1.15, .95); b.position.y = .32;
  const k = tm(new THREE.ConeGeometry(.08, .16, 12), m, g, .12); k.position.y = .72;
  const t1 = tm(new THREE.TorusGeometry(.05, .02, 6, 12), m, g, .2); t1.position.set(.05, .8, 0); t1.rotation.y = .5;
  return g;
}
function plant(parent, x, z, s = 1) {
  const g = new THREE.Group(); parent.add(g); g.position.set(x, 0, z); g.scale.setScalar(s);
  cyl(.24, .18, .42, std(0xb5603a, .7), g, .05).position.y = .21;
  for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI * 2; const l = tm(new THREE.SphereGeometry(.16, 12, 8), std(i % 2 ? 0x3f8f3a : 0x56a845, .7), g, .08); l.scale.set(.6, 1.6, .35); l.position.set(Math.cos(a) * .12, .7 + rnd(i) * .2, Math.sin(a) * .12); l.rotation.set(Math.sin(a) * .5, a, -Math.cos(a) * .5); }
  return g;
}
function tree(parent, x, z, s = 1) {
  const g = new THREE.Group(); parent.add(g); g.position.set(x, 0, z); g.scale.setScalar(s);
  cyl(.22, .32, 3, std(0x6b4a2e, .9), g, .04).position.y = 1.5;
  for (let i = 0; i < 7; i++) { const b = sph(1.1 + rnd(i + x) * .5, std([0x3f8a34, 0x4e9a3c, 0x5fae45][i % 3], .85), g, .03, 20); b.position.set((rnd(i * 3 + x) - .5) * 2, 3.4 + rnd(i * 5) * 1.3, (rnd(i * 7 + z) - .5) * 2); }
  return g;
}
function bush(parent, x, z, s = 1) { const g = new THREE.Group(); parent.add(g); g.position.set(x, 0, z); g.scale.setScalar(s); for (let i = 0; i < 4; i++) { const b = sph(.45 + rnd(i + x) * .2, std(i % 2 ? 0x4a9a3a : 0x5aac46, .85), g, .04, 16); b.position.set((i - 1.5) * .45, .35 + rnd(i) * .15, rnd(i * 3) * .2); } return g; }
export function sign(parent, w, h, draw, opts) { return card(w, h, canvasTex(Math.round(512 * w / Math.max(w, h)) * 2, Math.round(512 * h / Math.max(w, h)) * 2, (g, c) => { g.scale(2, 2); draw(g, c.width / 2, c.height / 2); }), parent, opts); }
const txt = (g, s, x, y, size, col = '#15100d', weight = 900, align = 'center') => { g.font = `${weight} ${size}px Poppins, sans-serif`; g.fillStyle = col; g.textAlign = align; g.textBaseline = 'middle'; g.fillText(s, x, y); };
function fluoro(parent, x, y, z, len = 1.6, rot = 0) {
  const g = new THREE.Group(); parent.add(g); g.position.set(x, y, z); g.rotation.y = rot;
  box(.5, .08, len, std(0xdfe2e6, .5), g, .015).position.y = .04;
  box(.36, .02, len - .1, emis(0xfff6e6, 2.2), g, 0);
  return g;
}
function bars(parent, x0, x1, z, h, spacing = .16, r = .022, axis = 'x') {
  const g = new THREE.Group(); parent.add(g); const m = metal(0x5c636c, .4);
  const n = Math.round((x1 - x0) / spacing);
  for (let i = 0; i <= n; i++) { const b = cyl(r, r, h, m, g, .35, 10); const p = x0 + i * (x1 - x0) / n; if (axis === 'x') b.position.set(p, h / 2, z); else b.position.set(z, h / 2, p); }
  for (const y of [.06, h * .38, h - .06]) { const b = box(axis === 'x' ? x1 - x0 + .04 : .05, .06, axis === 'x' ? .05 : x1 - x0 + .04, m, g, .012); if (axis === 'x') b.position.set((x0 + x1) / 2, y, z); else b.position.set(z, y, (x0 + x1) / 2); }
  return g;
}
function bunk(parent, x, z, len = 2.1, two = true, rot = 0) {
  const g = new THREE.Group(); parent.add(g); g.position.set(x, 0, z); g.rotation.y = rot;
  const m = metal(0x6f7880, .5);
  for (const dx of [-.42, .42]) for (const dz of [-len / 2, len / 2]) cyl(.035, .035, two ? 2.05 : .7, m, g, .3, 10).position.set(dx, two ? 1.025 : .35, dz);
  const levels = two ? [.52, 1.62] : [.52];
  for (const y of levels) {
    box(.92, .06, len + .06, m, g, .012).position.y = y;
    rbox(.84, .16, len - .04, .06, std(0x6b7f9a, .95), g, .012).position.y = y + .11;
    const pil = rbox(.6, .12, .32, .06, std(0xf3f1ea, .9), g, .012); pil.position.set(0, y + .25, -len / 2 + .25); pil.rotation.x = .12;
    const bl = rbox(.86, .07, len * .55, .03, std(0x9a5a4a, .95), g, .012); bl.position.set(0, y + .21, len * .2);
  }
  return g;
}
function toilet(parent, x, z, rot = 0) {
  const g = new THREE.Group(); parent.add(g); g.position.set(x, 0, z); g.rotation.y = rot;
  const m = metal(0xc3c8ce, .25);
  rbox(.5, .42, .5, .1, m, g, .015).position.set(0, .21, -.05);
  const bowl = tm(new THREE.TorusGeometry(.2, .06, 10, 28), m, g, .06); bowl.rotation.x = Math.PI / 2; bowl.position.set(0, .45, .02); bowl.scale.set(1, 1.2, 1);
  tm(new THREE.CircleGeometry(.19, 24), std(0x6aa8c8, .05), g, 0).rotation.x = -Math.PI / 2; g.children[g.children.length - 1].position.set(0, .4, .02);
  rbox(.56, .4, .22, .06, m, g, .015).position.set(0, .62, -.28);
  return g;
}
function poster(parent, w, h, draw, x, y, z, ry = 0, rz = 0) { const p = sign(parent, w, h, draw); p.position.set(x, y, z); p.rotation.set(0, ry, rz); const tape = std(0xf2eccf, .9, { transparent: true, opacity: .8 }); for (const [a, b] of [[-1, 1], [1, 1]]) { const t = box(.12, .04, .005, tape, p, 0, false); t.position.set(a * w / 2 * .9, b * h / 2 * .95, .004); t.rotation.z = a * .6; } return p; }
export function drawCone2D(g, x, y, s) { g.fillStyle = '#ff6a1a'; g.strokeStyle = '#15100d'; g.lineWidth = 4 * s; g.beginPath(); g.moveTo(x, y - 60 * s); g.lineTo(x + 30 * s, y + 30 * s); g.lineTo(x - 30 * s, y + 30 * s); g.closePath(); g.fill(); g.stroke(); g.fillStyle = '#fff'; g.fillRect(x - 17 * s, y - 12 * s, 34 * s, 12 * s); g.fillStyle = '#15100d'; g.fillRect(x - 40 * s, y + 30 * s, 80 * s, 10 * s); }

// ================================================================== YARD (origin)
export const yard = mkSet('yard', null);
SETS.yard.env = .5;
export const Y = {};
{
  const g = yard;
  const sky = new THREE.Mesh(new THREE.SphereGeometry(150, 32, 16), new THREE.MeshBasicMaterial({ map: T.sky, side: THREE.BackSide, toneMapped: false, fog: false })); g.add(sky);
  g.add(new THREE.HemisphereLight(0xbfdcff, 0x6a8a4a, 1.1));
  Y.sun = sunLight(g, 0xfff0d8, 2.6, [14, 22, 12], [0, 0, -3], 18, 3072);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(120, 120), std(0xffffff, .95, { map: T.grass })); ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; g.add(ground);
  const mow = new THREE.Mesh(new THREE.PlaneGeometry(16, 18), new THREE.MeshBasicMaterial({ map: T.mow, transparent: true, depthWrite: false })); mow.rotation.x = -Math.PI / 2; mow.position.set(-2, .01, -1); g.add(mow);
  // house
  const H = new THREE.Group(); g.add(H); H.position.set(-2, 0, -10.5);
  box(18, 4.6, .4, std(0xffffff, .8, { map: T.siding }), H).position.y = 2.3;
  box(18.4, .5, .6, std(0x8f8a84, .9, { map: T.concrete }), H, .01).position.set(0, .25, .1);
  const roof = box(19, .35, 3.2, std(0x4b4f5a, .8), H, .02); roof.position.set(0, 4.75, .8); roof.rotation.x = -.32;
  box(19, .22, .2, std(0xf3f3f3, .6), H, .015).position.set(0, 4.4, 1.55);
  // back door + window
  const dr = new THREE.Group(); H.add(dr); dr.position.set(-5, 0, .22);
  rbox(1.3, 2.5, .12, .05, std(0xf6f6f2, .6), dr, .02).position.y = 1.35; rbox(1.1, 2.3, .1, .05, std(0x2f6f8f, .5), dr, .01).position.set(0, 1.32, .05);
  for (const yy of [.8, 1.8]) rbox(.8, .7, .06, .04, std(0x3d82a6, .5), dr, .01).position.set(0, yy, .1);
  sph(.06, metal(0xd8b04a, .3), dr, .2).position.set(.4, 1.3, .16);
  rbox(2, .25, 1, .05, std(0x9a958c, .9, { map: T.concrete }), dr, .015).position.set(0, .12, .5);
  for (const wx of [1.5, 5.5]) {
    const wn = new THREE.Group(); H.add(wn); wn.position.set(wx, 2.5, .22);
    rbox(2.2, 1.7, .14, .04, std(0xffffff, .5), wn, .02);
    const gl = canvasTex(256, 256, gg => { const gr = gg.createLinearGradient(0, 0, 256, 256); gr.addColorStop(0, '#bfe0ff'); gr.addColorStop(.5, '#5a8ab8'); gr.addColorStop(1, '#2a4a70'); gg.fillStyle = gr; gg.fillRect(0, 0, 256, 256); gg.fillStyle = 'rgba(255,255,255,.35)'; gg.beginPath(); gg.moveTo(40, 0); gg.lineTo(110, 0); gg.lineTo(20, 256); gg.lineTo(-50, 256); gg.fill(); gg.fillStyle = '#e8c9a0'; gg.fillRect(0, 0, 40, 256); gg.fillRect(216, 0, 40, 256); });
    card(1.9, 1.4, gl, wn, { rough: .1 }).position.z = .08;
    box(.06, 1.4, .08, std(0xffffff, .5), wn).position.z = .1; box(1.9, .06, .08, std(0xffffff, .5), wn).position.z = .1;
    rbox(2.4, .12, .3, .04, std(0xffffff, .5), wn, .015).position.set(0, -.9, .12);
    const fb = rbox(2.2, .35, .35, .06, std(0x8a5a3a, .8), wn, .015); fb.position.set(0, -1.15, .3);
    for (let i = 0; i < 6; i++) sph(.12, std([0xff5a7a, 0xffd23a, 0xff8a3a, 0xc86aff][i % 4], .7), wn, .08, 10).position.set(-.9 + i * .36, -.9, .32);
  }
  // AC unit, hose, grill, chair
  const ac = rbox(.9, .8, .7, .06, std(0xd9dcdf, .5), g, .02); ac.position.set(4.6, .4, -9.6);
  for (let i = 0; i < 6; i++) box(.7, .02, .02, std(0x777a7e, .5), ac).position.set(0, -.25 + i * .1, .36);
  const reel = new THREE.Group(); g.add(reel); reel.position.set(-7.5, 0, -9.8);
  const hose = tm(new THREE.TorusGeometry(.32, .07, 10, 24), std(0x2f9a4a, .6), reel, .08); hose.position.y = .55;
  box(.1, .9, .1, std(0x777777), reel, .01).position.set(0, .45, -.1);
  const grill = new THREE.Group(); g.add(grill); grill.position.set(-9, 0, -6.5); grill.rotation.y = .6;
  const gb = sph(.45, std(0x1d1d1f, .35, { metalness: .4 }), grill, .05, 24); gb.scale.set(1, .75, 1); gb.position.y = 1.05;
  for (let i = 0; i < 3; i++) { const l = cyl(.03, .03, 1, std(0x1d1d1f), grill, .3, 8); const a = i / 3 * Math.PI * 2; l.position.set(Math.cos(a) * .3, .48, Math.sin(a) * .3); l.rotation.set(Math.sin(a) * .25, 0, -Math.cos(a) * .25); }
  const chair = new THREE.Group(); g.add(chair); chair.position.set(-8.6, 0, -2.2); chair.rotation.y = 1.1;
  for (let i = 0; i < 6; i++) box(.7, .04, .1, std(i % 2 ? 0x2f8fd8 : 0xf2f2f2, .7), chair, .01).position.set(0, .45, -.25 + i * .1);
  for (let i = 0; i < 5; i++) { const b = box(.7, .04, .1, std(i % 2 ? 0x2f8fd8 : 0xf2f2f2, .7), chair, .01); b.position.set(0, .55 + i * .1, -.3 - i * .035); b.rotation.x = .35; }
  for (const dx of [-.35, .35]) { const l = box(.04, .5, .04, metal(0xcfd3d8), chair); l.position.set(dx, .22, 0); }
  // fences: privacy (left/back), picket (right)
  const fenceM = std(0xffffff, .85, { map: T.wood });
  for (const [x, z0, z1] of [[-11, -10, 8]]) { const f = box(.12, 1.9, z1 - z0, fenceM, g, .015); f.position.set(x, .95, (z0 + z1) / 2); }
  const pick = std(0xf7f7f2, .6);
  const picket = (x0, x1, z) => { for (let x = x0; x <= x1; x += .22) { const p = box(.12, .95, .04, pick, g, .012); p.position.set(x, .48, z); const tip = tm(new THREE.ConeGeometry(.085, .12, 4), pick, g, .1); tip.position.set(x, 1.01, z); tip.rotation.y = Math.PI / 4; } for (const y of [.3, .75]) box(x1 - x0, .07, .04, pick, g, .012).position.set((x0 + x1) / 2, y, z - .04); };
  const picketZ = (x, z0, z1) => { for (let z = z0; z <= z1; z += .22) { const p = box(.04, .95, .12, pick, g, .012); p.position.set(x, .48, z); const tip = tm(new THREE.ConeGeometry(.085, .12, 4), pick, g, .1); tip.position.set(x, 1.01, z); tip.rotation.y = Math.PI / 4; } for (const y of [.3, .75]) box(.04, .07, z1 - z0, pick, g, .012).position.set(x - .04, y, (z0 + z1) / 2); };
  picketZ(7, -10, -5.2); picketZ(7, -2.4, 9);
  // street + sidewalk
  const road = new THREE.Mesh(new THREE.PlaneGeometry(7, 140), std(0xffffff, .9, { map: T.asphalt })); road.rotation.x = -Math.PI / 2; road.position.set(11.8, .02, -20); road.receiveShadow = true; g.add(road);
  const walk = box(1.6, .1, 140, std(0xd2cfc8, .9, { map: T.concrete }), g); walk.position.set(7.9, .05, -20);
  box(.2, .16, 140, std(0xbab6ae, .8), g).position.set(8.7, .08, -20);
  // neighbourhood across the street
  for (let i = 0; i < 4; i++) { const nh = new THREE.Group(); g.add(nh); nh.position.set(19, 0, 8 - i * 11); box(6, 4, 7, std([0xf1d9b5, 0xc9dceb, 0xe8c4c4, 0xd6e8c4][i], .9), nh, .03).position.y = 2; const r = box(6.6, .3, 8, std(0x6a4b45, .8), nh, .02); r.position.y = 4.3; const nd = rbox(1, 2, .1, .05, std(0x8a5a3a), nh, .02); nd.position.set(-3.05, 1, 0); nd.rotation.y = Math.PI / 2; for (const dz of [-2, 2]) { const nw = rbox(1.2, 1, .1, .04, std(0x9cc8ec, .2), nh, .02); nw.position.set(-3.05, 2.4, dz); nw.rotation.y = Math.PI / 2; } }
  tree(g, -14, -15, 1.2); tree(g, 9.5, -14, 1); tree(g, -13, 6, 1.1); tree(g, 16, 14, 1.1); tree(g, 15.5, -30, 1.3); tree(g, -6, -18, 1.4); tree(g, 4, -19, 1.3);
  for (const [x, z] of [[-8.3, -9.5], [-1, -9.6], [3, -9.6], [-10.2, 3], [-10.2, -1]]) bush(g, x, z, 1);
  // ---- the obstacle course: exactly 47 cones
  Y.cones = [];
  const C = (x, z, s = 1, ry = 0, y = 0) => Y.cones.push(cone(g, x, z, s, ry, y));
  for (let i = 0; i < 10; i++) C(-6.2 + i * 1.15, -6.4 + (i % 2) * .9, 1, i * .7);           // zig-zag (10)
  for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; C(-4.8 + Math.cos(a) * 1.5, .2 + Math.sin(a) * 1.5, .95, a); } // ring (12)
  for (let i = 0; i < 8; i++) C(.4 + (i % 2) * .7, -3.2 + i * .95 - 1, 1, i);                     // slalom (8)
  for (let i = 0; i < 6; i++) C(3 + (i % 3) * .55, 2.6 + Math.floor(i / 3) * .55, 1);           // pyramid base (6)
  for (let i = 0; i < 3; i++) C(3.27 + (i % 2) * .55, 2.87 + (i === 2 ? .27 : 0), .9, 0, .62);  // stacked (3)
  for (let i = 0; i < 4; i++) C(-2.4 + i * .5, 3.6, 1, 0);                                        // start line (4)
  C(4.3, -2.2, 1.1); C(-1.6, -1.2, 1); C(2.4, -4.8, 1); C(-7.6, 1.4, 1);                           // strays (4) = 47
  // hurdle (broom across two cones), ramp, tire, start flag
  const hb = cyl(.025, .025, 1.6, std(0xc79a62, .5), g, .25, 8); hb.rotation.z = Math.PI / 2; hb.position.set(-1.6, .72, -3.2); cone(g, -2.4, -3.2, 1); cone(g, -.8, -3.2, 1);
  const ramp = new THREE.Group(); g.add(ramp); ramp.position.set(2.2, 0, -1.2); ramp.rotation.y = -.4;
  const rp = box(1.1, .06, 2, std(0xffffff, .7, { map: T.wood }), ramp, .015); rp.position.set(0, .32, 0); rp.rotation.x = .32;
  box(1.1, .6, .08, std(0xffffff, .7, { map: T.wood }), ramp, .015).position.set(0, .3, -.95);
  const tire = tm(new THREE.TorusGeometry(.38, .16, 14, 28), std(0x1e1e20, .9), g, .04); tire.rotation.x = Math.PI / 2; tire.position.set(-3.6, .16, -2.4);
  const tire2 = tire.clone(); g.add(tire2); tire2.position.set(-3.2, .16, -1.6);
  const flag = new THREE.Group(); g.add(flag); flag.position.set(-3.2, 0, 3.8); cyl(.025, .025, 1.6, metal(0xcfcfcf), flag, .25, 8).position.y = .8;
  Y.flagCloth = card(.6, .4, canvasTex(256, 170, gg => { for (let r = 0; r < 4; r++) for (let c = 0; c < 6; c++) { gg.fillStyle = (r + c) % 2 ? '#111' : '#fff'; gg.fillRect(c * 43, r * 43, 43, 43); } }), flag); Y.flagCloth.position.set(.3, 1.4, 0); Y.flagCloth.material.side = THREE.DoubleSide;
  const sg = sign(g, 1.3, .9, (gg, w, h) => { gg.fillStyle = '#fff8e8'; rrect(gg, 6, 6, w - 12, h - 12, 20); gg.fill(); gg.lineWidth = 10; gg.strokeStyle = '#15100d'; gg.stroke(); txt(gg, 'OBSTACLE', w / 2, h * .3, 78, '#d8402e'); txt(gg, 'COURSE', w / 2, h * .55, 78, '#d8402e'); txt(gg, '(KEEP OUT)', w / 2, h * .8, 46, '#15100d', 800); });
  sg.position.set(-5.9, 1.3, 3.2); sg.rotation.y = .35; cyl(.04, .04, 1.4, std(0x8a5a3a), g, .2, 8).position.set(-5.9, .55, 3.15);
}

// ---- police car (lives in the yard set, on the street)
export const car = new THREE.Group(); yard.add(car);
{
  const blk = std(0x111317, .35, { metalness: .3 }), wht = std(0xf6f7f8, .3, { metalness: .2 }), glass = std(0x1d2a3a, .05, { metalness: .5 });
  rbox(1.9, .55, 4.6, .18, blk, car, .02).position.y = .62;                 // lower body
  rbox(1.92, .38, 2.2, .1, wht, car, .015).position.set(0, .78, -.1);       // white doors band
  rbox(1.6, .62, 2.3, .22, blk, car, .02).position.set(0, 1.18, -.35);      // cabin
  for (const s of [-1, 1]) { const w = rbox(.04, .42, 1.9, .08, glass, car); w.position.set(s * .8, 1.2, -.35); }
  const ws = rbox(1.4, .5, .05, .08, glass, car); ws.position.set(0, 1.18, .82); ws.rotation.x = -.55;
  const rw = rbox(1.4, .45, .05, .08, glass, car); rw.position.set(0, 1.18, -1.52); rw.rotation.x = .5;
  const door = sign(car, 1.6, .36, (gg, w, h) => { txt(gg, 'POLICE', w / 2, h / 2 + 4, 150, '#1b2a4a'); });
  door.position.set(.97, .8, -.1); door.rotation.y = Math.PI / 2;
  const door2 = door.clone(); car.add(door2); door2.position.set(-.97, .8, -.1); door2.rotation.y = -Math.PI / 2;
  for (const [x, z] of [[.95, 1.45], [-.95, 1.45], [.95, -1.45], [-.95, -1.45]]) { const w = cyl(.36, .36, .26, std(0x111111, .8), car, .05, 24); w.rotation.z = Math.PI / 2; w.position.set(x, .36, z); const hc = cyl(.2, .2, .27, metal(0xc8ccd2, .3), car, 0, 16); hc.rotation.z = Math.PI / 2; hc.position.set(x, .36, z); }
  for (const s of [-1, 1]) { const hl = rbox(.36, .16, .05, .05, emis(0xfff6d8, 2), car, .01); hl.position.set(s * .6, .72, 2.31); const tl = rbox(.36, .14, .05, .05, emis(0xff2a2a, 1.4), car, .01); tl.position.set(s * .6, .72, -2.31); }
  rbox(1.95, .14, .2, .06, std(0x333333, .5), car, .01).position.set(0, .45, 2.32);
  rbox(1.95, .14, .2, .06, std(0x333333, .5), car, .01).position.set(0, .45, -2.32);
  // light bar
  rbox(1.3, .08, .34, .04, std(0x222222, .5), car, .01).position.set(0, 1.53, -.3);
  car.userData.red = []; car.userData.blue = [];
  for (let i = 0; i < 4; i++) { const red = i < 2; const l = rbox(.28, .14, .3, .06, emis(red ? 0xff2020 : 0x2050ff, 1), car, .01); l.position.set(-.48 + i * .32, 1.63, -.3); (red ? car.userData.red : car.userData.blue).push(l); }
  car.userData.rl = new THREE.PointLight(0xff2a2a, 0, 9, 1.5); car.userData.rl.position.set(-.4, 2, -.3); car.add(car.userData.rl);
  car.userData.bl = new THREE.PointLight(0x2a5aff, 0, 9, 1.5); car.userData.bl.position.set(.4, 2, -.3); car.add(car.userData.bl);
  car.userData.rg = glow(car, 0xff3030, 1.6, 0); car.userData.rg.position.set(-.35, 1.65, -.3);
  car.userData.bg = glow(car, 0x3060ff, 1.6, 0); car.userData.bg.position.set(.35, 1.65, -.3);
}
export function carLights(t, on = 1) {
  const ph = (t * 3.2) % 1, r = ph < .5 ? 1 : 0, b = 1 - r, fl = .7 + .3 * Math.sin(t * 50);
  car.userData.red.forEach(m => m.material.emissiveIntensity = on * (r ? 3.5 * fl : .25));
  car.userData.blue.forEach(m => m.material.emissiveIntensity = on * (b ? 3.5 * fl : .25));
  car.userData.rl.intensity = on * r * 14; car.userData.bl.intensity = on * b * 14;
  car.userData.rg.material.opacity = on * r * .9; car.userData.bg.material.opacity = on * b * .9;
}

// ================================================================== CAR INTERIOR (x=40)
export const carin = mkSet('carin', new THREE.Color(0x9ec9f0));
SETS.carin.env = .45;
export const CI = {};
{
  const g = carin; g.position.set(40, 0, 0);
  g.add(new THREE.HemisphereLight(0xdbeaff, 0x3a3a40, 1.4));
  const key = sunLight(g, 0xfff3e0, 1.6, [3, 4, 3], [0, .8, -1], 4, 1024);
  const vinyl = std(0x2b2e33, .45), trim = std(0x3a3d44, .8);
  box(3, .1, 4, std(0x26282c, .95), g).position.set(0, .05, -.5);                         // floor
  box(3, .1, 4, std(0x4a4d54, .9), g).position.set(0, 2.05, -.5);                          // roof liner
  const seat = rbox(2.1, .3, .75, .12, vinyl, g, .02); seat.position.set(0, .55, -1.05);
  const backr = rbox(2.1, 1.05, .25, .12, vinyl, g, .02); backr.position.set(0, 1.05, -1.48); backr.rotation.x = -.12;
  for (let i = -1; i <= 1; i++) box(.02, .9, .02, std(0x1a1c20, .5), g).position.set(i * .7, 1.05, -1.33);
  // side doors + windows (scenery planes scroll behind)
  for (const s of [-1, 1]) {
    box(.1, 1.0, 3.4, trim, g, .01).position.set(s * 1.1, .6, -.5);
    box(.1, .3, 3.4, trim, g, .01).position.set(s * 1.1, 1.95, -.5);
    for (const z of [-2.1, 1.1]) box(.1, .9, .3, trim, g, .01).position.set(s * 1.1, 1.5, z);
  }
  box(2.3, .4, .1, trim, g, .01).position.set(0, 1.85, -1.75); box(2.3, .35, .1, trim, g, .01).position.set(0, .3, -1.75);
  const scen = canvasTex(2048, 512, gg => { const gr = gg.createLinearGradient(0, 0, 0, 512); gr.addColorStop(0, '#6eb2ef'); gr.addColorStop(.6, '#cfe6fa'); gg.fillStyle = gr; gg.fillRect(0, 0, 2048, 512);
    for (let i = 0; i < 18; i++) { const x = i * 120 + rnd(i) * 40; const hgt = 120 + rnd(i * 3) * 130; gg.fillStyle = ['#e8d3b0', '#c4d9e8', '#e3bcbc', '#d0e3bf', '#f0e6c8'][i % 5]; gg.fillRect(x, 512 - hgt - 60, 100, hgt); gg.fillStyle = '#6a4b45'; gg.beginPath(); gg.moveTo(x - 10, 512 - hgt - 60); gg.lineTo(x + 50, 512 - hgt - 110); gg.lineTo(x + 110, 512 - hgt - 60); gg.fill(); gg.fillStyle = '#7fb0d8'; gg.fillRect(x + 20, 512 - hgt - 20, 24, 24); gg.fillRect(x + 58, 512 - hgt - 20, 24, 24); }
    for (let i = 0; i < 14; i++) { const x = i * 150 + 60; gg.fillStyle = '#4e9a3c'; gg.beginPath(); gg.arc(x, 360, 46, 0, 7); gg.arc(x + 30, 330, 40, 0, 7); gg.fill(); gg.fillStyle = '#6b4a2e'; gg.fillRect(x + 6, 380, 12, 70); }
    gg.fillStyle = '#5a5c62'; gg.fillRect(0, 452, 2048, 60); });
  scen.wrapS = THREE.RepeatWrapping;
  CI.scen = scen;
  for (const s of [-1, 1]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(9, 2.2), new THREE.MeshBasicMaterial({ map: scen, toneMapped: false })); p.position.set(s * 2.2, 1.3, -.5); p.rotation.y = -s * Math.PI / 2; g.add(p); }
  const rearP = new THREE.Mesh(new THREE.PlaneGeometry(4, 1.6), new THREE.MeshBasicMaterial({ map: canvasTex(512, 256, gg => { const gr = gg.createLinearGradient(0, 0, 0, 256); gr.addColorStop(0, '#7ab8f0'); gr.addColorStop(1, '#d9edfb'); gg.fillStyle = gr; gg.fillRect(0, 0, 512, 256); gg.fillStyle = '#5a5c62'; gg.beginPath(); gg.moveTo(0, 256); gg.lineTo(230, 150); gg.lineTo(282, 150); gg.lineTo(512, 256); gg.fill(); gg.fillStyle = '#4e9a3c'; gg.fillRect(0, 140, 512, 18); }), toneMapped: false })); rearP.position.set(0, 1.4, -2.6); g.add(rearP);
  const rg = new THREE.Mesh(new THREE.PlaneGeometry(2, .7), std(0x9fc0e0, .05, { transparent: true, opacity: .15 })); rg.position.set(0, 1.45, -1.72); g.add(rg);
  // cage partition between camera and him
  const cage = new THREE.Group(); g.add(cage); cage.position.set(0, 0, .45); const cm = metal(0x8a9098, .35);
  for (let i = 0; i <= 14; i++) { const b = cyl(.008, .008, 1.25, cm, cage, .6, 6); b.position.set(-1.05 + i * .15, 1.38, 0); }
  for (let i = 0; i <= 8; i++) { const b = cyl(.008, .008, 2.1, cm, cage, .6, 6); b.rotation.z = Math.PI / 2; b.position.set(0, .78 + i * .15, 0); }
  box(2.2, .06, .06, cm, cage, .01).position.set(0, .76, 0); box(2.2, .06, .06, cm, cage, .01).position.set(0, 2.0, 0);
  box(2.2, .76, .12, std(0x2d3036, .6), cage, .01).position.set(0, .38, 0);
  CI.flick = new THREE.PointLight(0xff2a2a, 0, 5, 1.5); CI.flick.position.set(0, 1.9, -1.6); g.add(CI.flick);
  // seatbelt
  const belt = box(.06, 1.1, .02, std(0x1a1a1a, .6), g); belt.position.set(.5, 1.1, -1.25); belt.rotation.z = .6;
}

// ================================================================== CELL (x=80)
export const cell = mkSet('cell', new THREE.Color(0x1a1d22));
SETS.cell.env = .38;
export const CE = {};
{
  const g = cell; g.position.set(80, 0, 0);
  g.add(new THREE.HemisphereLight(0xd8e4ff, 0x4a4438, .55));
  CE.sun = new THREE.SpotLight(0xffe2b0, 60, 14, .32, .6, 1.4); CE.sun.position.set(-1.2, 3.6, -6.2); CE.sun.target.position.set(.4, 0, -1.4); CE.sun.castShadow = true; CE.sun.shadow.mapSize.set(1024, 1024); CE.sun.shadow.bias = -.0005; g.add(CE.sun); g.add(CE.sun.target);
  CE.lamp = new THREE.PointLight(0xffd7a0, 9, 9, 1.3); CE.lamp.position.set(0, 3.1, -2); CE.lamp.castShadow = true; CE.lamp.shadow.mapSize.set(1024, 1024); CE.lamp.shadow.bias = -.002; g.add(CE.lamp);
  const hallL = new THREE.PointLight(0xfff2dc, 7, 8, 1.3); hallL.position.set(0, 3, 1.8); g.add(hallL);
  const wallM = std(0xffffff, .9, { map: T.cellWall }), floorM = std(0xffffff, .75, { map: T.concrete });
  box(14, .2, 10, floorM, g).position.set(0, -.1, -.5);
  box(4.6, 3.8, .3, wallM, g).position.set(0, 1.9, -4.65);
  // back wall window hole handled by a framed dark-sky panel
  box(.3, 3.8, 4.8, wallM, g).position.set(-2.35, 1.9, -2.25); box(.3, 3.8, 4.8, wallM, g).position.set(2.35, 1.9, -2.25);
  box(4.8, .2, 4.8, std(0xd8d4c8, .9, { map: T.concrete }), g).position.set(0, 3.85, -2.25);
  // corridor outside
  box(16, 3.8, .3, std(0xffffff, .9, { map: T.hallWall }), g).position.set(0, 1.9, 3.2);
  box(16, .2, 3.4, std(0xe0ddd4, .9, { map: T.ceil }), g).position.set(0, 3.85, 1.5);
  for (const s of [-1, 1]) box(5.4, 3.8, .3, std(0xffffff, .9, { map: T.cellWall }), g).position.set(s * 5.05, 1.9, 0);
  fluoro(g, 0, 3.72, 1.6, 1.6, Math.PI / 2);
  // window with bars + light shaft
  const win = new THREE.Group(); g.add(win); win.position.set(-1.1, 2.95, -4.48);
  rbox(1.1, .75, .1, .03, std(0x515861, .5), win, .02);
  card(.9, .55, canvasTex(256, 160, gg => { const gr = gg.createLinearGradient(0, 0, 0, 160); gr.addColorStop(0, '#8fd0ff'); gr.addColorStop(1, '#fff6dc'); gg.fillStyle = gr; gg.fillRect(0, 0, 256, 160); gg.fillStyle = 'rgba(255,255,255,.9)'; gg.beginPath(); gg.arc(70, 60, 26, 0, 7); gg.arc(100, 50, 30, 0, 7); gg.arc(130, 62, 24, 0, 7); gg.fill(); }), win, { basic: true, glow: true }).position.z = .06;
  for (let i = 0; i < 5; i++) cyl(.018, .018, .6, metal(0x3a3f46), win, .4, 8).position.set(-.36 + i * .18, 0, .09);
  CE.shaft = beam(g, 0xffe6b8, 4.6, .35, 1.0, .22); CE.shaft.position.set(-.55, 1.6, -2.9); CE.shaft.rotation.x = .62; CE.shaft.rotation.z = -.18;
  const patch = new THREE.Mesh(new THREE.PlaneGeometry(1.3, .9), additive(glowTex, 0xffd890, .45)); patch.rotation.x = -Math.PI / 2; patch.position.set(.1, .015, -1.2); g.add(patch);
  // front bars + sliding door
  bars(g, -2.2, .35, 0, 3.7);
  bars(g, 1.75, 2.2, 0, 3.7);
  CE.door = bars(g, .35, 1.75, .12, 3.6);
  CE.door.userData.x0 = 0;
  box(4.4, .25, .3, metal(0x4b5158, .45), g, .015).position.set(0, 3.68, .05);
  // bunk, toilet, sink, mirror
  bunk(g, -1.75, -2.55, 2.1, false, 0);
  toilet(g, 1.6, -4.15, 0);
  const sink = new THREE.Group(); g.add(sink); sink.position.set(.55, .85, -4.3);
  rbox(.55, .18, .4, .08, metal(0xc3c8ce, .25), sink, .015); cyl(.02, .02, .16, metal(0xd0d4d8), sink, .3, 8).position.set(0, .16, -.12);
  const mirror = new THREE.Group(); g.add(mirror); mirror.position.set(.55, 1.72, -4.47); CE.mirror = mirror;
  rbox(.62, .78, .05, .03, metal(0x9aa0a8, .3), mirror, .015);
  const crack = canvasTex(512, 640, gg => { const gr = gg.createLinearGradient(0, 0, 512, 640); gr.addColorStop(0, '#d9e6ee'); gr.addColorStop(.5, '#8a9cab'); gr.addColorStop(1, '#5a6a78'); gg.fillStyle = gr; gg.fillRect(0, 0, 512, 640); gg.fillStyle = 'rgba(255,255,255,.4)'; gg.beginPath(); gg.moveTo(60, 0); gg.lineTo(170, 0); gg.lineTo(30, 640); gg.lineTo(-80, 640); gg.fill(); gg.strokeStyle = '#2a2f36'; gg.lineWidth = 4; const c = [330, 250]; for (let i = 0; i < 11; i++) { const a = i / 11 * Math.PI * 2 + rnd(i) * .4; gg.beginPath(); gg.moveTo(c[0], c[1]); let x = c[0], y = c[1]; for (let k = 0; k < 5; k++) { x += Math.cos(a + (rnd(i * 9 + k) - .5) * .8) * 70; y += Math.sin(a + (rnd(i * 7 + k) - .5) * .8) * 70; gg.lineTo(x, y); } gg.stroke(); } gg.beginPath(); gg.arc(c[0], c[1], 40, 0, 7); gg.arc(c[0], c[1], 90, .3, 2.5); gg.stroke(); });
  card(.54, .7, crack, mirror, { rough: .05 }).position.z = .03;
  // shelf, books, cup, roll of toilet paper
  const shelf = new THREE.Group(); g.add(shelf); shelf.position.set(2.15, 1.55, -2.6); shelf.rotation.y = -Math.PI / 2;
  box(1.1, .05, .3, std(0xffffff, .7, { map: T.wood }), shelf, .012);
  for (let i = 0; i < 5; i++) { const b = box(.08, .26 + rnd(i) * .08, .2, std([0xc0392b, 0x2f6fb0, 0xe0b030, 0x3a9a5a, 0x8a4ab0][i], .8), shelf, .01); b.position.set(-.45 + i * .09, .16, 0); if (i === 4) b.rotation.z = -.3; }
  const cup = cyl(.06, .05, .13, std(0xf2f2f2, .4), shelf, .12, 16); cup.position.set(.2, .09, 0);
  const tp = cyl(.08, .08, .12, std(0xffffff, .9), shelf, .1, 16); tp.position.set(.4, .09, 0);
  // wall art: tally marks, poster, cone drawing, calendar
  const wallR = (w, h, draw, z, y) => poster(g, w, h, draw, 2.19, y, z, -Math.PI / 2);
  wallR(1.1, .55, (gg, w, h) => { gg.strokeStyle = 'rgba(30,30,30,.85)'; gg.lineWidth = 7; gg.lineCap = 'round'; for (let k = 0; k < 4; k++) { const x0 = 30 + k * 120; for (let i = 0; i < 4; i++) { gg.beginPath(); gg.moveTo(x0 + i * 20, 40); gg.lineTo(x0 + i * 20 + 4, 200); gg.stroke(); } gg.beginPath(); gg.moveTo(x0 - 10, 170); gg.lineTo(x0 + 80, 70); gg.stroke(); } }, -1.3, 2.4).material.transparent = true;
  wallR(.7, .95, (gg, w, h) => { gg.fillStyle = '#fbf3df'; gg.fillRect(0, 0, w, h); gg.fillStyle = '#8fc6e8'; gg.fillRect(20, 20, w - 40, h * .62); gg.strokeStyle = '#6b4a2e'; gg.lineWidth = 10; gg.beginPath(); gg.moveTo(20, 80); gg.lineTo(w - 20, 80); gg.stroke(); gg.fillStyle = '#f2a04a'; gg.beginPath(); gg.arc(w / 2, 170, 60, 0, 7); gg.fill(); gg.fillStyle = '#15100d'; gg.beginPath(); gg.arc(w / 2 - 22, 160, 8, 0, 7); gg.arc(w / 2 + 22, 160, 8, 0, 7); gg.fill(); gg.fillStyle = '#f2a04a'; gg.fillRect(w / 2 - 40, 84, 16, 50); gg.fillRect(w / 2 + 24, 84, 16, 50); txt(gg, 'HANG IN', w / 2, h * .76, 64, '#15100d'); txt(gg, 'THERE', w / 2, h * .88, 64, '#15100d'); }, -3.4, 2.0);
  poster(g, .5, .5, (gg, w, h) => { gg.fillStyle = '#fffdf6'; gg.fillRect(0, 0, w, h); for (let i = 0; i < 6; i++) { gg.strokeStyle = '#9ab8d8'; gg.lineWidth = 3; gg.beginPath(); gg.moveTo(0, 60 + i * 70); gg.lineTo(w, 60 + i * 70); gg.stroke(); } drawCone2D(gg, w / 2, h / 2 + 20, 3.2); gg.strokeStyle = '#d83a3a'; gg.lineWidth = 12; gg.beginPath(); for (let i = 0; i < 40; i++) { const a = i / 40 * Math.PI * 2; const r = 200 + Math.sin(i * 3) * 6; gg.lineTo(w / 2 + Math.cos(a) * r * .9, h / 2 + 10 + Math.sin(a) * r); } gg.stroke(); txt(gg, 'miss u', w / 2, h - 50, 60, '#d83a3a', 800); }, -2.19, 1.25, -1.4, Math.PI / 2, .05);
  poster(g, .55, .7, (gg, w, h) => { gg.fillStyle = '#fff'; gg.fillRect(0, 0, w, h); gg.fillStyle = '#d83a3a'; gg.fillRect(0, 0, w, 90); txt(gg, 'JUNE', w / 2, 48, 60, '#fff'); gg.strokeStyle = '#bbb'; gg.lineWidth = 2; for (let r = 0; r < 5; r++) for (let c = 0; c < 7; c++) { gg.strokeRect(10 + c * 70, 110 + r * 76, 70, 76); if (r * 7 + c < 23) { gg.strokeStyle = '#d83a3a'; gg.lineWidth = 6; gg.beginPath(); gg.moveTo(20 + c * 70, 120 + r * 76); gg.lineTo(70 + c * 70, 176 + r * 76); gg.moveTo(70 + c * 70, 120 + r * 76); gg.lineTo(20 + c * 70, 176 + r * 76); gg.stroke(); gg.strokeStyle = '#bbb'; gg.lineWidth = 2; } } }, -2.19, 2.4, -3.3, Math.PI / 2, -.04);
  // corridor poster & sign
  poster(g, 1.0, .7, (gg, w, h) => { gg.fillStyle = '#2f6fb0'; gg.fillRect(0, 0, w, h); txt(gg, 'LIGHTS OUT', w / 2, h * .38, 70, '#fff'); txt(gg, '10:00 PM', w / 2, h * .66, 90, '#ffe14d'); }, -2.6, 2.2, 3.04, Math.PI);
  sign(g, 1, .32, (gg, w, h) => { gg.fillStyle = '#20252c'; rrect(gg, 0, 0, w, h, 20); gg.fill(); txt(gg, 'CELL 112', w / 2, h / 2 + 4, 110, '#ffffff'); }).position.set(1.1, 3.35, .25);
  // caged ceiling lamp
  const lp = new THREE.Group(); g.add(lp); lp.position.set(0, 3.7, -2);
  sph(.16, emis(0xffe2b0, 3), lp, .1, 16).scale.set(1, .6, 1); for (let i = 0; i < 6; i++) { const r = tm(new THREE.TorusGeometry(.19, .01, 6, 16, Math.PI), metal(0x444), lp, 0); r.rotation.set(0, i * Math.PI / 6, Math.PI); }
  glow(lp, 0xffd090, 1.4, .5).position.y = -.05;
  // drain + small rug + slippers
  const dr = cyl(.1, .1, .01, metal(0x50555c), g, 0, 16); dr.position.set(.9, .006, -2.6);
  const rug = rbox(1.1, .02, .7, .05, std(0x7a4a3a, .95), g); rug.position.set(-.6, .01, -2.4);
  // ---- extra lived-in detail
  const pipeM = metal(0x8a9098, .45), rustM = std(0x9a6a4a, .8);
  // ceiling pipes along the back wall + a vertical drop in the corner
  for (const [y, r, z] of [[3.55, .07, -4.38], [3.38, .045, -4.42]]) { const p = cyl(r, r, 4.4, pipeM, g, .25, 14); p.rotation.z = Math.PI / 2; p.position.set(0, y, z); }
  for (const x of [-1.6, -.2, 1.2]) { const c = tm(new THREE.TorusGeometry(.085, .014, 6, 14), metal(0x555b62), g, .2); c.position.set(x, 3.55, -4.38); c.rotation.y = Math.PI / 2; }
  const vp = cyl(.06, .06, 3.6, pipeM, g, .25, 14); vp.position.set(2.08, 1.8, -4.38);
  for (const y of [.8, 2.0, 3.1]) box(.16, .05, .16, metal(0x555b62), g, .01).position.set(2.08, y, -4.38);
  const valve = tm(new THREE.TorusGeometry(.09, .018, 6, 16), std(0xc0392b, .5), g, .2); valve.position.set(1.96, 1.2, -4.38); valve.rotation.y = Math.PI / 2;
  // vent grille high on the back wall
  const vent = new THREE.Group(); g.add(vent); vent.position.set(1.0, 3.05, -4.48);
  rbox(.6, .36, .04, .02, metal(0x9aa0a8, .5), vent, .012); for (let i = 0; i < 5; i++) box(.52, .025, .03, metal(0x40454c), vent).position.set(0, -.12 + i * .06, .025);
  // water stains on the ceiling/walls
  const stainTex = canvasTex(256, 256, gg => { const rg = gg.createRadialGradient(128, 128, 20, 128, 128, 126); rg.addColorStop(0, 'rgba(120,95,55,.0)'); rg.addColorStop(.75, 'rgba(120,95,55,.22)'); rg.addColorStop(.9, 'rgba(110,85,50,.35)'); rg.addColorStop(1, 'rgba(110,85,50,0)'); gg.fillStyle = rg; gg.beginPath(); gg.ellipse(128, 128, 126, 96, .3, 0, 7); gg.fill(); });
  for (const [x, y, z, ry, s] of [[-1.2, 3.74, -3.4, 0, 1.0], [1.4, 3.74, -1.2, 0, .7]]) { const st = card(1.1 * s, .9 * s, stainTex, g, { transparent: true }); st.position.set(x, y, z); st.rotation.x = Math.PI / 2; }
  { const st = card(.8, 1.3, stainTex, g, { transparent: true }); st.position.set(-2.19, 2.9, -4.0); st.rotation.y = Math.PI / 2; }
  // left wall above the bunk: scribbles + photos
  const wallL = (w, h, draw, z, y, rz = 0) => poster(g, w, h, draw, -2.19, y, z, Math.PI / 2, rz);
  const scrib = sign(g, 1.9, 1.0, (gg, w, h) => {
    gg.scale(w / 1024, w / 1024);
    gg.strokeStyle = 'rgba(40,40,46,.7)'; gg.fillStyle = 'rgba(40,40,46,.7)'; gg.lineWidth = 5; gg.lineCap = 'round';
    gg.font = '700 44px Poppins'; gg.save(); gg.translate(60, 90); gg.rotate(-.08); gg.fillText('I WAS HERE', 0, 0); gg.restore();
    gg.font = '700 34px Poppins'; gg.save(); gg.translate(560, 70); gg.rotate(.1); gg.fillText('day 3', 0, 0); gg.restore();
    gg.save(); gg.translate(700, 330); gg.rotate(-.05); gg.fillText('cones > jail', 0, 0); gg.restore();
    gg.beginPath(); gg.arc(190, 260, 46, 0, 7); gg.stroke(); for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2; gg.beginPath(); gg.moveTo(190 + Math.cos(a) * 60, 260 + Math.sin(a) * 60); gg.lineTo(190 + Math.cos(a) * 85, 260 + Math.sin(a) * 85); gg.stroke(); }
    gg.beginPath(); gg.moveTo(400, 300); gg.bezierCurveTo(370, 250, 320, 290, 400, 350); gg.bezierCurveTo(480, 290, 430, 250, 400, 300); gg.stroke();
    gg.strokeStyle = 'rgba(200,80,40,.75)'; drawCone2D(gg, 610, 230, 1.2);
    gg.strokeStyle = 'rgba(40,40,46,.6)'; gg.beginPath(); gg.moveTo(840, 140); for (let i = 0; i < 6; i++) gg.lineTo(860 + i * 22, 140 + (i % 2 ? 30 : 0)); gg.stroke();
  }, { transparent: true }); scrib.position.set(-2.19, 2.25, -2.3); scrib.rotation.y = Math.PI / 2;
  wallL(.32, .4, (gg, w, h) => { gg.fillStyle = '#fff'; gg.fillRect(0, 0, w, h); gg.fillStyle = '#8fd0ff'; gg.fillRect(16, 16, w - 32, h * .62); gg.fillStyle = '#5ab04a'; gg.fillRect(16, h * .5, w - 32, h * .16); drawCone2D(gg, w * .35, h * .48, 1.1); drawCone2D(gg, w * .62, h * .5, .9); gg.font = '700 26px Poppins'; gg.fillStyle = '#333'; gg.textAlign = 'center'; gg.fillText('the course', w / 2, h * .86); }, -3.2, 1.45, .08);
  wallL(.3, .36, (gg, w, h) => { gg.fillStyle = '#fff'; gg.fillRect(0, 0, w, h); gg.fillStyle = '#ffd7a8'; gg.fillRect(16, 16, w - 32, h * .65); gg.fillStyle = '#f4f5f8'; gg.strokeStyle = '#15100d'; gg.lineWidth = 5; for (const [x, r] of [[.38, 34], [.64, 26]]) { gg.beginPath(); gg.arc(w * x, h * .38, r, 0, 7); gg.fill(); gg.stroke(); } gg.font = '700 26px Poppins'; gg.fillStyle = '#333'; gg.textAlign = 'center'; gg.fillText('mom ♥', w / 2, h * .88); }, -1.4, 1.5, -.1);
  // under-bunk box + sneakers, folded clothes + towel
  const crate = rbox(.55, .22, .4, .03, std(0x6b8a5a, .8), g, .012); crate.position.set(-1.6, .11, -2.1);
  for (let i = 0; i < 3; i++) { const b = box(.08, .16, .3, std([0xe0d4b0, 0xd84a4a, 0x3a6ab0][i], .8), g, .008); b.position.set(-1.72 + i * .1, .27, -2.1); }
  const fold = new THREE.Group(); g.add(fold); fold.position.set(-1.75, .73, -1.75);
  for (let i = 0; i < 3; i++) { const c = rbox(.42, .07, .32, .03, std(i % 2 ? 0xf2f2f2 : 0x2a2a2e, .9), fold, .01); c.position.y = i * .075; c.rotation.y = (rnd(i) - .5) * .2; }
  const hook = cyl(.015, .015, .12, metal(0x888), g, .3, 6); hook.rotation.x = Math.PI / 2; hook.position.set(1.05, 1.5, -4.43);
  const towel = rbox(.34, .55, .03, .02, std(0x4aa3b8, .95), g, .01); towel.position.set(1.05, 1.2, -4.4); towel.rotation.z = .04;
  for (let i = 0; i < 3; i++) box(.34, .03, .035, std(0xffffff, .9), towel).position.set(0, -.18 + i * .04, 0);
  // small desk + stool with "the plan"
  const desk = new THREE.Group(); g.add(desk); desk.position.set(1.72, 0, -1.25); desk.rotation.y = -Math.PI / 2;
  rbox(1.0, .06, .5, .02, std(0xffffff, .7, { map: T.wood }), desk, .012).position.y = .78;
  for (const [x, z] of [[-.45, -.2], [.45, -.2], [-.45, .2], [.45, .2]]) cyl(.025, .025, .78, metal(0x555b62), desk, .25, 8).position.set(x, .39, z);
  const plan = card(.36, .26, canvasTex(360, 260, gg => { gg.fillStyle = '#fbf6e8'; gg.fillRect(0, 0, 360, 260); gg.strokeStyle = '#9ab8d8'; gg.lineWidth = 2; for (let i = 1; i < 8; i++) { gg.beginPath(); gg.moveTo(0, i * 32); gg.lineTo(360, i * 32); gg.stroke(); } gg.fillStyle = '#2a2a7a'; gg.font = '700 34px Poppins'; gg.fillText('PLAN:', 20, 50); gg.font = '700 26px Poppins'; gg.fillText('1. ???', 30, 110); gg.fillText('2. escape', 30, 160); gg.fillText('3. more cones', 30, 210); }), desk); plan.rotation.x = -Math.PI / 2; plan.position.set(-.15, .815, .02); plan.rotation.z = .15;
  const pencil = cyl(.008, .008, .2, std(0xf0c419, .6), desk, .2, 6); pencil.rotation.set(0, 0, Math.PI / 2 - .3); pencil.position.set(.12, .82, .05);
  const mug = cyl(.05, .045, .11, std(0xb0b8c0, .3, { metalness: .6 }), desk, .1, 14); mug.position.set(.32, .87, -.1);
  const stool = new THREE.Group(); g.add(stool); stool.position.set(1.25, 0, -1.25);
  cyl(.2, .2, .05, std(0xffffff, .7, { map: T.wood }), stool, .04, 20).position.y = .5; for (let i = 0; i < 3; i++) { const l = cyl(.02, .02, .5, metal(0x555b62), stool, .3, 6); const a = i / 3 * Math.PI * 2; l.position.set(Math.cos(a) * .13, .25, Math.sin(a) * .13); }
  // corridor: alarm bell, wall phone, rules board, mop bucket, pipes
  const bell = new THREE.Group(); g.add(bell); bell.position.set(2.6, 3.0, 3.03);
  cyl(.14, .14, .08, std(0xd82a2a, .35), bell, .06, 20).rotation.x = Math.PI / 2; sph(.04, metal(0xdddddd), bell, .1).position.z = -.06;
  sign(g, 1.1, .9, (gg, w, h) => { gg.fillStyle = '#f4efe0'; rrect(gg, 0, 0, w, h, 14); gg.fill(); gg.fillStyle = '#1f3d5c'; gg.fillRect(0, 0, w, 90); txt(gg, 'INMATE RULES', w / 2, 48, 52, '#fff'); gg.font = '700 30px Poppins'; gg.fillStyle = '#333'; gg.textAlign = 'left'; ['1. No escaping', '2. No digging', '3. No disguises', '4. Be nice'].forEach((l, i) => gg.fillText(l, 30, 150 + i * 70)); }).position.set(-4.4, 2.0, 3.03);
  g.children[g.children.length - 1].rotation.y = Math.PI;
  const pipe2 = cyl(.06, .06, 16, pipeM, g, .25, 14); pipe2.rotation.z = Math.PI / 2; pipe2.position.set(0, 3.5, 3.0);
  const pipe3 = cyl(.04, .04, 16, rustM, g, .25, 12); pipe3.rotation.z = Math.PI / 2; pipe3.position.set(0, 3.32, 3.02);
  bucket(g, 3.6, 2.6);
  const cam2 = new THREE.Group(); g.add(cam2); cam2.position.set(-3.4, 3.4, 2.95);
  rbox(.3, .14, .14, .03, std(0xeeeeee, .5), cam2, .01).position.z = -.12; box(.05, .05, .1, std(0x333), cam2).position.z = -.02;
  sph(.025, emis(0xff2020, 3), cam2, 0, 8).position.set(.1, .03, -.2);
}

// ================================================================== HALLWAY (x=120, runs toward -z)
export const hall = mkSet('hall', new THREE.Color(0x15181d));
SETS.hall.env = .42;
export const HA = { X: 120 };
export const cellZ = k => 2 - 5 * k;    // centre z of cell 20k
{
  const g = hall; g.position.set(120, 0, 0);
  g.add(new THREE.HemisphereLight(0xe6eeff, 0x4a4438, .6));
  const floorM = std(0xffffff, .28, { map: T.tile('#d3d1ca', '#bfc4c2', [2, 16]) });
  const fl = box(6, .2, 50, floorM, g); fl.position.set(0, -.1, -20);
  const ceilM = std(0xffffff, .95, { map: T.ceil }); box(6, .2, 50, ceilM, g).position.set(0, 3.9, -20);
  // right wall (x=+3)
  const rw = box(.3, 4, 50, std(0xffffff, .9, { map: T.block('#ece6d4', '#5d7f99', .5, [12, 1]) }), g); rw.position.set(3.15, 2, -20);
  box(.06, .12, 50, std(0xf0c419, .6), g).position.set(2.98, 1.62, -20);
  // left side: cell fronts with pillars; dark cell interiors
  const pillM = std(0xffffff, .9, { map: T.block('#ece6d4', '#5d7f99', .5, [1, 1]) });
  HA.doors = {};
  for (let k = 0; k <= 9; k++) {
    const zc = cellZ(k);
    const p = box(.5, 4, 1.0, pillM, g); p.position.set(-3.0, 2, zc + 2.5);
    if (k === 0) continue;
    bars(g, zc - 2, zc - .6, -3.05, 3.7, .17, .022, 'z');
    bars(g, zc + .8, zc + 2, -3.05, 3.7, .17, .022, 'z');
    const d = bars(g, zc - .6, zc + .8, -2.9, 3.6, .17, .022, 'z'); HA.doors[200 + k] = d;
    box(.3, .25, 4.0, metal(0x4b5158, .45), g, .012).position.set(-3.05, 3.68, zc);
    const n = sign(g, .9, .3, (gg, w, h) => { gg.fillStyle = '#20252c'; rrect(gg, 0, 0, w, h, 18); gg.fill(); txt(gg, String(200 + k), w / 2, h / 2 + 4, 120, k === 4 ? '#ffe14d' : '#ffffff'); }); n.position.set(-2.88, 3.3, zc + .1); n.rotation.y = Math.PI / 2;
    // interiors
    const ib = new THREE.Group(); g.add(ib); ib.position.set(-3, 0, zc);
    box(.3, 4, 4.4, std(0xffffff, .9, { map: T.cellWall }), ib).position.set(-4.4, 2, 0);
    for (const s of [-1, 1]) box(4.4, 4, .3, std(0xffffff, .9, { map: T.cellWall }), ib).position.set(-2.2, 2, s * 2.25);
    box(4.6, .2, 4.4, std(0xffffff, .8, { map: T.concrete }), ib).position.set(-2.2, -.09, 0);
    box(4.6, .2, 4.4, std(0xcfccc2, .9), ib).position.set(-2.2, 3.85, 0);
    if (k !== 4) { bunk(ib, -3.7, -.9, 2.1, true, Math.PI / 2); toilet(ib, -3.9, 1.6, Math.PI / 2); }
  }
  // cell 204 interior (messy) + its light
  {
    const zc = cellZ(4); const ib = new THREE.Group(); g.add(ib); ib.position.set(-3, 0, zc); HA.c204 = ib;
    bunk(ib, -3.75, -1, 2.1, false, Math.PI / 2);
    toilet(ib, -3.9, 1.5, Math.PI / 2);
    const l = new THREE.PointLight(0xffe0b0, 8, 6, 1.3); l.position.set(-2, 3.2, 0); ib.add(l);
    // mess: toilet paper streamers, spilled tray, socks, crumpled paper, magazines
    const paperM = std(0xffffff, .9);
    for (let i = 0; i < 2; i++) { const pts = []; for (let k = 0; k < 8; k++) pts.push(new THREE.Vector3(-4.12 + i * .12 + Math.sin(k + i) * .05, k < 4 ? 3.2 - k * .7 : .03, -.4 + k * .3 + i * .25)); const tube = tm(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, .045, 4), paperM, ib, .08); tube.scale.y = 1; }
    for (let i = 0; i < 9; i++) { const c = sph(.09, paperM, ib, .1, 8); c.position.set(-1 - rnd(i) * 2.6, .07, -1.6 + rnd(i * 3) * 3.2); c.scale.set(1, .8, 1.1); }
    const tray = rbox(.5, .04, .36, .03, std(0x9aa3ad, .4), ib, .01); tray.position.set(-1.6, .03, .7); tray.rotation.set(.05, .6, .1);
    for (let i = 0; i < 5; i++) { const s = sph(.13 + rnd(i) * .06, std([0xc88a3a, 0x8bc34a, 0xd8b04a, 0xb84a2a, 0xf0e0a0][i], .5), ib, .06, 12); s.scale.y = .25; s.position.set(-1.3 - rnd(i * 5) * .9, .02, .3 + rnd(i * 7) * 1.1); }
    for (let i = 0; i < 3; i++) { const so = rbox(.32, .05, .12, .04, std(0xeeeeee, .9), ib, .01); so.position.set(-.7 - i * .7, .03, -1.4 + i * .5); so.rotation.y = i * 1.3; }
    for (let i = 0; i < 3; i++) { const mg = rbox(.4, .02, .3, .01, std([0xd84a4a, 0x2f8fd8, 0xffd23a][i], .5), ib); mg.position.set(-2.6 + i * .45, .02, 1.2 - i * .2); mg.rotation.y = i * .8; }
    poster(ib, .8, 1.0, (gg, w, h) => { gg.fillStyle = '#15100d'; gg.fillRect(0, 0, w, h); txt(gg, 'GYM', w / 2, h * .2, 110, '#ff6a1a'); txt(gg, 'IS MY', w / 2, h * .45, 90, '#fff'); txt(gg, 'THERAPY', w / 2, h * .7, 100, '#ff6a1a'); }, -4.24, 2.1, .9, Math.PI / 2, .04);
    const db = new THREE.Group(); ib.add(db); db.position.set(-1.2, .08, -1.1); cyl(.02, .02, .4, metal(0x555), db, .3, 8).rotation.z = Math.PI / 2; for (const s of [-1, 1]) cyl(.08, .08, .07, std(0x222), db, .1, 12).position.x = s * .17; db.children.forEach(c => { if (c.geometry.type === 'CylinderGeometry' && c.position.x) c.rotation.z = Math.PI / 2; });
  }
  // far end wall with exit door
  box(6, 4, .3, std(0xffffff, .9, { map: T.hallWall }), g).position.set(0, 2, -44.5);
  rbox(1.6, 2.6, .12, .04, std(0x6b7d8c, .45, { metalness: .4 }), g, .02).position.set(0, 1.3, -44.3);
  box(6, 4, .3, std(0xffffff, .9, { map: T.hallWall }), g).position.set(0, 2, 5);
  // right wall details
  const wall = (w, h, draw, z, y, opts) => { const s = sign(g, w, h, draw, opts); s.position.set(2.99, y, z); s.rotation.y = -Math.PI / 2; return s; };
  wall(2.6, .7, (gg, w, h) => { gg.fillStyle = '#1f3d5c'; rrect(gg, 0, 0, w, h, 24); gg.fill(); gg.strokeStyle = '#ffffff'; gg.lineWidth = 8; rrect(gg, 10, 10, w - 20, h - 20, 18); gg.stroke(); txt(gg, 'CELL BLOCK C', w / 2, h / 2 + 4, 120, '#ffffff'); }, 1.2, 2.9);
  // staff door (guard 1 comes from here)
  const sd = new THREE.Group(); g.add(sd); sd.position.set(2.98, 0, -6.5); sd.rotation.y = -Math.PI / 2; HA.staffDoor = sd;
  rbox(1.3, 2.6, .08, .04, std(0x9a5a3a, .5), sd, .02).position.y = 1.3;
  rbox(.5, .5, .04, .03, std(0x203040, .1), sd, .01).position.set(0, 1.85, .05);
  sph(.06, metal(0xd8d8d8, .3), sd, .15).position.set(.48, 1.2, .08);
  sign(sd, .7, .2, (gg, w, h) => { gg.fillStyle = '#fff'; rrect(gg, 0, 0, w, h, 10); gg.fill(); txt(gg, 'STAFF ONLY', w / 2, h / 2 + 2, 60, '#c0392b'); }).position.set(0, 2.35, .06);
  wall(.8, .6, (gg, w, h) => { gg.fillStyle = '#fff'; gg.fillRect(0, 0, w, h); gg.strokeStyle = '#d83a3a'; gg.lineWidth = 26; gg.beginPath(); gg.arc(w / 2, h / 2 - 20, 140, 0, 7); gg.stroke(); gg.beginPath(); gg.moveTo(w / 2 - 100, h / 2 + 80); gg.lineTo(w / 2 + 100, h / 2 - 120); gg.stroke(); gg.fillStyle = '#15100d'; gg.beginPath(); gg.arc(w / 2 - 10, h / 2 - 90, 22, 0, 7); gg.fill(); gg.lineWidth = 14; gg.strokeStyle = '#15100d'; gg.beginPath(); gg.moveTo(w / 2 - 14, h / 2 - 60); gg.lineTo(w / 2 + 6, h / 2); gg.lineTo(w / 2 - 40, h / 2 + 40); gg.moveTo(w / 2 + 6, h / 2); gg.lineTo(w / 2 + 40, h / 2 + 50); gg.moveTo(w / 2 - 50, h / 2 - 40); gg.lineTo(w / 2 + 40, h / 2 - 30); gg.stroke(); txt(gg, 'NO RUNNING', w / 2, h - 40, 60, '#15100d'); }, -2.6, 2.2);
  // bulletin board
  const bb = wall(2.0, 1.2, (gg, w, h) => { gg.fillStyle = '#b8875a'; gg.fillRect(0, 0, w, h); noise(gg, w, h, 2500, '#6a4a2a', .35, 3); gg.strokeStyle = '#6b4a2e'; gg.lineWidth = 26; gg.strokeRect(0, 0, w, h);
    const notes = [['#fffbe0', 'MENU', 'Mon: Mystery Loaf'], ['#e0f0ff', 'REC TIME', '2-3 PM'], ['#ffe0e0', 'NO', 'TUNNELS'], ['#e8ffe0', 'LOST', 'spoon x14'], ['#fff', 'CHESS', 'CLUB']];
    notes.forEach(([c, a, b], i) => { const x = 40 + (i % 3) * 320, y = 40 + Math.floor(i / 3) * 270; gg.save(); gg.translate(x + 130, y + 110); gg.rotate((rnd(i) - .5) * .15); gg.fillStyle = c; gg.fillRect(-120, -100, 250, 210); txt(gg, a, 5, -40, 54, '#15100d'); gg.font = '700 30px Poppins'; gg.fillText(b, 5, 30); gg.fillStyle = '#d83a3a'; gg.beginPath(); gg.arc(0, -88, 12, 0, 7); gg.fill(); gg.restore(); }); }, -10.5, 2.0);
  // extinguisher
  const ext = new THREE.Group(); g.add(ext); ext.position.set(2.82, .9, -14);
  cyl(.13, .13, .55, std(0xd82a2a, .35), ext, .06, 20); sph(.13, std(0xd82a2a, .35), ext, .06, 16).position.y = .27; cyl(.04, .05, .12, std(0x222), ext, .2, 8).position.y = .42;
  wall(.4, .2, (gg, w, h) => { gg.fillStyle = '#d82a2a'; gg.fillRect(0, 0, w, h); txt(gg, 'FIRE', w / 2, h / 2 + 3, 100, '#fff'); }, -14, 1.65);
  // clock
  const clk = new THREE.Group(); g.add(clk); clk.position.set(2.96, 2.85, -18); clk.rotation.y = -Math.PI / 2;
  cyl(.3, .3, .06, std(0x222222, .4), clk, .05, 32).rotation.x = Math.PI / 2;
  const cf = card(.52, .52, canvasTex(256, 256, gg => { gg.fillStyle = '#fbfbf6'; gg.beginPath(); gg.arc(128, 128, 126, 0, 7); gg.fill(); gg.fillStyle = '#15100d'; for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; gg.fillRect(128 + Math.cos(a) * 100 - 4, 128 + Math.sin(a) * 100 - 4, 8, 8); } gg.strokeStyle = '#15100d'; gg.lineWidth = 9; gg.lineCap = 'round'; gg.beginPath(); gg.moveTo(128, 128); gg.lineTo(128, 60); gg.moveTo(128, 128); gg.lineTo(180, 150); gg.stroke(); }), clk, { transparent: true }); cf.position.z = .035;
  // bench + employee of the month frame (portrait drawn in app.js)
  const bench = new THREE.Group(); g.add(bench); bench.position.set(2.6, 0, -24); bench.rotation.y = -Math.PI / 2;
  box(1.8, .08, .45, std(0xffffff, .7, { map: T.wood }), bench, .015).position.y = .48; for (const s of [-1, 1]) box(.06, .48, .4, metal(0x555), bench, .01).position.set(s * .8, .24, 0);
  HA.eotm = new THREE.Group(); g.add(HA.eotm); HA.eotm.position.set(2.97, 2.25, -12.6); HA.eotm.rotation.y = -Math.PI / 2;
  rbox(1.15, 1.4, .06, .03, std(0xc9a14a, .35, { metalness: .6 }), HA.eotm, .02);
  wall(2.0, .45, (gg, w, h) => { gg.fillStyle = '#15100d'; rrect(gg, 0, 0, w, h, 20); gg.fill(); txt(gg, 'EXIT  →', w / 2, h / 2 + 4, 120, '#3cff7a'); }, -30, 3.0, { basic: true, glow: true });
  // janitor cart + wet floor sign
  const cartG = new THREE.Group(); g.add(cartG); cartG.position.set(2.3, 0, -3.2); cartG.rotation.y = -Math.PI / 2; HA.cart = cartG;
  rbox(1.0, .08, .5, .03, std(0x2f6fb0, .5), cartG, .015).position.y = .25; rbox(1.0, .08, .5, .03, std(0x2f6fb0, .5), cartG, .015).position.y = .85;
  for (const s of [-1, 1]) box(.04, .85, .04, metal(0x999), cartG).position.set(s * .48, .55, .22);
  bucket(cartG, -.2, 0).position.y = .29; trashBag(cartG, .3, .29, 0, .7);
  for (let i = 0; i < 4; i++) cyl(.05, .05, .2, std([0x3a9ad8, 0xf0c419, 0x8bd84a, 0xd84a8a][i], .4), cartG, .1, 10).position.set(-.35 + i * .2, 1.0, 0);
  HA.wet = new THREE.Group(); g.add(HA.wet); HA.wet.position.set(1.6, 0, -9);
  for (const s of [-1, 1]) { const p = sign(HA.wet, .5, .85, (gg, w, h) => { gg.fillStyle = '#ffd21f'; gg.fillRect(0, 0, w, h); gg.fillStyle = '#15100d'; gg.beginPath(); gg.moveTo(w / 2, 60); gg.lineTo(w - 50, 300); gg.lineTo(50, 300); gg.closePath(); gg.fill(); gg.fillStyle = '#ffd21f'; txt(gg, '!', w / 2, 220, 150, '#ffd21f'); txt(gg, 'CAUTION', w / 2, 400, 64, '#15100d'); txt(gg, 'WET FLOOR', w / 2, 480, 54, '#15100d'); }); p.position.set(0, .45, s * .12); p.rotation.x = s * -.25; if (s < 0) p.rotation.y = Math.PI; p.material.side = THREE.DoubleSide; }
  // lights along the corridor
  for (let z = 0; z > -44; z -= 5) fluoro(g, 0, 3.78, z, 1.8, 0);
  HA.lights = [];
  for (const z of [-1, -8, -16, -24, -32]) { const l = new THREE.PointLight(0xfff4e2, 11, 11, 1.25); l.position.set(.5, 3.4, z); g.add(l); HA.lights.push(l); }
  const key = sunLight(g, 0xfff0dd, .9, [2, 8, 4], [-1, 0, -6], 14, 2048); HA.key = key;
  // sun patches on floor through imaginary skylights for depth
  for (const z of [-4, -20, -36]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 1.6), additive(glowTex, 0xfff0d0, .25)); p.rotation.x = -Math.PI / 2; p.position.set(.6, .012, z); g.add(p); }
  // ---- extra hallway detail
  // close the gap before cell 201 with a wall + showers door
  box(.3, 4, 5.0, std(0xffffff, .9, { map: T.block('#ece6d4', '#5d7f99', .5, [3, 1]) }), g).position.set(-3.05, 2, 2.0);
  const shd = new THREE.Group(); g.add(shd); shd.position.set(-2.88, 0, 1.6); shd.rotation.y = Math.PI / 2;
  rbox(1.3, 2.6, .08, .04, std(0x5a8a7a, .5), shd, .02).position.y = 1.3; sph(.06, metal(0xd8d8d8, .3), shd, .15).position.set(.48, 1.2, .08);
  rbox(.5, .5, .04, .03, std(0x203040, .1), shd, .01).position.set(0, 1.85, .05);
  sign(shd, .9, .22, (gg, w, h) => { gg.fillStyle = '#fff'; rrect(gg, 0, 0, w, h, 10); gg.fill(); txt(gg, 'SHOWERS', w / 2, h / 2 + 2, 70, '#2f6fb0'); }).position.set(0, 2.35, .06);
  poster(g, .6, .8, (gg, w, h) => { gg.fillStyle = '#fff6e0'; gg.fillRect(0, 0, w, h); txt(gg, 'MOVIE', w / 2, 70, 64, '#c0392b'); txt(gg, 'NIGHT', w / 2, 140, 64, '#c0392b'); txt(gg, 'FRIDAY', w / 2, h - 120, 56, '#333'); txt(gg, '"The Great Escape"', w / 2, h - 60, 30, '#333', 700); }, -2.88, 2.1, 3.4, Math.PI / 2, .05);
  const pipeM = metal(0x8a9098, .45);
  for (const [y, r, x, col] of [[3.58, .075, 2.86, null], [3.4, .05, 2.9, 0x3a7ab0], [3.58, .05, -2.62, null]]) { const p = cyl(r, r, 49, col ? std(col, .5) : pipeM, g, .25, 14); p.rotation.x = Math.PI / 2; p.position.set(x, y, -20); }
  for (let z = 3; z > -44; z -= 3) { box(.06, .22, .05, metal(0x555b62), g).position.set(2.88, 3.62, z); }
  // painted floor line in front of the cells + stencil
  box(.1, .006, 49, std(0xf0c419, .55), g, 0, false).position.set(-2.25, .003, -20);
  for (const z of [-1.2, -11.2, -21.2]) { const st = card(1.6, .3, canvasTex(512, 96, gg => { gg.font = '900 62px Poppins'; gg.fillStyle = 'rgba(240,196,25,.85)'; gg.textAlign = 'center'; gg.textBaseline = 'middle'; gg.fillText('STAY BEHIND LINE', 256, 50); }), g, { transparent: true }); st.rotation.set(-Math.PI / 2, 0, Math.PI / 2); st.position.set(-1.95, .004, z); }
  // security cameras
  for (const z of [-2, -15, -28]) {
    const c = new THREE.Group(); g.add(c); c.position.set(2.85, 3.45, z); c.rotation.y = -Math.PI / 2 - .5;
    box(.05, .2, .05, metal(0x666), c).position.y = .1; const bd = rbox(.36, .16, .16, .04, std(0xeeeeee, .45), c, .012); bd.position.set(0, -.02, .12); bd.rotation.x = .3;
    box(.06, .06, .04, std(0x222, .2), c).position.set(0, -.06, .3); sph(.022, emis(0xff2020, 4), c, 0, 8).position.set(.12, .02, .22);
  }
  // wall phone + drinking fountain + radiator
  const ph = new THREE.Group(); g.add(ph); ph.position.set(2.98, 1.45, -4.6); ph.rotation.y = -Math.PI / 2;
  rbox(.26, .42, .1, .03, std(0x2a2e34, .4), ph, .012); const hs = rbox(.08, .3, .08, .03, std(0x15171a, .4), ph, .012); hs.position.set(-.08, .02, .07);
  for (let r = 0; r < 4; r++) for (let c = 0; c < 3; c++) box(.035, .025, .015, std(0xdddddd, .4), ph).position.set(.03 + c * .05, .1 - r * .05, .055);
  const fnt = new THREE.Group(); g.add(fnt); fnt.position.set(2.75, 0, -8.3); fnt.rotation.y = -Math.PI / 2;
  rbox(.55, .22, .42, .06, metal(0xc3c8ce, .25), fnt, .015).position.y = .92; rbox(.3, .8, .12, .04, metal(0xb0b6bc, .3), fnt, .012).position.set(0, .45, -.14);
  cyl(.018, .018, .08, metal(0xdddddd), fnt, .3, 8).position.set(.12, 1.06, .02); box(.08, .04, .06, std(0x3a7ab0, .4), fnt, .01).position.set(-.22, .99, .12);
  const rad = new THREE.Group(); g.add(rad); rad.position.set(2.92, .45, -16.5); rad.rotation.y = -Math.PI / 2;
  for (let i = 0; i < 12; i++) rbox(.07, .6, .12, .03, std(0xe6e2d6, .5), rad, .008).position.x = -.45 + i * .082;
  // laundry door + hanging direction signs
  const ld = new THREE.Group(); g.add(ld); ld.position.set(2.98, 0, -20.5); ld.rotation.y = -Math.PI / 2;
  rbox(1.3, 2.6, .08, .04, std(0x4a7a9a, .5), ld, .02).position.y = 1.3; sph(.06, metal(0xd8d8d8, .3), ld, .15).position.set(.48, 1.2, .08);
  sign(ld, .9, .22, (gg, w, h) => { gg.fillStyle = '#fff'; rrect(gg, 0, 0, w, h, 10); gg.fill(); txt(gg, 'LAUNDRY', w / 2, h / 2 + 2, 70, '#1f3d5c'); }).position.set(0, 2.35, .06);
  for (const [z, a, b] of [[-9.8, 'CAFETERIA  →', '#2f8a4a'], [-19, 'INFIRMARY  →', '#c0392b']]) {
    const hg = new THREE.Group(); g.add(hg); hg.position.set(.8, 3.25, z);
    for (const s of [-1, 1]) cyl(.008, .008, .5, metal(0x888), hg, 0, 4).position.set(s * .6, .3, 0);
    const sg = sign(hg, 1.5, .32, (gg, w, h) => { gg.fillStyle = b; rrect(gg, 0, 0, w, h, 16); gg.fill(); txt(gg, a, w / 2, h / 2 + 4, 76, '#fff'); }); sg.material.side = THREE.DoubleSide;
  }
  // posters on the right wall
  const rposter = (w, h, z, y, draw) => poster(g, w, h, draw, 2.98, y, z, -Math.PI / 2);
  rposter(.6, .8, -5.4, 2.2, (gg, w, h) => { gg.fillStyle = '#ffe9a8'; gg.fillRect(0, 0, w, h); txt(gg, 'SMILE!', w / 2, 80, 70, '#c0392b'); gg.fillStyle = '#fff'; gg.strokeStyle = '#15100d'; gg.lineWidth = 8; gg.beginPath(); gg.arc(w / 2, h * .55, 100, 0, 7); gg.fill(); gg.stroke(); gg.beginPath(); gg.arc(w / 2, h * .57, 55, .3, Math.PI - .3); gg.stroke(); gg.fillStyle = '#15100d'; for (const s of [-1, 1]) { gg.beginPath(); gg.arc(w / 2 + s * 35, h * .5, 10, 0, 7); gg.fill(); } txt(gg, "you're on camera", w / 2, h - 50, 36, '#333', 700); });
  rposter(.7, .5, -7.6, 2.3, (gg, w, h) => { gg.fillStyle = '#e0f0ff'; gg.fillRect(0, 0, w, h); txt(gg, 'WASH', w / 2, h * .35, 80, '#2f6fb0'); txt(gg, 'YOUR HANDS', w / 2, h * .7, 60, '#2f6fb0'); });
  rposter(.75, .95, -22.5, 2.2, (gg, w, h) => { gg.fillStyle = '#1f3d5c'; gg.fillRect(0, 0, w, h); txt(gg, 'GOOD', w / 2, 90, 80, '#ffe14d'); txt(gg, 'BEHAVIOR', w / 2, 170, 64, '#ffe14d'); txt(gg, '= EXTRA', w / 2, 300, 60, '#fff'); txt(gg, 'PUDDING', w / 2, 380, 70, '#fff'); });
  // per-cell clutter so the background cells feel lived in
  for (let k = 1; k <= 9; k++) {
    if (k === 4) continue;
    const zc = cellZ(k), ib = new THREE.Group(); g.add(ib); ib.position.set(-3, 0, zc);
    const col = ['#c0392b', '#2f6fb0', '#2f8a4a', '#8a4ab0', '#e08a1a'][k % 5];
    poster(ib, .6, .8, (gg, w, h) => { gg.fillStyle = col; gg.fillRect(0, 0, w, h); txt(gg, ['ROCK', 'GYM', 'BEACH', 'MOM', 'CATS'][k % 5], w / 2, h * .3, 80, '#fff'); gg.fillStyle = 'rgba(255,255,255,.85)'; gg.beginPath(); gg.arc(w / 2, h * .65, 70, 0, 7); gg.fill(); }, -4.24, 2.2, -.2 + rnd(k) * .6, Math.PI / 2, (rnd(k * 3) - .5) * .2);
    const sh = box(.25, .05, .9, std(0xffffff, .7, { map: T.wood }), ib, .012); sh.position.set(-4.12, 1.55, 1.1);
    for (let i = 0; i < 4; i++) box(.18, .2 + rnd(i + k) * .08, .07, std([0xc0392b, 0x2f6fb0, 0xe0b030, 0x3a9a5a][(i + k) % 4], .8), ib, .008).position.set(-4.12, 1.69, .8 + i * .09);
    const rugc = rbox(1.0, .02, .7, .05, std([0x7a4a3a, 0x3a5a7a, 0x5a7a3a][k % 3], .95), ib); rugc.position.set(-2.2, .01, .3);
    const lampG = glow(ib, 0xffd8a0, 1.8, .35); lampG.position.set(-2.2, 3.4, 0);
    sph(.12, emis(0xffd8a0, 2.5), ib, .05, 12).position.set(-2.2, 3.7, 0);
    if (k % 2) { const tw = rbox(.34, .5, .03, .02, std([0xd84a4a, 0x4aa3b8, 0xf0c419][k % 3], .95), ib, .01); tw.position.set(-4.22, 1.2, -1.4); tw.rotation.y = Math.PI / 2; }
  }
}

// ================================================================== LOBBY (x=200)
export const lobby = mkSet('lobby', new THREE.Color(0x15181d));
SETS.lobby.env = .45;
export const LO = {};
{
  const g = lobby; g.position.set(200, 0, 0);
  g.add(new THREE.HemisphereLight(0xe6eeff, 0x4a4438, .6));
  const floorM = std(0xffffff, .3, { map: T.tile('#e4e0d6', '#5a6470', [5, 7]) });
  box(12, .2, 16, floorM, g).position.set(0, -.1, -.5);
  box(12, .2, 16, std(0xffffff, .95, { map: T.ceil }), g).position.set(0, 4.3, -.5);
  const wm = std(0xffffff, .9, { map: T.lobbyWall });
  // back wall with door opening (x -1.15..1.15, h 2.7)
  box(4.85, 4.4, .3, wm, g).position.set(-3.575, 2.2, -6.15); box(4.85, 4.4, .3, wm, g).position.set(3.575, 2.2, -6.15); box(2.3, 1.7, .3, wm, g).position.set(0, 3.55, -6.15);
  for (const s of [-1, 1]) box(.3, 4.4, 16, wm, g).position.set(s * 6, 2.2, -.5);
  box(12, 4.4, .3, wm, g).position.set(0, 2.2, 7.4);
  // door frame + two doors
  const fm = metal(0x6a737c, .35);
  box(.12, 2.75, .36, fm, g, .015).position.set(-1.2, 1.375, -6.1); box(.12, 2.75, .36, fm, g, .015).position.set(1.2, 1.375, -6.1); box(2.52, .12, .36, fm, g, .015).position.set(0, 2.76, -6.1);
  const mkDoor = (s) => { const pivot = new THREE.Group(); g.add(pivot); pivot.position.set(s * 1.14, 0, -6.05); const d = new THREE.Group(); pivot.add(d); d.position.x = -s * .565;
    rbox(1.1, 2.66, .08, .03, std(0x7d8a96, .35, { metalness: .5 }), d, .015).position.y = 1.35;
    const wnd = rbox(.42, .7, .1, .04, std(0xffffff, .05, { emissive: 0xfff6e0, emissiveIntensity: 1.6 }), d, .01); wnd.position.set(0, 1.85, 0);
    const bar = cyl(.03, .03, .85, metal(0xd8dde2, .25), d, .2, 10); bar.rotation.z = Math.PI / 2; bar.position.set(0, 1.08, .1); for (const k of [-1, 1]) box(.06, .1, .1, metal(0xd8dde2, .25), d, .01).position.set(k * .4, 1.08, .06);
    return pivot; };
  LO.doorL = mkDoor(-1); LO.doorR = mkDoor(1);
  // outside: blinding daylight
  const out = new THREE.Group(); g.add(out); out.position.set(0, 0, -6.4); LO.out = out;
  const outsky = new THREE.Mesh(new THREE.PlaneGeometry(14, 9), new THREE.MeshBasicMaterial({ map: canvasTex(1024, 640, gg => { const gr = gg.createLinearGradient(0, 0, 0, 640); gr.addColorStop(0, '#9fd2ff'); gr.addColorStop(.55, '#f4fbff'); gr.addColorStop(.6, '#9ed36a'); gr.addColorStop(1, '#6db544'); gg.fillStyle = gr; gg.fillRect(0, 0, 1024, 640); gg.fillStyle = '#d8d2c4'; gg.beginPath(); gg.moveTo(470, 380); gg.lineTo(554, 380); gg.lineTo(800, 640); gg.lineTo(224, 640); gg.fill(); for (let i = 0; i < 10; i++) { gg.fillStyle = 'rgba(255,255,255,.95)'; gg.beginPath(); gg.arc(100 + i * 100, 100 + rnd(i) * 80, 30 + rnd(i * 3) * 20, 0, 7); gg.fill(); } }), toneMapped: false, color: 0xffffff }));
  outsky.position.set(0, 2.5, -2); out.add(outsky); LO.outsky = outsky;
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(14, 4), std(0xffffff, .9, { map: T.concrete, emissive: 0xffffff, emissiveIntensity: .35 })); ground.rotation.x = -Math.PI / 2; ground.position.set(0, .005, -1); out.add(ground);
  LO.sunIn = new THREE.SpotLight(0xfff2d0, 0, 18, .5, .7, 1.2); LO.sunIn.position.set(0, 2.5, -8.5); LO.sunIn.target.position.set(0, 0, -2); g.add(LO.sunIn); g.add(LO.sunIn.target); LO.sunIn.castShadow = true; LO.sunIn.shadow.mapSize.set(1024, 1024);
  LO.shaft = beam(g, 0xfff4d8, 6, .9, 2.2, 0); LO.shaft.position.set(0, 1.4, -3.6); LO.shaft.rotation.x = Math.PI / 2 - .25;
  LO.leak = glow(g, 0xfff2d8, 5, .25); LO.leak.position.set(0, 1.4, -5.8);
  // exit sign
  const ex = new THREE.Group(); g.add(ex); ex.position.set(0, 3.15, -5.9);
  rbox(1.0, .38, .12, .04, std(0xeeeeee, .4), ex, .02);
  sign(ex, .9, .3, (gg, w, h) => { gg.fillStyle = '#0d3a1a'; gg.fillRect(0, 0, w, h); txt(gg, 'EXIT', w / 2, h / 2 + 6, 200, '#5dff8a'); }, { basic: true, glow: true }).position.z = .07;
  glow(ex, 0x40ff80, 1.6, .55).position.z = .2;
  // walls decor
  const wallL = (w, h, draw, z, y, opts) => { const s = sign(g, w, h, draw, opts); s.position.set(-5.84, y, z); s.rotation.y = Math.PI / 2; return s; };
  const wallR = (w, h, draw, z, y, opts) => { const s = sign(g, w, h, draw, opts); s.position.set(5.84, y, z); s.rotation.y = -Math.PI / 2; return s; };
  const back = (w, h, draw, x, y, opts) => { const s = sign(g, w, h, draw, opts); s.position.set(x, y, -5.99); return s; };
  back(2.4, .8, (gg, w, h) => { gg.fillStyle = '#1f3d5c'; rrect(gg, 0, 0, w, h, 20); gg.fill(); txt(gg, 'MAIN ENTRANCE', w / 2, h * .4, 84, '#fff'); txt(gg, 'ALL VISITORS MUST SIGN IN', w / 2, h * .74, 42, '#ffe14d', 800); }, -3.6, 3.2);
  back(1.0, 1.25, (gg, w, h) => { gg.fillStyle = '#fbf6e8'; gg.fillRect(0, 0, w, h); gg.fillStyle = '#c0392b'; gg.fillRect(0, 0, w, 130); txt(gg, 'NO', w / 2, 70, 100, '#fff'); txt(gg, 'ESCAPING', w / 2, 230, 96, '#15100d'); gg.font = '700 40px Poppins'; gg.fillText('violators will be', w / 2, 330); gg.fillText('asked to stop', w / 2, 380); }, 3.3, 2.0);
  wallL(3.2, 1.6, (gg, w, h) => { gg.fillStyle = '#2b5f8f'; gg.fillRect(0, 0, w, h); for (let i = 0; i < 6; i++) { gg.fillStyle = '#fff'; gg.fillRect(60 + i * 160, 120, 120, 150); gg.fillStyle = '#c8d8e8'; gg.beginPath(); gg.arc(120 + i * 160, 175, 34, 0, 7); gg.fill(); gg.fillRect(86 + i * 160, 215, 68, 50); } txt(gg, 'OUR STAFF', w / 2, 60, 70, '#ffe14d'); txt(gg, 'safety · respect · mopping', w / 2, h - 60, 44, '#fff', 700); }, -1, 2.4);
  // guard desk
  const desk = new THREE.Group(); g.add(desk); desk.position.set(4, 0, -1.2); desk.rotation.y = -Math.PI / 2;
  rbox(2.8, 1.1, .8, .06, std(0xffffff, .6, { map: T.wood }), desk, .02).position.y = .55;
  rbox(3, .08, 1, .03, std(0x3a3d44, .4), desk, .015).position.y = 1.14;
  const mon = rbox(.7, .45, .06, .03, std(0x1a1a1a, .4), desk, .015); mon.position.set(-.6, 1.5, .1);
  card(.62, .37, canvasTex(256, 160, gg => { gg.fillStyle = '#103020'; gg.fillRect(0, 0, 256, 160); for (let i = 0; i < 4; i++) { gg.fillStyle = '#2a6a4a'; gg.fillRect(8 + (i % 2) * 124, 8 + Math.floor(i / 2) * 76, 116, 68); } gg.fillStyle = '#9fffc0'; gg.font = 'bold 14px monospace'; gg.fillText('CAM 1', 14, 24); gg.fillText('CAM 2', 138, 24); }), mon, { basic: true, glow: true }).position.z = .035;
  const lamp = new THREE.Group(); desk.add(lamp); lamp.position.set(.9, 1.18, 0); cyl(.1, .12, .04, std(0x2a2a2a), lamp, .1, 12); const arm = cyl(.015, .015, .5, std(0x2a2a2a), lamp, .3, 6); arm.position.set(0, .25, 0); const sh = cyl(.06, .14, .14, std(0x2f6f3a, .4), lamp, .08, 16); sh.position.set(.1, .5, 0); sh.rotation.z = -.6;
  const mug = cyl(.06, .05, .12, std(0xd84a4a, .4), desk, .12, 12); mug.position.set(.3, 1.24, .1);
  for (let i = 0; i < 4; i++) rbox(.32, .02, .24, .01, std(0xf8f8f4, .9), desk).position.set(-.1 + i * .02, 1.19 + i * .02, -.1);
  const chair = new THREE.Group(); g.add(chair); chair.position.set(4.8, 0, -1.2); rbox(.6, .12, .6, .05, std(0x222), chair, .015).position.y = .55; rbox(.6, .7, .1, .05, std(0x222), chair, .015).position.set(0, .95, .3); cyl(.04, .04, .5, metal(0x777), chair, .2, 8).position.y = .27;
  // metal detector (left side)
  const md = new THREE.Group(); g.add(md); md.position.set(-3.4, 0, -1.5);
  for (const s of [-1, 1]) rbox(.22, 2.3, .5, .06, std(0xd8dade, .4), md, .02).position.set(s * .5, 1.15, 0);
  rbox(1.22, .22, .5, .06, std(0xd8dade, .4), md, .02).position.y = 2.36; const ml = rbox(.3, .08, .1, .03, emis(0x40ff80, 2), md, .01); ml.position.set(0, 2.36, .27);
  // bench, plant, trash can with bags, wall clock, camera
  const bench = new THREE.Group(); g.add(bench); bench.position.set(-5.4, 0, 2.5); bench.rotation.y = Math.PI / 2;
  box(2.2, .08, .5, std(0xffffff, .7, { map: T.wood }), bench, .015).position.y = .48; for (const s of [-1, 1]) box(.06, .48, .44, metal(0x555), bench, .01).position.set(s * 1, .24, 0);
  plant(g, -2.1, -5.4, 1.2); plant(g, -5.2, -5.2, 1.0);
  const bin = new THREE.Group(); g.add(bin); bin.position.set(2.05, 0, -5.4); LO.bin = bin;
  cyl(.32, .27, .85, std(0x3a5a3a, .4), bin, .05, 24).position.y = .425;
  LO.bag = trashBag(g, 2.05, .62, -5.4, .9);
  trashBag(g, 2.75, 0, -5.5, 1); trashBag(g, 2.6, 0, -4.9, .85);
  const wc = new THREE.Group(); g.add(wc); wc.position.set(-5.83, 3.3, -3.5); wc.rotation.y = Math.PI / 2; cyl(.32, .32, .06, std(0x222), wc, .05, 32).rotation.x = Math.PI / 2;
  card(.55, .55, canvasTex(256, 256, gg => { gg.fillStyle = '#fbfbf6'; gg.beginPath(); gg.arc(128, 128, 126, 0, 7); gg.fill(); gg.fillStyle = '#15100d'; for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; gg.fillRect(128 + Math.cos(a) * 100 - 4, 128 + Math.sin(a) * 100 - 4, 8, 8); } gg.strokeStyle = '#15100d'; gg.lineWidth = 9; gg.lineCap = 'round'; gg.beginPath(); gg.moveTo(128, 128); gg.lineTo(90, 70); gg.moveTo(128, 128); gg.lineTo(128, 30); gg.stroke(); }), wc, { transparent: true }).position.z = .035;
  const sc = new THREE.Group(); g.add(sc); sc.position.set(5.6, 3.9, -5.6); rbox(.4, .2, .2, .05, std(0xeeeeee, .4), sc, .015).rotation.y = .7; const rec = sph(.03, emis(0xff2020, 3), sc, 0, 8); rec.position.set(-.1, -.02, .12);
  // lights
  for (const [x, z] of [[0, -3], [0, 2], [3.5, -1]]) { const l = new THREE.PointLight(0xfff0dc, 9, 10, 1.3); l.position.set(x, 3.8, z); g.add(l); }
  for (const z of [-3.5, 1, 5]) fluoro(g, 0, 4.18, z, 1.8, Math.PI / 2);
  LO.key = sunLight(g, 0xfff0dd, .8, [3, 9, 6], [0, 0, -3], 9, 2048);
}

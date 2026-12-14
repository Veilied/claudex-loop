// "The Prisoner Who Tried to Escape as a Janitor" - shots + frame assembly.
import {
  THREE, W, H, FPS, TL, clamp, lerp, ss, eio, eout, back, seg, S, D, cue, wordsEnd, rnd, renderer, mkc, scene, std, metal, tm, box, rbox, cyl, sph, canvasTex, rrect, card,
  fontP, figure, FIGS, talk, cam, camPath, applyCam, shake, handheld, headScreen, toScreen, drawCaption, popText, symbol, drawFace,
} from './core.js';
import { SETS, useSet, Y, car, carLights, CI, CE, HA, LO, cellZ, cone, mop, trashBag, sign, drawCone2D } from './sets.js';

const TOTAL = TL[TL.length - 1].start + TL[TL.length - 1].dur;
const HX = 120, CX = 80, LX = 200;
let G = 0, CUR = null;

// ------------------------------------------------------------------ cast
const pc = figure({ top: 'tee', color: '#2f9fb8', hat: 'cap', capColor: 0xd8402e });
const pr = figure({ top: 'stripes', num: '47', shoes: 0xff7a1a, tuft: true });
const g1 = figure({ top: 'guard', color: '#3d6fb0', hat: 'guard', belt: true, keys: true, badge: true, mustache: '#3a2418', scale: 1.06 });
const g2 = figure({ top: 'guard', color: '#2f5a94', hat: 'guard', belt: true, badge: true, stubble: true, scale: 1.12 });
const po = figure({ top: 'police', color: '#1f3358', hat: 'police', belt: true, badge: true, shades: true, scale: 1.08 });
const po2 = figure({ top: 'police', color: '#1f3358', hat: 'police', belt: true, badge: true, mustache: '#2a2a2a', scale: 1.04 });
const op = figure({ top: 'stripes', num: '88', shoes: 0xff7a1a, beard: '#5a3a28', scale: 1.1 });
const jan = figure({ top: 'jan', hat: 'cap', capColor: 0x2f6fb0 });
// background inmates in the neighbouring cells
const in1 = figure({ top: 'stripes', num: '12', beard: '#3a2a20', scale: 1.02 });
const in2 = figure({ top: 'stripes', num: '31', tuft: true, scale: .96 });
const in3 = figure({ top: 'stripes', num: '09', stubble: true, scale: 1.05 });
const mag = new THREE.Group(); scene.add(mag); mag.visible = false;
{ const mt = canvasTex(256, 180, g => { g.fillStyle = '#d84a4a'; g.fillRect(0, 0, 256, 180); g.fillStyle = '#fff'; g.font = '900 40px Poppins'; g.textAlign = 'center'; g.fillText('CONES', 128, 50); g.fillText('WEEKLY', 128, 95); g.fillStyle = '#ff8a2a'; g.beginPath(); g.moveTo(128, 110); g.lineTo(150, 170); g.lineTo(106, 170); g.fill(); });
  const mc = card(.34, .24, mt, mag); mc.material.side = THREE.DoubleSide; }

// props that get attached to hands
const heldCone = cone(scene, 0, 0, 1); heldCone.visible = false;
const prMop = mop(scene); prMop.visible = false;
const janMop = mop(scene); janMop.visible = false;
const prBag = trashBag(scene, 0, 0, 0, .9); prBag.visible = false;
const cuffs = new THREE.Group(); scene.add(cuffs); { for (const s of [-1, 1]) { const r = tm(new THREE.TorusGeometry(.07, .018, 8, 20), metal(0xc9ccd2, .25), cuffs, .2); r.position.x = s * .09; } cyl(.008, .008, .1, metal(0xc9ccd2), cuffs, .4, 6).rotation.z = Math.PI / 2; } cuffs.visible = false;
// folded vest for the insert shot
const vestProp = new THREE.Group(); scene.add(vestProp); vestProp.visible = false;
{ const vt = canvasTex(256, 256, g => { g.fillStyle = '#ffd21f'; g.fillRect(0, 0, 256, 256); for (const y of [70, 160]) { g.fillStyle = '#d9dde2'; g.fillRect(0, y, 256, 26); } }); rbox(.7, .08, .55, .03, std(0xffffff, .6, { map: vt }), vestProp, .012); const fold = rbox(.7, .05, .25, .03, std(0xffd21f, .6), vestProp, .012); fold.position.set(0, .06, -.12); }
// wanted poster + employee of the month portrait (drawn with the real face function)
function portrait(g, x, y, s, expr, opts = {}) {
  const fc = mkc(1024, 512); const fx = fc.getContext('2d'); drawFace(fx, expr, 0, opts);
  g.save(); g.translate(x, y); g.fillStyle = opts.bg || '#cfe0ee'; g.fillRect(-150 * s, -150 * s, 300 * s, 300 * s);
  // shoulders
  g.fillStyle = opts.vest ? '#ffd21f' : '#2a2a2e'; g.beginPath(); g.ellipse(0, 170 * s, 120 * s, 90 * s, 0, 0, Math.PI * 2); g.fill(); g.lineWidth = 6 * s; g.strokeStyle = '#15100d'; g.stroke();
  if (!opts.vest) { g.fillStyle = '#f2f2ee'; for (let i = 0; i < 3; i++) g.fillRect(-120 * s, (100 + i * 30) * s, 240 * s, 14 * s); }
  g.save(); g.beginPath(); g.arc(0, 0, 95 * s, 0, Math.PI * 2); g.closePath(); g.fillStyle = '#f4f5f8'; g.fill(); g.clip();
  g.drawImage(fc, 256 - 190, 262 - 190, 380, 380, -95 * s, -95 * s, 190 * s, 190 * s); g.restore();
  g.beginPath(); g.arc(0, 0, 95 * s, 0, Math.PI * 2); g.lineWidth = 7 * s; g.stroke();
  g.restore();
}
const wanted = new THREE.Group(); scene.add(wanted); wanted.visible = false;
{ const tx = canvasTex(512, 680, g => { g.fillStyle = '#f1e2bd'; g.fillRect(0, 0, 512, 680); g.strokeStyle = '#8a6a3a'; g.lineWidth = 10; g.strokeRect(14, 14, 484, 652); g.font = '900 110px Poppins'; g.fillStyle = '#5a2a14'; g.textAlign = 'center'; g.fillText('WANTED', 256, 130); portrait(g, 256, 330, 1.05, 'sly', { tuft: true, bg: '#e8d4a8' }); g.font = '800 44px Poppins'; g.fillText('ESCAPED INMATE #47', 256, 560); g.font = '700 30px Poppins'; g.fillText('likes: traffic cones', 256, 620); });
  const wc = card(.5, .66, tx, wanted, { rough: .9 }); wc.material.side = THREE.DoubleSide; wc.scale.set(-1, -1, 1); }
const eotm = card(1.0, 1.25, canvasTex(512, 640, g => { g.fillStyle = '#1f3d5c'; g.fillRect(0, 0, 512, 640); g.font = '900 52px Poppins'; g.fillStyle = '#ffe14d'; g.textAlign = 'center'; g.fillText('EMPLOYEE', 256, 70); g.fillText('OF THE MONTH', 256, 125); portrait(g, 256, 330, 1.15, 'happy', { vest: true, bg: '#bfe0f5' }); g.font = '900 64px Poppins'; g.fillStyle = '#fff'; g.fillText('MR. MOP', 256, 560); g.font = '700 30px Poppins'; g.fillStyle = '#bcd'; g.fillText('★★★★★', 256, 610); }), HA.eotm);
eotm.position.z = .04;

// ------------------------------------------------------------------ helpers
const ang = (fx, fz, tx, tz) => Math.atan2(tx - fx, tz - fz);
function faceTo(F, x, z) { F.root.rotation.y = ang(F.root.position.x, F.root.position.z, x, z); }
function hold(F, side, obj, pos = [0, 0, 0], rot = [0, 0, 0]) { const a = side === 'L' ? F.armL : F.armR; a.grip.add(obj); obj.visible = true; obj.position.set(...pos); obj.rotation.set(...rot); }
const env = id => S(id);
// camera placed relative to a figure: az = angle from its facing dir (+ = its left/+x side), dist, cam height, look height
function rel(F, az, dist, h, lh, dx = 0) { const r = F.root.rotation.y + az, x = F.root.position.x, z = F.root.position.z; const sc = F.root.scale.x; return { p: [x + Math.sin(r) * dist + dx, h * sc, z + Math.cos(r) * dist], l: [x + dx, lh * sc, z] }; }
const K = (t, F, az, dist, h, lh, fov, dx) => ({ t, ...rel(F, az, dist, h, lh, dx), fov });
function sayer(F, id, t, expr) { talk(F, env(id), t, expr); }
function hipsHands(F) { F.arm('L', -.15, .9, 1.9); F.arm('R', -.15, .9, 1.9); }
function crossArms(F) { F.arm('L', .9, .05, 1.9, -.6); F.arm('R', .9, .05, 1.9, -.6); }
function breathe(F, t, a = .012) { F.body.scale.y = 1 + Math.sin(t * 2.4) * a; }
function wave(F, side, t, sp = 9) { F.arm(side, .3, 2.5, .6 + Math.sin(t * sp) * .4); }

function resetWorld() {
  for (const F of FIGS) F.reset();
  for (const o of [heldCone, prMop, janMop, prBag, cuffs, vestProp, wanted]) { o.visible = false; scene.attach ? scene.add(o) : 0; o.position.set(0, 0, 0); o.rotation.set(0, 0, 0); o.scale.setScalar(o === prBag ? .9 : 1); }
  car.position.set(11.6, 0, -3.6); car.rotation.y = 0; carLights(G, 0);
  CE.door.position.x = 1.4; CE.mirror.visible = true;
  for (const k in HA.doors) HA.doors[k].position.z = 0;
  HA.doors[204].position.z = 1.45;
  HA.wet.visible = true; LO.doorR.rotation.y = 0; LO.doorL.rotation.y = 0; LO.sunIn.intensity = 0; LO.shaft.material.opacity = 0; LO.leak.material.opacity = .25; LO.bag.visible = true;
  CI.flick.intensity = 0;
}

// ------------------------------------------------------------------ SHOTS
const SH = {};
const lookAtHead = (F, dy = 0) => { const v = new THREE.Vector3(); F.headG.getWorldPosition(v); v.y += dy; return [v.x, v.y, v.z]; };

// ========== SCENE 1: backyard
function yardBase() { useSet('yard'); }
SH.n1 = (t, d) => {
  const c1 = cue('n1', 'in', 0, 3.7), c2 = cue('n1', '47', 0, 5.6), c3 = cue('n1', 'just', 0, 7.4);
  return {
    cuts: [[0, c1], [c1, c2], [c2, c3], [c3, d + 1]],
    cut(k, t) {
      yardBase();
      if (k === 0) {   // hero shot: proud, holding a cone up
        pc.place(-.3, 4.6, .15); pc.face('proud'); breathe(pc, t);
        pc.arm('R', 2.7, .35, .2); hold(pc, 'R', heldCone, [0, -.12, 0], [Math.PI, 0, 0]); heldCone.position.y = -.05;
        heldCone.rotation.set(Math.PI + Math.sin(t * 3) * .08, 0, 0);
        pc.arm('L', -.15, .9, 1.9);
        pc.body.rotation.z = Math.sin(t * 1.5) * .03;
        camPath(t, [{ t: 0, p: [2.6, 1.15, 9.8], l: [-.6, 1.6, 2.5], fov: 42 }, { t: c1, p: [1.6, 1.25, 8.4], l: [-.5, 1.65, 2.5], fov: 40 }]);
        return { overlay: (ctx, t) => symbol(ctx, 'sparkle', ...headScreen(pc, .2).slice(0, 2), t, .2, c1, .9) };
      }
      if (k === 1) {   // placing the last cone, very carefully
        const lt = t - c1;
        pc.place(1.3, -1.6, -.9); pc.face(lt < 1.1 ? 'happy' : 'proud');
        const bend = ss(seg(lt, 0, .5)) * (1 - ss(seg(lt, 1.1, 1.5)));
        pc.body.rotation.x = .55 * bend; pc.legL.hip.rotation.x = -.35 * bend; pc.legR.hip.rotation.x = -.35 * bend; pc.legL.kn.rotation.x = .7 * bend; pc.legR.kn.rotation.x = .7 * bend; pc.root.position.y = -.08 * bend;
        pc.arm('R', .9 + .5 * bend, .1, .3); pc.arm('L', .9 + .5 * bend, .1, .3);
        if (lt < 1.1) { hold(pc, 'R', heldCone, [0, -.1, .05], [Math.PI * .5 * (1 - bend) + .1, 0, 0]); }
        else { heldCone.visible = true; scene.add(heldCone); heldCone.position.set(1.0, 0, -1.05); }
        if (lt > 1.3) { pc.arm('R', 2.6, .4, .2); pc.arm('L', 2.6, .4, .2); }
        camPath(lt, [K(0, pc, .75, 5.6, 2.0, .95, 38), K(c2 - c1, pc, .65, 5.2, 2.0, 1.0, 36)]);
        return {};
      }
      if (k === 2) {   // crane over the whole course: 47
        const lt = t - c2;
        pc.place(-1.3, 1.6, .3); pc.face('star'); pc.arm('L', 2.8, .6, .1); pc.arm('R', 2.8, .6, .1); pc.root.position.y = Math.abs(Math.sin(lt * 7)) * .12;
        camPath(lt, [{ t: 0, p: [-.6, 9, 12], l: [-1.2, 0, -1.2], fov: 46 }, { t: c3 - c2, p: [-1.6, 10.5, 10], l: [-1.2, 0, -1.6], fov: 46 }]);
        return { overlay: (ctx, t) => popText(ctx, '47', t, c2 + .05, c3 + .3, { burst: '#ff8a2a', col: '#ffffff', size: 210, bw: 300, y: 430, sub: 'TRAFFIC CONES', subSize: 62 }) };
      }
      // running the slalom, airplane arms
      const lt = t - c3;
      const z = lerp(4.2, -2.6, lt / (d - c3)), x = .75 + Math.sin(lt * 4.2) * .55;
      pc.place(x, z, Math.PI + Math.cos(lt * 4.2) * .5); pc.walk(lt * 13, 1.3, 0); pc.arm('L', 0, 1.45, 0); pc.arm('R', 0, 1.45, 0); pc.body.rotation.z = Math.cos(lt * 4.2) * .25; pc.face('star');
      camPath(lt, [{ t: 0, p: [6.3, 1.35, 2.2], l: [.8, 1.15, 2.0], fov: 40 }, { t: d - c3, p: [6.2, 1.4, -1.4], l: [.8, 1.15, -1.8], fov: 40 }]);
      return {};
    },
  };
};
SH.n2 = (t, d) => {
  const c1 = cue('n2', 'the', 0, 2.4);
  return {
    cuts: [[0, c1], [c1, d + 1]],
    cut(k, t) {
      yardBase();
      if (k === 0) {
        pc.place(-.5, 3.6, .25); pc.face('proud'); hipsHands(pc); breathe(pc, t); pc.look(-.2, -.15);
        // first flicker of the siren reaches him at the end
        const fl = seg(t, c1 - .5, c1);
        if (fl > 0) { car.position.set(11.6, 0, -9); carLights(G, fl); }
        camPath(t, [{ t: 0, p: [.4, 1.55, 7.6], l: [-.4, 1.65, 3.6], fov: 34 }, { t: c1, p: [.2, 1.6, 6.9], l: [-.4, 1.7, 3.6], fov: 34 }]);
        return { overlay: (ctx, t) => { if (t > c1 - .45) symbol(ctx, '?', ...headScreen(pc, .35).slice(0, 2), t, c1 - .45, c1 + .2, .8); } };
      }
      const lt = t - c1;
      // car rolls in and stops; officers step out and stand, unimpressed
      const arrive = eout(seg(lt, 0, 1.4));
      car.position.set(11.6, 0, lerp(-24, -3.6, arrive)); carLights(G, 1);
      const w = seg(lt, 1.2, 2.6);
      po.place(lerp(9.3, 7.9, w), lerp(-2.2, -3.0, w), -Math.PI / 2 - .3); po2.place(lerp(9.3, 8.1, w), lerp(-5.2, -4.6, w), -Math.PI / 2 + .2);
      if (w < 1) { po.walk(lt * 10, 1 - w * .6); po2.walk(lt * 10 + 1, 1 - w * .6); }
      else { crossArms(po); crossArms(po2); }
      po.face('flat'); po2.face('stern');
      pc.place(1.2, 2.6, 2.2); pc.face(lt < .6 ? 'proud' : 'shocked'); pc.look(.15); pc.arm('L', .3, .4, .4); pc.arm('R', .3, .4, .4);
      camPath(lt, [{ t: 0, p: [-.6, 1.7, 5.2], l: [8, 1.0, -3.4], fov: 38 }, { t: d - c1, p: [-.2, 1.7, 4.6], l: [8.2, 1.2, -3.6], fov: 34 }]);
      return {};
    },
  };
};
function yardArrest(t) {
  yardBase(); carLights(G, 1);
  po.place(3.4, .6, -Math.PI / 2 + .25); po2.place(3.9, -1.2, -Math.PI / 2 + .45);
  pc.place(.6, 1.3, Math.PI / 2 + .05);
}
SH.pol1 = (t, d) => {
  yardArrest(t);
  sayer(po, 'pol1', t, 'stern'); po.arm('R', 1.45 + Math.sin(t * 3) * .03, .05, .1); po.arm('L', -.1, .25, .4); po.look(0, .1);
  crossArms(po2); po2.face('flat'); pc.face('nervous');
  camPath(t, [{ t: 0, p: [1.3, .95, .1], l: [3.4, 1.75, .45], fov: 40 }, { t: d, p: [1.55, .95, .2], l: [3.4, 1.8, .45], fov: 38 }]);
  return {};
};
SH.p1 = (t, d) => {
  yardArrest(t);
  pc.place(1.5, .8, -Math.PI / 2);
  po.place(2.35, 1.55, -Math.PI / 2 - .25); po2.place(2.4, .0, -Math.PI / 2 + .25);
  po.face('flat'); po2.face('stern'); crossArms(po); po2.arm('R', 1.0, .1, .6); po2.arm('L', 1.0, .1, .6);
  sayer(pc, 'p1', t, 'yell');
  pc.arm('L', 2.6 + Math.sin(t * 16) * .35, .9, .4 + Math.sin(t * 12) * .3); pc.arm('R', 2.6 + Math.sin(t * 16 + 2) * .35, .9, .4 + Math.sin(t * 12 + 1) * .3);
  pc.body.rotation.z = Math.sin(t * 9) * .06; pc.root.position.y = Math.abs(Math.sin(t * 8)) * .05;
  camPath(t, [K(0, pc, .2, 4.4, 1.5, 1.5, 38), K(d, pc, .12, 3.7, 1.55, 1.6, 36)]);
  shake(t, .012);
  return {};
};
SH.car = (t, d) => {
  useSet('carin');
  pc.place(40, -1.0, 0); pc.sit(.72); pc.face('sad'); pc.look(.12 + Math.sin(t * .8) * .05, .18, .05);
  pc.arm('L', .55, .05, .9, -.2); pc.arm('R', .55, .05, .9, -.2); hold(pc, 'L', cuffs, [-.09, 0, 0], [0, 0, 0]);
  CI.scen.offset.x = (G * .22) % 1;
  const ph = (G * 3.2) % 1; CI.flick.color.setHex(ph < .5 ? 0xff2a2a : 0x2a5aff); CI.flick.intensity = 6;
  camPath(t, [{ t: 0, p: [41.4, 1.55, .25], l: [40, 1.35, -1.05], fov: 54 }, { t: d, p: [41.3, 1.55, .2], l: [40, 1.4, -1.05], fov: 50 }]);
  cam.position.y += Math.sin(t * 9) * .006 + Math.sin(t * 23) * .003;
  return { overlay: (ctx, t) => symbol(ctx, 'cloud', ...headScreen(pc, .95).slice(0, 2), t, .3, d + 1, .75) };
};

// ========== SCENE 2: the cell
function cellBase() { useSet('cell'); }
SH.n3 = (t, d) => {
  const c1 = cue('n3', 'he', 0, 2.0);
  return {
    cuts: [[0, c1], [c1, d + 1]],
    cut(k, t) {
      cellBase();
      if (k === 0) {
        CE.door.position.x = lerp(1.4, 0, eout(seg(t, .15, .55)));
        pr.place(CX + .5, -1.4, 0); pr.face(t < .5 ? 'blank' : 'sad'); pr.arm('L', .1, .15, .1); pr.arm('R', .1, .15, .1);
        camPath(t, [{ t: 0, p: [CX + .7, 1.5, 3.0], l: [CX + .5, 1.5, -1.4], fov: 40 }, { t: c1, p: [CX + .7, 1.55, 2.7], l: [CX + .5, 1.55, -1.4], fov: 38 }]);
        if (t > .5 && t < .75) shake(t, .02);
        return { overlay: (ctx, t) => popText(ctx, 'SENTENCED', t, cue('n3', 'sentenced', 0, .7), c1 + .2, { col: '#ff3b2a', size: 128, rot: -.12, y: 520, lw: 18 }) };
      }
      const lt = t - c1;
      CE.door.position.x = 0;
      pr.place(CX - 1.75, -1.95, Math.PI / 2); pr.sit(.68); pr.face('sad'); pr.look(-.55, .1); pr.arm('L', .6, .05, 1.0, -.2); pr.arm('R', .6, .05, 1.0, -.2); breathe(pr, lt, .02);
      camPath(lt, [K(0, pr, -.45, 3.5, 1.5, 1.3, 40), K(d - c1, pr, -.38, 3.15, 1.5, 1.35, 38)]);
      return {};
    },
  };
};
function onBunk() { CE.door.position.x = 0; pr.place(CX - 1.75, -1.95, Math.PI / 2); pr.sit(.68); }
SH.p2 = (t, d) => {
  cellBase(); onBunk();
  const plan = cue('p2', 'i', 1, 3.5);
  sayer(pr, 'p2', t, t < plan - .1 ? 'sigh' : 'stern');
  pr.look(t < plan - .1 ? -.2 : -.05, t < plan ? .2 : 0);
  pr.arm('L', .6, .05, 1.0, -.2); pr.arm('R', .6, .05, 1.0, -.2);
  if (t > plan) { pr.arm('R', .9, .1, 1.6); }
  pr.body.rotation.x = t < plan ? .12 : 0;
  camPath(t, [K(0, pr, -.2, 3.0, 1.6, 1.6, 38), K(d, pr, -.15, 2.7, 1.65, 1.65, 36)]);
  return {};
};
SH.think = (t, d) => {
  cellBase(); onBunk(); pr.face('think'); pr.look(-.25, -.3, .1);
  pr.arm('R', 1.3, .2, 2.3, .3); pr.arm('L', .9, .1, 1.6, -.3);
  camPath(t, [K(0, pr, .3, 2.8, 1.6, 1.65, 38), K(d, pr, .3, 2.65, 1.6, 1.65, 37)]);
  return { overlay: (ctx, t) => { const [x, y] = headScreen(pr, .7); symbol(ctx, '...', x + 120, y - 40, t, .1, d + .5, .9); } };
};
SH.p3 = (t, d) => {
  const c1 = cue('p3', 'minute', 0, 1.0) - .25;
  return {
    cuts: [[0, c1], [c1, d + 1]],
    cut(k, t) {
      cellBase(); onBunk();
      // a real janitor strolls past the cell
      const jx = lerp(CX + 2.6, CX - .6, t / (d + .4));
      jan.place(jx, 1.5, -Math.PI / 2); jan.walk(t * 9, .8, 0); jan.vest.visible = true; jan.face('happy'); jan.arm('R', .25, .25, .3); hold(jan, 'R', janMop, [0, -.05, .1], [-.25, 0, 0]); jan.arm('L', -.2, .2, .2);
      if (k === 0) {
        sayer(pr, 'p3', t, 'think'); pr.look(-.7, .05);
        camPath(t, [{ t: 0, p: [CX - 2.1, 2.1, -4.35], l: [CX + 1.4, 1.2, 1.6], fov: 50 }, { t: c1, p: [CX - 2.05, 2.1, -4.25], l: [CX + 1.0, 1.2, 1.6], fov: 48 }]);
        return { overlay: (ctx, t) => symbol(ctx, 'notes', ...headScreen(jan, .3).slice(0, 2), t, 0, c1 + .3, .8) };
      }
      sayer(pr, 'p3', t, 'realize'); pr.look(-.9, -.05); pr.body.rotation.x = -.06;
      const z = eout(seg(t, c1, c1 + .25));
      camPath(t - c1, [K(0, pr, -.1, 2.6, 1.7, 1.7, 44 - z * 8), K(d - c1, pr, -.1, 2.5, 1.7, 1.72, 34)]);
      return {};
    },
  };
};
SH.p4 = (t, d) => {
  cellBase(); onBunk();
  sayer(pr, 'p4', t, 'sly'); pr.look(-.35, .05); pr.arm('R', .9, .2, 2.0, .3); pr.arm('L', .9, .2, 2.0, .3);
  pr.armR.el.rotation.z = Math.sin(t * 9) * .2; pr.armL.el.rotation.z = -Math.sin(t * 9) * .2; // finger-tenting rub
  camPath(t, [K(0, pr, .15, 2.7, 1.7, 1.7, 38), K(d, pr, .2, 2.5, 1.7, 1.72, 36)]);
  return { overlay: (ctx, t) => { const [x, y] = headScreen(pr, .75); symbol(ctx, 'bulb', x + 40, y - 60, t, .15, d + .4, .85); } };
};
SH.vest = (t, d) => {
  cellBase(); CE.door.position.x = 0;
  vestProp.visible = true; vestProp.position.set(CX - 1.75, .86, -2.4); vestProp.rotation.y = .3;
  prMop.visible = true; prMop.position.set(CX - 1.2, .92, -3.55); prMop.rotation.set(-.1, 0, .25);
  camPath(t, [{ t: 0, p: [CX - .2, 1.6, -1.0], l: [CX - 1.6, .85, -2.6], fov: 40 }, { t: d, p: [CX - .55, 1.4, -1.45], l: [CX - 1.6, .85, -2.65], fov: 36 }]);
  return { overlay: (ctx, t) => { const [x, y] = toScreen(new THREE.Vector3(CX - 1.75, .95, -2.4)); symbol(ctx, 'sparkle', x, y, t, .05, d + .4, 1.4); popText(ctx, '*somehow*', t, .25, d + .2, { col: '#ffffff', size: 86, rot: -.06, y: 470, lw: 16 }); } };
};
SH.n4 = (t, d) => {
  const c1 = cue('n4', 'and', 0, 2.7) - .1;
  return {
    cuts: [[0, c1], [c1, d + 1]],
    cut(k, t) {
      cellBase(); CE.door.position.x = 0;
      pr.vest.visible = true;
      if (k === 0) {   // vest drops on, mop in hand, little pose
        const on = eout(seg(t, .15, .7)); pr.vest.position.y = (1 - on) * .9; pr.vest.scale.setScalar(.92 + .08 * on);
        pr.place(CX + .45, -2.6, -.08); pr.face(t < .8 ? 'happy' : 'confident');
        if (t < .8) { pr.arm('L', 2.9, .3, .2); pr.arm('R', 2.9, .3, .2); }
        else { pr.arm('R', .35, .3, .4); hold(pr, 'R', prMop, [0, -.05, .06], [-.2, 0, 0]); hipsHands(pr); pr.arm('R', .35, .3, .4); pr.root.position.y = Math.abs(Math.sin((t - .8) * 6)) * .03; }
        camPath(t, [K(0, pr, .12, 2.35, 1.45, 1.25, 54), K(c1, pr, .1, 2.2, 1.45, 1.3, 52)]);
        return { overlay: (ctx, t) => { if (t > .65) symbol(ctx, 'sparkle', ...headScreen(pr, -.6).slice(0, 2), t, .65, c1 + .3, 1.1); } };
      }
      // turns to the broken mirror over the sink
      const lt = t - c1, tr = ss(seg(lt, 0, .8));
      pr.place(CX + lerp(.45, .55, tr), -2.6, lerp(-.08, Math.PI, tr)); if (lt < .8) pr.walk(lt * 9, .5 * (1 - tr), 0);
      hold(pr, 'R', prMop, [0, -.05, .06], [-.2, 0, 0]); pr.arm('R', .35, .3, .4); pr.arm('L', .1, .2, .3); pr.face('confident');
      camPath(lt, [{ t: 0, p: [CX - .6, 1.85, -.35], l: [CX + .55, 1.5, -4.2], fov: 50 }, { t: d - c1, p: [CX - .3, 1.95, -.5], l: [CX + .55, 1.65, -4.3], fov: 44 }]);
      return {};
    },
  };
};
function mirrorCrack(ctx) {
  ctx.save(); ctx.strokeStyle = 'rgba(30,34,40,.75)'; ctx.lineWidth = 6; const c = [W * .66, H * .32];
  for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2 + rnd(i) * .4; ctx.beginPath(); ctx.moveTo(...c); let x = c[0], y = c[1]; for (let k = 0; k < 6; k++) { x += Math.cos(a + (rnd(i * 9 + k) - .5) * .8) * 170; y += Math.sin(a + (rnd(i * 7 + k) - .5) * .8) * 170; ctx.lineTo(x, y); } ctx.stroke(); }
  ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(...c, 70, 0, 7); ctx.stroke(); ctx.beginPath(); ctx.arc(...c, 190, .4, 2.6); ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,.08)'; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(W * .35, 0); ctx.lineTo(0, H * .5); ctx.fill();
  ctx.lineWidth = 70; ctx.strokeStyle = '#8e959e'; ctx.strokeRect(0, 0, W, H); ctx.lineWidth = 8; ctx.strokeStyle = '#15100d'; ctx.strokeRect(36, 36, W - 72, H - 72);
  ctx.restore();
}
SH.p5 = (t, d) => {
  cellBase(); CE.door.position.x = 0; CE.mirror.visible = false;
  pr.vest.visible = true; pr.place(CX + .55, -2.6, Math.PI);
  sayer(pr, 'p5', t, 'smug'); pr.look(Math.sin(t * 2) * .12, -.05, Math.sin(t * 2.4) * .06);
  pr.arm('L', 1.5, .5, 1.6, -.3); pr.armL.el.rotation.z = Math.sin(t * 10) * .1;  // tugging the vest
  hold(pr, 'R', prMop, [0, -.05, .06], [-.2, 0, 0]); pr.arm('R', .35, .3, .4);
  camPath(t, [{ t: 0, p: [CX + .58, 1.85, -4.35], l: [CX + .55, 1.62, -2.6], fov: 64 }, { t: d, p: [CX + .6, 1.85, -4.33], l: [CX + .55, 1.65, -2.6], fov: 60 }]);
  return { overlay: (ctx) => mirrorCrack(ctx), filter: 'saturate(.85) contrast(1.05)' };
};
SH.exit = (t, d) => {
  cellBase(); CE.door.position.x = 1.4;
  pr.vest.visible = true;
  const u = t / d; const z = lerp(-1.6, .9, ss(seg(u, 0, .75)));
  const turn = ss(seg(u, .6, 1));
  pr.place(CX + 1.05 + turn * .8 * seg(u, .6, 1), z, lerp(0, Math.PI / 2, turn)); pr.walk(t * 9.5, 1.05, 0);
  pr.face('confident'); pr.look(0, -.12);
  hold(pr, 'R', prMop, [0, -.05, .06], [-.2, 0, 0]); pr.arm('R', .35, .3, .4); pr.arm('L', -Math.sin(t * 9.5) * .5, .2, .3);
  camPath(t, [{ t: 0, p: [CX + .2, 1.6, 3.1], l: [CX + 1.1, 1.25, -1.0], fov: 50 }, { t: d, p: [CX + .1, 1.6, 3.1], l: [CX + 1.5, 1.25, -.4], fov: 50 }]);
  return {};
};

// ========== SCENE 4/5: hallway
function hallBase() {
  useSet('hall');
  const T = G, z1 = cellZ(1), z2 = cellZ(2), z3 = cellZ(3);
  // 201: leaning on the bars, bored, arms hanging through
  in1.place(HX - 3.45, z1 + .3, Math.PI / 2); in1.face(T % 4.1 < .12 ? 'flat' : 'bored'); in1.body.rotation.x = .12;
  in1.arm('L', 1.35, .25, .5 + Math.sin(T * 1.3) * .1); in1.arm('R', 1.35, .25, .5 + Math.sin(T * 1.1 + 1) * .1); in1.look(Math.sin(T * .4) * .35, .1);
  // 202: sitting on the bunk reading a magazine
  in2.place(HX - 6.3, z2 - .45, 0); in2.sit(.6); in2.face(T % 3.7 < .12 ? 'flat' : 'neutral'); in2.look(0, .35);
  in2.arm('L', 1.1, .1, 1.3, -.35); in2.arm('R', 1.1, .1, 1.3, -.35); hold(in2, 'L', mag, [-.12, -.12, .08], [-1.2, 0, 0]);
  // 203: leaning on the back wall, arms crossed
  in3.place(HX - 6.9, z3 + .4, Math.PI / 2); in3.face(T % 5.3 < .12 ? 'flat' : 'sly'); crossArms(in3); in3.body.rotation.x = -.08; in3.look(.25 + Math.sin(T * .3) * .2, 0);
}
const P0 = [HX + .35, -4.25];   // where the prisoner meets guard 1 (they face each other along z)
const G1P = [HX + .85, -5.75];
const MOP = F => { hold(F, 'R', prMop, [0, -.05, .06], [-.2, 0, 0]); F.arm('R', .35, .3, .4); };
function meet() { hallBase(); pr.vest.visible = true; pr.place(...P0, ang(...P0, ...G1P)); g1.place(...G1P, ang(...G1P, ...P0)); MOP(pr); }
SH.walk = (t, d) => {
  hallBase(); pr.vest.visible = true;
  const z = lerp(-1.8, -3.6, t / (d + 1.6));
  pr.place(HX + .1 + Math.sin(t * 3) * .1, z, Math.PI + Math.sin(t * 3) * .2); pr.walk(t * 5, .5, 0); pr.face('confident'); pr.look(.3 * Math.sin(t * 2), -.05);
  hold(pr, 'R', prMop, [0, -.05, .06], [-.25, 0, 0]); pr.arm('R', .55, .3 + Math.sin(t * 3) * .3, .4); pr.arm('L', .7, .1 + Math.sin(t * 3) * .2, .7);
  camPath(t, [{ t: 0, p: [HX + 1.8, 1.8, -8.2], l: [HX - .35, 1.5, -2.4], fov: 40 }, { t: d, p: [HX + 1.7, 1.75, -7.8], l: [HX - .35, 1.55, -2.8], fov: 39 }]);
  return { overlay: (ctx, t) => symbol(ctx, 'notes', ...headScreen(pr, .3).slice(0, 2), t, 0, d + 2, .8) };
};
SH.g1a = (t, d) => {
  meet();
  const w = ss(seg(t, 0, .7));
  g1.place(lerp(HX + 2.5, G1P[0], w), lerp(-6.5, G1P[1], w), lerp(-Math.PI / 2, ang(...G1P, ...P0), w)); if (t < .7) g1.walk(t * 10, .8);
  sayer(g1, 'g1a', t, 'friendly'); if (t > .3) wave(g1, 'R', t);
  pr.root.rotation.y += .5 * (1 - ss(seg(t, .3, .7))); pr.face('nervous'); pr.look(-.2);
  camPath(t, [{ t: 0, p: [HX - 1.6, 1.8, -8.1], l: [HX + 1.1, 1.55, -4.9], fov: 50 }, { t: d, p: [HX - 1.5, 1.8, -7.8], l: [HX + 1.0, 1.6, -4.9], fov: 48 }]);
  return { overlay: (ctx, t) => symbol(ctx, '!', ...headScreen(pr, .45).slice(0, 2), t, .05, .7, .7) };
};
const camOnPr = (t, d, fov = 36) => camPath(t, [K(0, pr, .44, 3.3, 1.8, 1.72, fov), K(d, pr, .42, 3.0, 1.8, 1.74, fov - 2)]);
const camOnG1 = (t, d, fov = 36) => camPath(t, [K(0, g1, -.44, 3.3, 1.75, 1.8, fov), K(d, g1, -.42, 3.0, 1.75, 1.82, fov - 2)]);
SH.p6 = (t, d) => { meet(); sayer(pr, 'p6', t, 'nervous'); pr.look(0, 0, Math.sin(t * 3) * .05); pr.arm('L', .6, .3, 1.2); g1.face('friendly'); camOnPr(t, d); return {}; };
SH.g1b = (t, d) => { meet(); sayer(g1, 'g1b', t, 'neutral'); g1.look(0, 0, .08); crossArms(g1); pr.face('nervous'); camOnG1(t, d); return {}; };
SH.p7 = (t, d) => {
  meet(); const m = cue('p7', 'mop', 0, 1.2);
  const glance = seg(t, .2, .45) * (1 - seg(t, m - .25, m));
  sayer(pr, 'p7', t, t < m ? 'panic' : 'confident'); pr.look(-.5 * glance, .5 * glance); g1.face('neutral'); crossArms(g1);
  camOnPr(t, d, 34);
  return { overlay: (ctx, t) => symbol(ctx, '!', ...headScreen(pr, .45).slice(0, 2), t, m - .3, m + .35, .55) };
};
SH.g1c = (t, d) => { meet(); sayer(g1, 'g1c', t, 'confused'); g1.look(0, .05, .22 * ss(seg(t, 0, .4))); crossArms(g1); pr.face('confident'); camOnG1(t, d, 34); return { overlay: (ctx, t) => symbol(ctx, '?', ...headScreen(g1, .65).slice(0, 2), t, .15, d + .3, .8) }; };
SH.p8 = (t, d) => { meet(); sayer(pr, 'p8', t, 'confident'); pr.arm('L', 1.2, .1, 2.0, -.6); pr.look(0, -.12); g1.face('confused'); camOnPr(t, d, 34); return {}; };
const camSide = (t, d, f0, f1) => camPath(t, [{ t: 0, p: [HX - 2.55, 1.6, -5.0], l: [HX + .6, 1.6, -5.0], fov: f0 }, { t: d, p: [HX - 2.3, 1.62, -5.0], l: [HX + .6, 1.65, -5.0], fov: f1, ease: 'lin' }]);
SH.stare = (t, d) => {
  meet(); g1.face('squint'); crossArms(g1); g1.look(0, .05);
  pr.face(t < 1.4 ? 'confident' : 'nervous'); pr.arm('L', 1.2 * (1 - seg(t, 1.2, 1.6)), .1 + .2 * seg(t, 1.2, 1.6), 2.0 * (1 - seg(t, 1.2, 1.6)), -.6);
  if (t > 2.2 && t < 2.32) pr.face('flat');  // blink
  camSide(t, d, 66, 52);
  return { overlay: (ctx, t) => { const [x, y] = headScreen(pr, .1); if (t > 1.4) { ctx.save(); ctx.globalAlpha = seg(t, 1.4, 1.7); ctx.fillStyle = '#8fd0ff'; ctx.strokeStyle = '#15100d'; ctx.lineWidth = 5; const xx = x - 110, yy = y + (t - 1.4) * 60; ctx.beginPath(); ctx.moveTo(xx, yy - 40); ctx.quadraticCurveTo(xx + 25, yy + 6, xx, yy + 16); ctx.quadraticCurveTo(xx - 25, yy + 6, xx, yy - 40); ctx.fill(); ctx.stroke(); ctx.restore(); } } };
};
SH.g1d = (t, d) => {
  meet(); sayer(g1, 'g1d', t, 'friendly');
  const pat = seg(t, .4, .8); g1.arm('R', 1.3 * pat + .2, .3, .3 - Math.sin(t * 14) * .25 * pat, -.35); g1.arm('L', -.15, .9, 1.9);
  pr.face(t < .5 ? 'nervous' : 'happy'); pr.root.position.y = Math.abs(Math.sin(t * 14)) * .02 * pat;
  camSide(t, d, 54, 58);
  return {};
};
const PF = [HX + .2, -9.3];   // freeze spot
SH.p9 = (t, d) => {
  hallBase(); pr.vest.visible = true;
  const z = lerp(-6.6, PF[1], t / (d + .2));
  pr.place(PF[0], z, Math.PI); pr.walk(t * 8, .75, 0); sayer(pr, 'p9', t, 'smug'); pr.look(.15, -.05);
  MOP(pr); pr.arm('L', .9, .2, 1.7, -.3);
  g1.place(G1P[0] + .2, G1P[1] + 1.2, Math.PI * .85); g1.face('friendly'); wave(g1, 'R', t, 6);
  camPath(t, [{ t: 0, p: [HX + .45, 1.75, -10.6], l: [HX + .2, 1.6, -6.4], fov: 38 }, { t: d, p: [HX + .4, 1.75, -12.9], l: [HX + .2, 1.65, -8.8], fov: 38 }]);
  return {};
};
const G2P = [HX - .7, -3.6];
SH.g2a = (t, d) => {
  hallBase(); pr.vest.visible = true; pr.place(...PF, Math.PI); pr.face('smug'); MOP(pr);
  g2.place(...G2P, Math.PI - .1); sayer(g2, 'g2a', t, 'angry'); g2.arm('R', 1.6, .2, 2.2, .7); g2.arm('L', 1.0, .4, 0); g2.body.rotation.x = -.06;
  camPath(t, [K(0, g2, .12, 4.3, 1.35, 1.75, 36), K(d, g2, .1, 3.9, 1.35, 1.8, 34)]);
  shake(t, .006);
  return {};
};
SH.freeze = (t, d) => {
  hallBase(); pr.vest.visible = true; pr.place(...PF, Math.PI);
  pr.legL.hip.rotation.x = -.45; pr.legR.hip.rotation.x = .35; pr.legR.kn.rotation.x = .5; pr.face('panic');
  MOP(pr); pr.arm('L', .8, .9, .4);
  pr.root.position.y = .02 + Math.sin(t * 60) * .006;
  const z = back(seg(t, 0, .3));
  applyCam({ ...rel(pr, 0, 4.4 - z * 1.0, 1.75, 1.55), fov: 40 - z * 4 });
  return { overlay: (ctx, t) => symbol(ctx, '!!', ...headScreen(pr, .55).slice(0, 2), t, .02, d + .3, .8) };
};
const G2F = [HX - .35, PF[1] + 1.55];
SH.g2b = (t, d) => {
  hallBase(); pr.vest.visible = true;
  pr.place(PF[0], PF[1], ang(...PF, ...G2F)); pr.face('nervous'); MOP(pr);
  const w = ss(seg(t, 0, 1.0)); g2.place(lerp(G2P[0], G2F[0], w), lerp(G2P[1], G2F[1], w), ang(...G2F, ...PF)); if (t < 1) g2.walk(t * 9, 1 - w);
  sayer(g2, 'g2b', t, 'stern');
  const go = cue('g2b', 'go', 0, 2.2), pt = seg(t, go - .3, go); g2.arm('L', 1.5 * pt, .6 + .6 * pt, .1); g2.look(.5 * pt, 0);
  camPath(t, [{ t: 0, ...rel({ root: { rotation: { y: ang(...G2F, ...PF) }, position: { x: G2F[0], z: G2F[1] }, scale: { x: 1.12 } } }, -.46, 3.4, 1.7, 1.8), fov: 38 }, { t: d, ...rel({ root: { rotation: { y: ang(...G2F, ...PF) }, position: { x: G2F[0], z: G2F[1] }, scale: { x: 1.12 } } }, -.44, 3.1, 1.7, 1.82), fov: 36 }]);
  const c204 = cue('g2b', '204', 0, 1.1);
  return { overlay: (ctx, t) => popText(ctx, '204', t, c204, c204 + 1.0, { col: '#ffe14d', size: 120, y: 420, rot: .05, burst: '#2f6fb0', bw: 210 }) };
};
SH.p10 = (t, d) => {
  hallBase(); pr.vest.visible = true;
  pr.place(PF[0], PF[1], ang(...PF, ...G2F)); sayer(pr, 'p10', t, 'happy'); pr.arm('L', 1.3, .3, 1.5); pr.look(0, -.05, Math.sin(t * 5) * .05);
  MOP(pr);
  g2.place(...G2F, ang(...G2F, ...PF)); g2.face('stern'); crossArms(g2);
  camPath(t, [K(0, pr, .45, 3.3, 1.8, 1.72, 36), K(d, pr, .43, 3.0, 1.8, 1.74, 34)]);
  return { overlay: (ctx, t) => symbol(ctx, 'sparkle', ...headScreen(pr, -.1).slice(0, 2), t, cue('p10', 'love', 0, 1.5), d + .3, .8) };
};
// cell 204: interior spans x HX-7.4..HX-3, z cellZ(4)±2.2; bunk along x at z Z4-1
const Z4 = cellZ(4);
const OPP = [HX - 6.2, Z4 - .95], PRP = [HX - 5.0, Z4 + .55];
function in204() { hallBase(); HA.doors[204].position.z = 1.45; pr.vest.visible = true; MOP(pr); }
function opSit(F) { F.place(...OPP, .9); F.sit(.62); }
SH.in204 = (t, d) => {
  in204();
  const w = ss(seg(t, 0, 1.1)); pr.place(lerp(HX - 2.2, PRP[0], w), lerp(Z4 + .3, PRP[1], w), lerp(-Math.PI / 2, ang(...PRP, ...OPP), seg(t, .7, 1.1))); pr.walk(t * 9, 1 - w * .9, 0); pr.face('happy');
  opSit(op); op.face(t < .7 ? 'bored' : 'blank'); op.look(t < .7 ? -.5 : .5, t < .7 ? .3 : 0); op.arm('R', 1.0, .1, 1.8); op.arm('L', .6, .1, 1.1);
  camPath(t, [{ t: 0, p: [HX - 3.4, 2.0, Z4 + 1.7], l: [HX - 6.0, 1.0, Z4 - .8], fov: 54 }, { t: d, p: [HX - 3.5, 2.0, Z4 + 1.6], l: [HX - 6.0, 1.05, Z4 - .7], fov: 52 }]);
  return {};
};
const camOnOP = (t, d, fov = 40) => camPath(t, [K(0, op, .42, 3.0, 1.6, 1.55, fov), K(d, op, .4, 2.8, 1.6, 1.58, fov - 3)]);
SH.op1 = (t, d) => {
  in204(); pr.place(...PRP, ang(...PRP, ...OPP)); pr.face('happy');
  opSit(op); op.root.rotation.y = ss(seg(t, 0, .3)) * ang(...OPP, ...PRP);
  sayer(op, 'op1', t, 'shocked'); op.arm('R', 1.55, .05, .05, .1); op.arm('L', .3, .6, .4); op.body.rotation.x = -.08;
  camOnOP(t, d);
  return {};
};
SH.p11 = (t, d) => {
  in204(); opSit(op); op.root.rotation.y = ang(...OPP, ...PRP); op.face('shocked'); op.arm('R', 1.2, .1, .3);
  pr.place(PRP[0] - .15, PRP[1] - .1, ang(...PRP, ...OPP)); pr.body.rotation.x = .18;
  sayer(pr, 'p11', t, 'panic'); hold(pr, 'L', prMop, [0, -.05, .06], [-.2, 0, 0]); pr.arm('L', .35, .3, .4); pr.arm('R', 1.72 + Math.sin(t * 9) * .05, -.5, 1.35, 0);
  camPath(t, [K(0, pr, -.55, 2.3, 1.6, 1.6, 50), K(d, pr, -.55, 2.1, 1.6, 1.63, 47)]);
  shake(t, .004);
  return { overlay: (ctx, t) => popText(ctx, 'SHHH!', t, .05, d + .2, { col: '#ffffff', size: 110, y: 330, rot: -.1, lw: 18 }) };
};
SH.op2 = (t, d) => {
  const c1 = cue('op2', 'own', 0, 1.5) - .05;
  return {
    cuts: [[0, c1], [c1, d + 1]],
    cut(k, t) {
      in204(); opSit(op); op.root.rotation.y = ang(...OPP, ...PRP); pr.place(PRP[0] - .15, PRP[1] - .1, ang(...PRP, ...OPP));
      sayer(op, 'op2', t, 'angry'); op.arm('R', .9, .05, .05, .25); op.look(0, .2);
      if (k === 0) { pr.face('panic'); camOnOP(t, c1, 38); shake(t, .006); return {}; }
      pr.face('panic'); pr.legL.hip.rotation.x = Math.sin(t * 20) * .04;
      const lt = t - c1;
      camPath(lt, [K(0, pr, 1.25, 2.0, .55, .14, 40), K(d - c1, pr, 1.25, 1.75, .5, .14, 36)]);
      return { overlay: (ctx, t) => { const [x, y] = toScreen(new THREE.Vector3(pr.root.position.x, .08, pr.root.position.z)); const p = eout(seg(t, c1 + .1, c1 + .5)); ctx.save(); ctx.strokeStyle = '#ff2a2a'; ctx.lineWidth = 16; ctx.lineCap = 'round'; ctx.beginPath(); ctx.ellipse(x, y, 380, 200, -.05, -Math.PI / 2, -Math.PI / 2 + p * Math.PI * 2); ctx.stroke(); ctx.restore(); popText(ctx, 'PRISON SHOES', t, c1 + .35, d + .3, { col: '#ff7a1a', size: 104, y: 480, rot: -.04 }); } };
    },
  };
};

// ========== SCENE 6: lobby
function lobbyBase() { useSet('lobby'); }
const DOOR = [LX + .55, -5.55];
SH.reach = (t, d) => {
  lobbyBase(); pr.vest.visible = true;
  const u = t / d; pr.place(lerp(LX - .3, DOOR[0], u), lerp(1.8, -4.2, u), Math.PI - .05);
  pr.walk(t * 6, 1.2, 0); pr.body.rotation.x = .25; pr.body.position.y -= .06; pr.face('sly'); pr.look(.4 * Math.sin(t * 3), 0);
  hold(pr, 'R', prMop, [0, -.05, .06], [-.2, 0, 0]); pr.arm('R', .5, .3, .5); pr.arm('L', .9, .4, 1.6);
  camPath(t, [{ t: 0, p: [LX - 2.6, 1.6, 3.4], l: [LX + .3, 1.4, -4.6], fov: 42 }, { t: d, p: [LX - 2.0, 1.7, 2.4], l: [LX + .4, 1.5, -5.0], fov: 40 }]);
  return {};
};
function doorOpen(o) { LO.doorR.rotation.y = -1.25 * o; LO.sunIn.intensity = 90 * o; LO.shaft.material.opacity = .32 * o; LO.leak.material.opacity = .25 + .35 * o; }
SH.p12 = (t, d) => {
  const c1 = cue('p12', 'finally', 0, 2.0) - .25;
  return {
    cuts: [[0, c1], [c1, d + 1]],
    cut(k, t) {
      lobbyBase(); pr.vest.visible = true;
      pr.place(DOOR[0], -4.6, Math.PI); hold(pr, 'R', prMop, [0, -.05, .06], [-.2, 0, 0]); pr.arm('R', .35, .3, .4);
      if (k === 0) {
        sayer(pr, 'p12', t, 'teary'); pr.look(Math.PI * .0, -.08); pr.root.rotation.y = Math.PI - .5; pr.arm('L', 1.0, .2, 1.4, -.3);
        camPath(t, [K(0, pr, -.9, 2.8, 1.75, 1.7, 38), K(c1, pr, -.9, 2.55, 1.75, 1.72, 35)]);
        return {};
      }
      const lt = t - c1, o = eout(seg(lt, .05, .7));
      doorOpen(o); sayer(pr, 'p12', t, 'teary');
      pr.place(DOOR[0], lerp(-4.6, -5.0, o), Math.PI); pr.arm('L', 1.5 * (1 - seg(lt, .8, 1.2)) + .1, .2, .2); pr.body.rotation.x = .12 * (1 - o * .5);
      camPath(lt, [{ t: 0, p: [LX - 1.4, 1.5, -1.4], l: [LX + .3, 1.6, -5.4], fov: 40 }, { t: d - c1, p: [LX - 1.1, 1.5, -2.0], l: [LX + .4, 1.6, -5.6], fov: 38 }]);
      return {};
    },
  };
};
SH.step = (t, d) => {
  lobbyBase(); pr.vest.visible = true; doorOpen(1);
  pr.place(DOOR[0], lerp(-5.3, -6.25, ss(seg(t, 0, .7))), Math.PI); if (t < .7) pr.walk(t * 8, .9, 0);
  pr.face('happy'); pr.look(0, -.2); pr.arm('L', 2.4, 1.1, .1); pr.arm('R', 2.4, 1.1, .1); hold(pr, 'R', prMop, [0, -.05, .06], [-.2, 0, 0]);
  g1.place(LX - .2, 1.2, Math.PI); g1.face('stern'); crossArms(g1);
  camPath(t, [{ t: 0, p: [DOOR[0] - .2, 1.3, -8.0], l: [DOOR[0], 1.6, -5.4], fov: 46 }, { t: d, p: [DOOR[0] - .1, 1.3, -7.7], l: [DOOR[0], 1.7, -5.4], fov: 44 }]);
  return { overlay: (ctx, t) => symbol(ctx, 'sparkle', ...headScreen(pr, -.2).slice(0, 2), t, .3, d + .3, 1.2), bloomBoost: 1.6 };
};
SH.g1e = (t, d) => {
  lobbyBase(); pr.vest.visible = true; doorOpen(1);
  pr.place(DOOR[0], -6.25, Math.PI); pr.legL.hip.rotation.x = -.55; pr.legL.kn.rotation.x = .3; pr.face('panic'); pr.arm('L', 1.6, .5, .2); pr.arm('R', 1.6, .5, .2); hold(pr, 'R', prMop, [0, -.05, .06], [-.2, 0, 0]);
  pr.root.position.y = .02 + Math.sin(t * 60) * .005;
  g1.place(LX - .2, 1.2, Math.PI); sayer(g1, 'g1e', t, 'angry'); g1.arm('R', 1.5, .1, .1);
  camPath(0, [{ t: 0, p: [DOOR[0] - .15, 1.6, -9.6], l: [DOOR[0], 1.55, -6.0], fov: 38 }]);
  shake(t, .01 * (1 - seg(t, 0, .5)));
  return { overlay: (ctx, t) => symbol(ctx, '!!', ...headScreen(pr, .55).slice(0, 2), t, .02, d + .3, .8), bloomBoost: 1.4 };
};
const PD = [DOOR[0], -5.4], G1L = [LX - .15, -3.0], G2L = [LX + 1.2, -3.35];
SH.turn = (t, d) => {
  lobbyBase(); pr.vest.visible = true; doorOpen(1);
  const r = ss(seg(t, .1, 1.1)); pr.place(PD[0], PD[1], lerp(Math.PI, ang(...PD, ...G1L) + Math.PI * 2, r)); pr.face('nervous'); hold(pr, 'R', prMop, [0, -.05, .06], [-.2, 0, 0]); pr.arm('R', .35, .3, .4);
  g1.place(...G1L, ang(...G1L, ...PD)); g1.face('stern'); crossArms(g1);
  camPath(t, [{ t: 0, p: [LX - 3.9, 1.8, -4.55], l: [LX + .25, 1.45, -4.55], fov: 62 }, { t: d, p: [LX - 3.7, 1.8, -4.55], l: [LX + .25, 1.5, -4.55], fov: 59 }]);
  return {};
};
function lobbyTalk() { lobbyBase(); pr.vest.visible = true; doorOpen(1); pr.place(...PD, ang(...PD, ...G1L)); g1.place(...G1L, ang(...G1L, ...PD)); }
const camLobbyPr = (t, d, fov = 36) => camPath(t, [K(0, pr, .42, 3.3, 1.8, 1.7, fov), K(d, pr, .4, 3.0, 1.8, 1.72, fov - 2)]);
const camLobbyG = (t, d, fov = 36) => camPath(t, [K(0, g1, -.42, 3.3, 1.75, 1.8, fov), K(d, g1, -.4, 3.0, 1.75, 1.82, fov - 2)]);
const camGuards = (t, d) => camPath(t, [{ t: 0, p: [LX + 1.9, 1.7, -5.75], l: [LX + .55, 1.6, -3.2], fov: 62 }, { t: d, p: [LX + 1.8, 1.7, -5.7], l: [LX + .55, 1.62, -3.2], fov: 58 }]);
SH.p13 = (t, d) => {
  lobbyTalk(); hold(pr, 'R', prMop, [0, -.05, .06], [-.2, 0, 0]); pr.arm('R', .35, .3, .4);
  const g = seg(t, .0, .35); LO.bag.visible = false; hold(pr, 'L', prBag, [0, -.75, 0], [0, 0, 0]); pr.arm('L', 2.5 * ss(g), .25, .1);
  sayer(pr, 'p13', t, 'nervous'); pr.look(0, 0, .12);
  g1.face('stern'); crossArms(g1);
  camLobbyPr(t, d, 36);
  return {};
};
SH.g1f = (t, d) => {
  lobbyTalk(); LO.bag.visible = false; hold(pr, 'L', prBag, [0, -.75, 0], [0, 0, 0]); pr.arm('L', .35, .35, .1); hold(pr, 'R', prMop, [0, -.05, .06], [-.2, 0, 0]); pr.arm('R', .35, .3, .4); pr.face('nervous');
  sayer(g1, 'g1f', t, t < .6 ? 'friendly' : 'bored'); const th = seg(t, .5, .9); g1.arm('R', 1.2 * th + .1, .7 * th + .2, 1.2 * th, .9 * th); g1.arm('L', -.15, .9, 1.9);
  camLobbyG(t, d);
  return {};
};
SH.g2c = (t, d) => {
  lobbyTalk(); LO.bag.visible = false; hold(pr, 'L', prBag, [0, -.75, 0], [0, 0, 0]); pr.arm('L', .35, .35, .1); hold(pr, 'R', prMop, [0, -.05, .06], [-.2, 0, 0]); pr.arm('R', .35, .3, .4); pr.face('nervous');
  g1.face('bored'); g1.arm('L', -.15, .9, 1.9); g1.arm('R', -.15, .9, 1.9); g1.look(.3);
  const w = ss(seg(t, 0, 1.1)); g2.place(lerp(LX + 3.3, G2L[0], w), lerp(-.8, G2L[1], w), ang(...G2L, ...PD)); if (t < 1.1) g2.walk(t * 9, 1 - w);
  sayer(g2, 'g2c', t, 'squint');
  const up = ss(seg(t, 1.0, 1.5)); g2.arm('R', 1.5 * up, .05, .25 * up, -.2); hold(g2, 'R', wanted, [0, -.15, .08], [Math.PI / 2, 0, Math.PI]); wanted.scale.setScalar(.4 + .6 * up);
  camGuards(t, d);
  return {};
};
SH.g1g = (t, d) => {
  lobbyTalk(); LO.bag.visible = false; hold(pr, 'L', prBag, [0, -.75, 0], [0, 0, 0]); pr.arm('L', .3, .25, .1); hold(pr, 'R', prMop, [0, -.05, .06], [-.2, 0, 0]); pr.arm('R', .35, .3, .4); pr.face('nervous');
  g2.place(...G2L, ang(...G2L, ...PD)); g2.face('squint'); g2.arm('R', 1.5, .05, .25, -.2); hold(g2, 'R', wanted, [0, -.15, .08], [Math.PI / 2, 0, Math.PI]);
  sayer(g1, 'g1g', t, 'bored'); const sh = seg(t, .1, .4) * (1 - seg(t, 1.1, 1.4)); g1.arm('L', .6 * sh, 1.0 * sh + .2, 1.6 * sh); g1.arm('R', .6 * sh, 1.0 * sh + .2, 1.6 * sh); g1.body.position.y += .03 * sh;
  if (t > 1.2) { g1.arm('R', .9, .4, .3, .5); }
  camGuards(t + 3, d + 3);
  return {};
};
SH.beat = (t, d) => {
  lobbyTalk(); LO.bag.visible = false; hold(pr, 'L', prBag, [0, -.75, 0], [0, 0, 0]); pr.arm('L', .3, .25, .1); hold(pr, 'R', prMop, [0, -.05, .06], [-.2, 0, 0]); pr.arm('R', .35, .3, .4);
  pr.face(t > .55 && t < .68 ? 'flat' : 'blank'); g1.face('bored'); g2.place(...G2L, ang(...G2L, ...PD)); g2.face('blank'); g2.arm('R', .4, .1, .2);
  camPath(t, [{ t: 0, p: [LX - 4.4, 1.8, -4.5], l: [LX + .45, 1.3, -4.5], fov: 64 }, { t: d, p: [LX - 4.3, 1.8, -4.5], l: [LX + .45, 1.3, -4.5], fov: 63 }]);
  return {};
};

// ========== epilogue
SH.n5 = (t, d) => {
  const c1 = cue('n5', 'they', 0, 3.6) - .1;
  return {
    cuts: [[0, c1], [c1, d + 1]],
    cut(k, t) {
      hallBase(); HA.wet.position.set(1.6, 0, -9);
      pr.vest.visible = true; pr.vest.userData.tag.visible = true;
      hold(pr, 'R', prMop, [0, -.05, .06], [-.6, 0, 0]);
      if (k === 0) {
        pr.place(HX + 1.0, -10.6 + Math.sin(t * 2.2) * .2, -Math.PI * .5 + Math.sin(t * 2.2) * .35); pr.face('happy'); pr.walk(t * 4.4, .35, 0);
        pr.arm('R', .9 + Math.sin(t * 4.4) * .25, .2, .3); pr.arm('L', .8 + Math.sin(t * 4.4) * .25, .0, .8, -.4);
        g1.place(HX - 1.6, -7.2 + t * .8, Math.PI * .1); g1.walk(t * 8, .8); g1.face('friendly'); g1.arm('R', 1.3, .2, 1.6);
        camPath(t, [{ t: 0, p: [HX - 1.3, 1.5, -15.6], l: [HX + .9, 1.1, -10.6], fov: 40 }, { t: c1, p: [HX - .9, 1.5, -14.8], l: [HX + .9, 1.15, -10.6], fov: 38 }]);
        return { overlay: (ctx, t) => symbol(ctx, 'notes', ...headScreen(pr, .3).slice(0, 2), t, .2, c1 + .3, .8) };
      }
      const lt = t - c1;
      pr.place(HX + 2.1, -13.55, ang(HX + 2.1, -13.55, HX - .4, -12.0)); pr.face('happy'); pr.arm('L', 1.3, .4, 1.5); pr.look(.35);
      camPath(lt, [{ t: 0, p: [HX - .4, 1.9, -12.0], l: [HX + 2.6, 1.85, -13.1], fov: 58 }, { t: d - c1 + 3.4, p: [HX - .1, 1.95, -12.2], l: [HX + 2.6, 1.95, -13.0], fov: 52 }]);
      return { overlay: (ctx, t) => symbol(ctx, 'sparkle', ...toScreen(new THREE.Vector3(HX + 2.95, 2.25, -12.6)).slice(0, 2), t, c1 + .2, d + 4, 1.1) };
    },
  };
};
SH.end = (t, d) => {
  const r = SH.n5(D('n5') + t, D('n5') + d);
  const info = r.cut(1, cue('n5', 'they', 0, 3.6) - .1 + t + 2.2);
  return {
    blur: 6 * ss(seg(t, 0, .6)),
    overlay(ctx, tt) {
      const a = ss(seg(tt, 0, .5)); ctx.fillStyle = `rgba(8,10,18,${.45 * a})`; ctx.fillRect(0, 0, W, H);
      const s = back(seg(tt, .15, .55)); ctx.save(); ctx.translate(W / 2, H * .44); ctx.scale(s, s); ctx.rotate(-.03);
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
      const line = (txt, y, size, col) => { ctx.font = `900 ${size}px Poppins`; ctx.lineWidth = 22; ctx.strokeStyle = '#15100d'; ctx.strokeText(txt, 0, y); ctx.fillStyle = col; ctx.fillText(txt, 0, y); };
      line('FOLLOW', -170, 150, '#ffffff'); line('FOR MORE', -20, 118, '#ffffff'); line('FAILED ESCAPES', 130, 104, '#ffe14d');
      ctx.font = `200px "Noto Color Emoji"`; ctx.fillText('💀', 0, 340 + Math.sin(tt * 6) * 10);
      ctx.restore();
    },
  };
};

// ------------------------------------------------------------------ frame assembly
const mkLayer = () => mkc();
const layerA = mkLayer(), layerB = mkLayer(), tmpC = mkLayer(), bloomC = mkc(W / 4, H / 4);
const out = mkc(); document.body.appendChild(out); const octx = out.getContext('2d');
function renderInto(ctx, info, t) {
  renderer.render(scene, cam);
  ctx.save();
  ctx.filter = (info.blur ? `blur(${info.blur}px) ` : '') + (info.filter || 'none');
  if (info.blur) ctx.drawImage(renderer.domElement, -30, -30, W + 60, H + 60); else ctx.drawImage(renderer.domElement, 0, 0, W, H);
  ctx.restore();
  // bloom: threshold + blur at quarter res, screen-blended back
  const b = bloomC.getContext('2d'); b.filter = 'brightness(.78) contrast(3.4) saturate(1.2)'; b.globalCompositeOperation = 'copy'; b.drawImage(renderer.domElement, 0, 0, W / 4, H / 4); b.globalCompositeOperation = 'source-over';
  b.filter = 'blur(7px)'; b.drawImage(bloomC, 0, 0); b.filter = 'none';
  ctx.save(); ctx.globalCompositeOperation = 'screen'; ctx.globalAlpha = .38 * (info.bloomBoost || 1); ctx.filter = 'blur(10px)'; ctx.drawImage(bloomC, 0, 0, W, H); ctx.restore();
  if (info.overlay) info.overlay(ctx, t);
}
function renderShot(idx, t, ctx) {
  const s = TL[idx], tt = clamp(t, 0, s.dur); CUR = s;
  resetWorld();
  let info = SH[s.id](tt, s.dur) || {};
  if (info.cuts) {
    const XF = .16; const cuts = info.cuts;
    let k = cuts.findIndex(([a, b]) => tt >= a && tt < b); if (k < 0) k = tt < cuts[0][0] ? 0 : cuts.length - 1;
    const one = (kk, c) => { resetWorld(); const r = info.cut(kk, tt) || {}; renderInto(c, r, tt); return r; };
    const bnd = cuts[k][0];
    if (k > 0 && tt - bnd < XF / 2) { one(k - 1, ctx); const c2 = tmpC.getContext('2d'); const r = one(k, c2); ctx.globalAlpha = .5 + (tt - bnd) / XF; ctx.drawImage(tmpC, 0, 0); ctx.globalAlpha = 1; return r; }
    if (k < cuts.length - 1 && cuts[k][1] - tt < XF / 2) { one(k + 1, ctx); const c2 = tmpC.getContext('2d'); const r = one(k, c2); ctx.globalAlpha = .5 + (cuts[k][1] - tt) / XF; ctx.drawImage(tmpC, 0, 0); ctx.globalAlpha = 1; return r; }
    return one(k, ctx);
  }
  renderInto(ctx, info, tt);
  return info;
}
// crossfade length into each shot (scene changes get longer dissolves)
const XIN = { car: .4, n3: .45, vest: .3, n4: .3, walk: .45, p9: .25, in204: .35, reach: .45, step: .3, n5: .5, end: .2, freeze: .06, g2a: .1, g1e: .08 };
window.renderFrame = (f) => {
  const Tg = f / FPS; G = Tg;
  let idx = TL.findIndex(s => Tg >= s.start && Tg < s.start + s.dur); if (idx < 0) idx = TL.length - 1;
  const s = TL[idx], t = Tg - s.start;
  const xin = idx > 0 ? (XIN[s.id] ?? .16) : 0, nx = TL[idx + 1], xout = nx ? (XIN[nx.id] ?? .16) : 0;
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
  const g = octx.createRadialGradient(W / 2, H * .45, H * .3, W / 2, H * .5, H * .8); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(10,8,20,.38)'); octx.fillStyle = g; octx.fillRect(0, 0, W, H);
  drawCaption(octx, s, t);
  if (Tg < .25) { octx.fillStyle = `rgba(0,0,0,${1 - Tg / .25})`; octx.fillRect(0, 0, W, H); }
  if (Tg > TOTAL - .35) { octx.fillStyle = `rgba(0,0,0,${seg(Tg, TOTAL - .35, TOTAL)})`; octx.fillRect(0, 0, W, H); }
  return true;
};
window.OUT = out; window.CAMDBG = () => [cam.position.toArray(), FIGS[0].root.position.toArray(), FIGS[0].root.rotation.y];
window.TOTAL_FRAMES = Math.round(TOTAL * FPS);
Promise.all([fontP, document.fonts.load('200px "Noto Color Emoji"', '💀').catch(() => 0)]).finally(() => { window.READY = true; });

/**
 * Garrick Dawnshield, hand-drawn. Sun-sworn paladin: steel plate, winged
 * great-helm with a white plume, royal-blue tabard and cape lined in red,
 * a kite shield bearing a radiant sun, and a long rune-etched sword.
 * Proportions are stylised (big helm, broad pauldrons, sturdy legs) so he
 * reads at 48 px.
 */
import { Canvas, mat, hex, add, sub, mul, norm, cross, dot, len, lerp3, ik, frameFrom, apply, mmul, rotX, rotY, rotZ, project, type V3, type M3 } from './core';
import { track, offset, E, type Pose } from './anim';

// ------------------------------------------------------------------ palette (hand-picked, hue-shifted)
export const INK = hex('#170f26');
const M = {
  steel: mat(['#2c3058', '#56609a', '#8c98c8', '#c8d1ee', '#ffffff'], 'metal'),
  steelD: mat(['#1c1d3a', '#323863', '#4c5584', '#6d78a8', '#9ea8cf'], 'metal'),
  chain: mat(['#18182e', '#2a2d4a', '#3e4366', '#575e86', '#7c85ad'], 'soft'),
  gold: mat(['#5a2414', '#a3532a', '#dd973a', '#f6cf5e', '#fff3b0'], 'metal'),
  goldGlow: mat(['#a3532a', '#dd973a', '#f6cf5e', '#fff3b0', '#ffffff'], 'flat', { tone: 3, emis: 0.75 }),
  blue: mat(['#141748', '#24358c', '#3553c4', '#557ae6', '#93b1f7'], 'cloth'),
  red: mat(['#2e0b1e', '#5c1430', '#8e2238', '#bd3f45', '#e57a63'], 'cloth'),
  leather: mat(['#24110e', '#47271b', '#6c4027', '#946039', '#bd8a58'], 'soft'),
  plume: mat(['#3a0a1c', '#7a1530', '#b8263a', '#e04a4a', '#ff8a6a'], 'cloth'),
  visor: mat(['#07050c', '#0d0a16', '#151022', '#1e1730', '#2a2140'], 'flat', { tone: 1 }),
  eye: mat(['#ff9a2e', '#ffc14a', '#ffe17a', '#fff6c8', '#ffffff'], 'flat', { tone: 3, emis: 1 }),
  blade: mat(['#2a3462', '#5a6ea8', '#a6badf', '#e2ecff', '#ffffff'], 'metal'),
  rune: mat(['#ff9a2e', '#ffc14a', '#ffe17a', '#fff6c8', '#ffffff'], 'flat', { tone: 3, emis: 1 }),
  smear: mat(['#7f93d8', '#b6c8f2', '#e6efff', '#ffffff', '#ffffff'], 'flat', { tone: 2, emis: 0.35 }),
  smearGold: mat(['#dd973a', '#f6cf5e', '#fff3b0', '#ffffff', '#ffffff'], 'flat', { tone: 2, emis: 0.8 }),
};

// ------------------------------------------------------------------ rig
const UPPER = 0.2, FORE = 0.19, THIGH = 0.27, SHIN = 0.27, ANKLE = 0.07;

export const BASE: Pose = {
  pelvis: [0, 0.585, 0],
  hipYaw: 0, lean: 4, roll: 0, twist: 0,
  headYaw: 0, headPitch: 0,
  handR: [-0.21, 0.62, 0.17],
  handL: [0.17, 0.78, 0.2],
  footR: [-0.11, ANKLE, 0.07],
  footL: [0.12, ANKLE, -0.05],
  toeR: 0, toeL: 0,
  sword: [-0.12, 0.42, 0.9],
  swordUp: [0, 0, -1],
  shieldN: [0.3, 0.05, 1],
  shieldUp: [0, 1, 0.05],
  cape: 0.12, capeSide: 0, plume: 0.1,
  glow: 0, smear: 0, smearGold: 0,
  crouch: 0,
};

const v3 = (p: Pose, k: string) => p[k] as V3;
const n1 = (p: Pose, k: string) => p[k] as number;

export interface Rig {
  pelvis: V3; Rp: M3; Rc: M3; Rh: M3;
  chest: V3; neck: V3; head: V3;
  shR: V3; shL: V3; elR: V3; elL: V3; haR: V3; haL: V3;
  hipR: V3; hipL: V3; knR: V3; knL: V3; anR: V3; anL: V3;
  sword: V3; tip: V3;
}

export function solve(p: Pose): Rig {
  const pelvis = v3(p, 'pelvis');
  const Rp = rotY(n1(p, 'hipYaw'));
  const Rc = mmul(mmul(mmul(Rp, rotY(n1(p, 'twist'))), rotX(n1(p, 'lean'))), rotZ(n1(p, 'roll')));
  const chest = add(pelvis, apply(Rc, [0, 0.3, 0]));
  const neck = add(pelvis, apply(Rc, [0, 0.47, 0.005]));
  const Rh = mmul(mmul(Rc, rotY(n1(p, 'headYaw'))), rotX(n1(p, 'headPitch') - n1(p, 'lean') * 0.45));
  const head = add(neck, apply(Rh, [0, 0.16, 0.012]));
  const shR = add(chest, apply(Rc, [-0.2, 0.11, -0.01]));
  const shL = add(chest, apply(Rc, [0.2, 0.11, -0.01]));
  const armR = ik(shR, v3(p, 'handR'), UPPER, FORE, apply(Rc, [-0.45, -0.25, -0.85]));
  const armL = ik(shL, v3(p, 'handL'), UPPER, FORE, apply(Rc, [0.55, -0.35, -0.75]));
  const hipR = add(pelvis, apply(Rp, [-0.09, -0.035, 0]));
  const hipL = add(pelvis, apply(Rp, [0.09, -0.035, 0]));
  const legR = ik(hipR, v3(p, 'footR'), THIGH, SHIN, apply(Rp, [-0.12, 0, 1]));
  const legL = ik(hipL, v3(p, 'footL'), THIGH, SHIN, apply(Rp, [0.12, 0, 1]));
  const sword = norm(v3(p, 'sword'));
  return {
    pelvis, Rp, Rc, Rh, chest, neck, head, shR, shL,
    elR: armR.mid, elL: armL.mid, haR: armR.end, haL: armL.end,
    hipR, hipL, knR: legR.mid, knL: legL.mid, anR: legR.end, anL: legL.end,
    sword, tip: add(armR.end, mul(sword, 0.62)),
  };
}

// ------------------------------------------------------------------ hand-pixelled decals
const SUN = ['.o.o.', 'ooOoo', '.OXO.', 'ooOoo', '.o.o.'];
const SUN_KEY = { o: 2, O: 3, X: 4 };
const SUN_SMALL = ['.o.', 'oXo', '.o.'];

// ------------------------------------------------------------------ draw
export function draw(cv: Canvas, p: Pose, o: { tipTrail?: V3[]; detail?: number } = {}) {
  const r = solve(p);
  const v = cv.v;
  const glow = n1(p, 'glow');
  const camDir: V3 = [Math.sin(v.yaw * Math.PI / 180), 0.57, Math.cos(v.yaw * Math.PI / 180)];
  const facing = (n: V3) => dot(norm(n), norm(camDir));
  const fwdC = apply(r.Rc, [0, 0, 1]);
  const upC = apply(r.Rc, [0, 1, 0]);
  const rightC = apply(r.Rc, [-1, 0, 0]);

  // ---- cape (behind everything on the back)
  const cape = n1(p, 'cape'), cs = n1(p, 'capeSide');
  const back = mul(fwdC, -1);
  const top = add(r.chest, add(mul(upC, 0.12), mul(back, 0.12)));
  const capeLen = 0.62 - cape * 0.1;
  const flare = 0.05 + cape * 0.42;
  const mid = add(add(top, mul([0, -1, 0], capeLen * 0.5)), add(mul(back, flare * 0.45 + 0.04), mul(rightC, cs * 0.06)));
  const bot = add(add(top, mul([0, -1, 0], capeLen)), add(mul(back, flare + 0.06), mul(rightC, cs * 0.14)));
  const capeHalf = (y: number) => 0.15 + y * 0.09;
  const cR = (c: V3, w: number) => add(c, mul(rightC, w));
  cv.poly('cape', M.blue, [cR(top, -capeHalf(0)), cR(mid, -capeHalf(0.5)), cR(bot, -capeHalf(1)), add(bot, mul(back, 0.03)), cR(bot, capeHalf(1)), cR(mid, capeHalf(0.5)), cR(top, capeHalf(0))], { back: M.red, bias: -0.05 });

  // ---- legs (thigh chain, knee cop, greave, boot)
  for (const s of ['R', 'L'] as const) {
    const hip = s === 'R' ? r.hipR : r.hipL, kn = s === 'R' ? r.knR : r.knL, an = s === 'R' ? r.anR : r.anL;
    cv.capsule('thigh' + s, M.chain, hip, kn, 0.09, 0.08);
    cv.capsule('shin' + s, M.steel, kn, an, 0.082, 0.07);
    const kf = norm(add(sub(kn, hip), sub(kn, an)));
    cv.ellipsoid('knee' + s, M.steel, add(kn, mul(kf, 0.035)), [0.065, 0.06, 0.06], frameFrom(sub(hip, kn), kf), { bias: 0.02 });
    // boot: toe points along the hip's forward, rolled by toe pitch
    const toe = n1(p, s === 'R' ? 'toeR' : 'toeL');
    const ff = norm(apply(mmul(r.Rp, rotX(-toe)), [0, 0, 1]));
    cv.ellipsoid('boot' + s, M.steelD, add(an, add(mul(ff, 0.045), [0, -0.025, 0])), [0.068, 0.055, 0.11], frameFrom(apply(mmul(r.Rp, rotX(-toe)), [0, 1, 0]), ff));
  }

  // ---- hips: mail skirt, belt, tabard panels
  cv.ellipsoid('pelvis', M.chain, add(r.pelvis, [0, -0.01, 0]), [0.15, 0.11, 0.12], r.Rp);
  const Rpl = mmul(r.Rp, rotX(n1(p, 'lean') * 0.3));
  const tabF = (x: number, y: number, z: number): V3 => add(r.pelvis, apply(Rpl, [x, y, z]));
  const tf = 0.04 * cape;
  cv.poly('tabardF', M.blue, [tabF(-0.11, 0.12, 0.125), tabF(0.11, 0.12, 0.125), tabF(0.1, -0.25, 0.15 + tf), tabF(0, -0.29, 0.16 + tf), tabF(-0.1, -0.25, 0.15 + tf)], { bias: 0.01 });
  cv.poly('tabardB', M.blue, [tabF(-0.09, 0.1, -0.13), tabF(0.09, 0.1, -0.13), tabF(0.08, -0.22, -0.15 - tf * 2), tabF(-0.08, -0.22, -0.15 - tf * 2)], { bias: -0.01 });
  cv.ellipsoid('belt', M.leather, add(r.pelvis, apply(r.Rp, [0, 0.075, 0])), [0.158, 0.034, 0.128], r.Rp, { bias: 0.012 });
  cv.ellipsoid('buckle', M.gold, add(r.pelvis, apply(r.Rp, [0, 0.075, 0.13])), [0.03, 0.026, 0.02], r.Rp, { bias: 0.03, decal: true });

  // ---- torso
  cv.ellipsoid('waist', M.chain, add(r.pelvis, apply(r.Rc, [0, 0.16, 0])), [0.155, 0.11, 0.115], r.Rc);
  cv.ellipsoid('chest', M.steel, r.chest, [0.195, 0.165, 0.135], r.Rc);
  // tabard down the chest + sun emblem
  const cf = (x: number, y: number, z: number): V3 => add(r.chest, apply(r.Rc, [x, y, z]));
  cv.poly('tabardC', M.blue, [cf(-0.11, 0.1, 0.118), cf(-0.05, 0.12, 0.13), cf(0.05, 0.12, 0.13), cf(0.11, 0.1, 0.118), cf(0.12, -0.17, 0.1), cf(-0.12, -0.17, 0.1)], { bias: 0.012 });
  const emb = cf(0, -0.04, 0.135);
  if (facing(fwdC) > 0.15) cv.decal('emblem', glow > 0.3 ? M.goldGlow : M.gold, emb, facing(fwdC) > 0.55 ? SUN : SUN_SMALL, SUN_KEY, { emis: 0.35 + glow * 0.6 });
  cv.ellipsoid('collar', M.gold, cf(0, 0.135, -0.005), [0.13, 0.035, 0.1], r.Rc, { bias: 0.005 });

  // ---- head: winged great-helm
  const Rh = r.Rh;
  const hf = (x: number, y: number, z: number): V3 => add(r.head, apply(Rh, [x, y, z]));
  const hfwd = apply(Rh, [0, 0, 1]);
  cv.ellipsoid('helm', M.steel, r.head, [0.19, 0.185, 0.19], Rh);
  cv.ellipsoid('helmRim', M.steelD, hf(0, -0.1, 0), [0.175, 0.07, 0.175], Rh, { bias: -0.01 });
  // visor: T-slit drawn in 3D on the helm's face
  if (facing(hfwd) > -0.25) {
    cv.capsule('visorH', M.visor, hf(-0.11, 0.0, 0.165), hf(0.11, 0.0, 0.165), 0.034, 0.034, { decal: true, bias: 0.03 });
    cv.capsule('visorV', M.visor, hf(0, -0.005, 0.18), hf(0, -0.11, 0.165), 0.032, 0.026, { decal: true, bias: 0.03 });
    // glowing eyes
    for (const sx of [-1, 1]) {
      const e = hf(sx * 0.055, 0.0, 0.18);
      if (facing(sub(e, r.head)) > 0.2) cv.decal('eye', M.eye, e, ['X'], { X: 3 }, { depthBias: 0.14, noLine: true });
    }
  }
  // crest ridge
  cv.capsule('crest', M.gold, hf(0, 0.17, 0.1), hf(0, 0.185, -0.08), 0.03, 0.026, { bias: 0.02 });
  // wings (gold, swept back)
  for (const sx of [-1, 1]) {
    const w = (x: number, y: number, z: number) => hf(sx * x, y, z);
    const pts = [w(0.17, 0.02, 0.05), w(0.21, 0.16, 0.02), w(0.35, 0.33, -0.04), w(0.32, 0.21, -0.1), w(0.24, 0.1, -0.11), w(0.18, 0.0, -0.05)];
    cv.poly('wing' + sx, M.gold, pts, { back: M.gold });
    cv.capsule('wingEdge' + sx, M.gold, w(0.18, 0.04, 0.04), w(0.35, 0.33, -0.04), 0.026, 0.014, { bias: 0.01 });
  }
  // plume: streams back and up, sways
  const pl = n1(p, 'plume');
  const pb = mul(apply(Rh, [0, 0, -1]), 1);
  let prev = hf(0, 0.2, 0.02);
  for (let i = 1; i <= 4; i++) {
    const k = i / 4;
    const pt = add(add(hf(0, 0.2 + 0.13 * Math.sin(k * 2.2) - pl * 0.06 * k * k, 0.02), mul(pb, 0.1 * i + pl * 0.05 * i)), [0, -0.06 * k * k * (1 + pl), 0]);
    cv.capsule('plume' + i, M.plume, prev, pt, 0.075 - i * 0.007, 0.068 - i * 0.012, { bias: 0.015 });
    prev = pt;
  }

  // ---- arms + pauldrons
  for (const s of ['R', 'L'] as const) {
    const sh = s === 'R' ? r.shR : r.shL, el = s === 'R' ? r.elR : r.elL, ha = s === 'R' ? r.haR : r.haL;
    const side = s === 'R' ? -1 : 1;
    cv.capsule('arm' + s, M.chain, sh, el, 0.065, 0.06);
    cv.capsule('gaunt' + s, M.steel, el, ha, 0.068, 0.078);
    cv.ellipsoid('hand' + s, M.steelD, ha, [0.058, 0.058, 0.058]);
    const pc = add(sh, apply(r.Rc, [side * 0.03, 0.035, 0]));
    const Rpa = mmul(r.Rc, rotZ(side * -20));
    cv.ellipsoid('pauldronRim' + s, M.gold, add(pc, [0, -0.022, 0]), [0.125, 0.095, 0.125], Rpa, { bias: 0.03 });
    cv.ellipsoid('pauldron' + s, M.steel, pc, [0.12, 0.1, 0.12], Rpa, { bias: 0.035 });
  }

  // ---- sword (right hand)
  const sw = r.sword;
  const ha = r.haR;
  const sideAxis = norm(cross(sw, Math.abs(sw[1]) > 0.9 ? [0, 0, 1] : [0, 1, 0]));
  cv.capsule('grip', M.leather, add(ha, mul(sw, -0.065)), add(ha, mul(sw, 0.05)), 0.022, 0.022, { bias: 0.005 });
  cv.ellipsoid('pommel', M.gold, add(ha, mul(sw, -0.085)), [0.032, 0.032, 0.032]);
  const g = add(ha, mul(sw, 0.065));
  cv.capsule('guard', M.gold, add(g, mul(sideAxis, -0.085)), add(g, mul(sideAxis, 0.085)), 0.024, 0.024, { bias: 0.01 });
  const b0 = add(ha, mul(sw, 0.09)), b1 = add(ha, mul(sw, 0.62));
  cv.capsule('blade', glow > 0.55 ? { ...M.blade, emis: 0.3 * glow } : M.blade, b0, b1, 0.05, 0.02, { bias: 0.01 });
  if (glow > 0.05) cv.capsule('bladeRune', M.rune, add(ha, mul(sw, 0.14)), add(ha, mul(sw, 0.14 + 0.46 * Math.min(1, glow))), 0.012, 0.01, { decal: true, bias: 0.03, emis: glow });

  // smear: a crescent swept by the blade over the last instants
  const trail = o.tipTrail;
  if (trail && trail.length > 1 && n1(p, 'smear') > 0.05) {
    const sm = n1(p, 'smearGold') > 0.5 ? M.smearGold : M.smear;
    const L = cv.raw('smear', sm, { noLine: true, noInk: false, bias: -0.02, emis: 0.3 });
    const P = trail.map((q) => project(v, q));
    const H = project(v, ha);
    const s = n1(p, 'smear');
    // fill the fan between the hand and consecutive tip samples, brighter at the leading edge
    for (let i = 0; i < P.length - 1; i++) {
      const a = P[i], b = P[i + 1];
      const tone = i === 0 ? 3 : i < P.length / 2 ? 2 : 1;
      const tri = [H, a, b];
      const minx = Math.floor(Math.min(...tri.map((q) => q.x))), maxx = Math.ceil(Math.max(...tri.map((q) => q.x)));
      const miny = Math.floor(Math.min(...tri.map((q) => q.y))), maxy = Math.ceil(Math.max(...tri.map((q) => q.y)));
      for (let y = miny; y <= maxy; y++) for (let x = minx; x <= maxx; x++) {
        const px = x + 0.5, py = y + 0.5;
        // barycentric inside test
        const d1 = (px - b.x) * (H.y - b.y) - (H.x - b.x) * (py - b.y);
        const d2 = (px - a.x) * (b.y - a.y) - (b.x - a.x) * (py - a.y);
        const d3 = (px - H.x) * (a.y - H.y) - (a.x - H.x) * (py - H.y);
        const neg = d1 < 0 || d2 < 0 || d3 < 0, pos = d1 > 0 || d2 > 0 || d3 > 0;
        if (neg && pos) continue;
        // keep only the outer band (blade length), not the hand fan
        const rr = Math.hypot(px - H.x, py - H.y), rmax = Math.max(Math.hypot(a.x - H.x, a.y - H.y), Math.hypot(b.x - H.x, b.y - H.y));
        if (rr < rmax * (0.7 + 0.15 * (1 - s))) continue;
        cv.fill(L, x, y, Math.min(a.d, b.d) - 0.05, rr > rmax * 0.86 ? Math.min(4, tone + 1) : tone);
      }
    }
  }

  // ---- shield (left forearm)
  const sn = norm(v3(p, 'shieldN'));
  const su0 = v3(p, 'shieldUp');
  const sx = norm(cross(su0, sn));
  const su = cross(sn, sx);
  const fa = lerp3(r.elL, r.haL, 0.55);
  const sc = add(fa, mul(sn, 0.07));
  const sp = (x: number, y: number, k = 1, z = 0): V3 => add(add(sc, add(mul(sx, x * k), mul(su, y * k))), mul(sn, z));
  const kite = (k: number, z: number) => [sp(-0.16, 0.14, k, z), sp(-0.1, 0.2, k, z), sp(0.1, 0.2, k, z), sp(0.16, 0.14, k, z), sp(0.15, -0.04, k, z), sp(0, -0.3, k, z), sp(-0.15, -0.04, k, z)].reverse();
  const sf = facing(sn);
  cv.poly('shieldRim', M.gold, kite(1.1, -0.004), { back: M.leather, bias: 0.04 });
  const face = cv.poly('shield', M.steel, kite(1, 0.004), { back: M.leather, bias: 0.045 });
  if (face.front && sf > 0.2) {
    cv.decal('shieldSun', glow > 0.3 ? M.goldGlow : M.gold, sp(0, 0.03, 1, 0.01), sf > 0.5 ? SUN : SUN_SMALL, SUN_KEY, { depthBias: 0.06, emis: 0.3 + glow * 0.6 });
  }
  return r;
}

// ------------------------------------------------------------------ animation
export interface AnimSpec {
  frames: number;
  loop: boolean;
  /** pose at t in [0,1) (loops) or [0,1] (one-shots) */
  pose: (t: number) => Pose;
  /** wind for cape / plume (world units/s of travel) */
  travel?: number;
  /** one-shot duration in seconds (for the secondary-motion springs) */
  dur: number;
}

const S = (t: number) => Math.sin(t * Math.PI * 2);
const C = (t: number) => Math.cos(t * Math.PI * 2);

// guard stance used as the rest pose of most actions
const GUARD = BASE;

function idle(t: number): Pose {
  const br = S(t); // breathing
  return offset(GUARD, {
    pelvis: [0, -0.008 - 0.008 * C(t), 0],
    lean: 1.5 * br,
    headPitch: -1.5 * br,
    handR: [0, 0.012 * S(t + 0.15), 0],
    handL: [0, 0.01 * S(t + 0.1), 0],
    sword: [0, 0.03 * S(t + 0.2), 0],
    shieldN: [0, 0, 0],
    headYaw: 4 * S(t * 1 + 0.3),
    cape: 0.03 * S(t + 0.4),
  });
}

/** run cycle: feet planted while in contact (stride = travel per half cycle, no skating), low clean foot arcs */
const STRIDE = 0.56;
function run(t: number): Pose {
  const foot = (ph: number, side: number): [V3, number] => {
    const q = ((ph % 1) + 1) % 1;
    if (q < 0.5) {
      // stance: flat on the ground, slides back at exactly the travel speed
      const k = q / 0.5;
      return [[side * 0.1, ANKLE, STRIDE / 2 - STRIDE * k], k > 0.7 ? (k - 0.7) * 60 : 0];
    }
    // swing: peel the heel, carry the foot low and forward, reach and plant
    const k = (q - 0.5) / 0.5;
    const z = -STRIDE / 2 + STRIDE * E.smooth(k);
    const lift = Math.sin(Math.min(1, k * 1.15) * Math.PI);
    return [[side * 0.1, ANKLE + 0.1 * lift, z], k < 0.4 ? 18 * (1 - k / 0.4) : -6 * Math.sin(k * Math.PI)];
  };
  const [fR, tR] = foot(t, -1), [fL, tL] = foot(t + 0.5, 1);
  // lowest just after each contact, highest mid-stride
  const bob = -0.02 * Math.cos((t * 2 - 0.08) * Math.PI * 2);
  const sw = S(t); // + when the right foot is behind (right arm forward)
  const o = offset(GUARD, {
    pelvis: [0, -0.025 + bob, 0.02],
    footR: sub(fR, v3(GUARD, 'footR')),
    footL: sub(fL, v3(GUARD, 'footL')),
    toeR: tR,
    toeL: tL,
    lean: 6 + 1.5 * Math.cos(t * 4 * Math.PI),
    hipYaw: -6 * sw,
    twist: 7 * sw,
    roll: -1.5 * sw,
    headYaw: -3 * sw,
    handR: [-0.02, -0.04 + 0.02 * Math.abs(sw), -0.1 + 0.12 * sw],
    handL: [0.02, 0.015 * Math.cos(t * 4 * Math.PI), -0.04 - 0.05 * sw],
    shieldN: [0.1, 0, 0],
    cape: 0.5 + 0.06 * Math.cos(t * 4 * Math.PI),
  });
  // blade trails low behind, swinging gently with the arm (never into the ground)
  o.sword = [-0.18, -0.36 + 0.05 * sw, -0.9 + 0.15 * sw];
  return o;
}

const atk = track([
  { t: 0, p: {} },
  // anticipation: coil away, blade cocked high over the right shoulder
  { t: 0.3, p: { pelvis: [0.01, 0.555, -0.04], lean: -6, twist: -22, hipYaw: -6, headYaw: 18, handR: [-0.27, 1.32, -0.06], sword: [-0.35, 0.72, -0.6], handL: [0.12, 0.8, 0.26], footR: [-0.13, ANKLE, 0.02], cape: 0.1 }, e: E.out },
  // the cut: fast diagonal, lunge step
  { t: 0.42, p: { pelvis: [0, 0.55, 0.06], lean: 10, twist: 0, hipYaw: 0, headYaw: 4, handR: [-0.1, 1.08, 0.42], sword: [-0.05, 0.55, 0.84], footR: [-0.12, ANKLE + 0.05, 0.22], smear: 1 }, e: E.in },
  { t: 0.5, p: { pelvis: [0.02, 0.515, 0.12], lean: 20, twist: 16, hipYaw: 4, headYaw: -10, handR: [0.08, 0.6, 0.46], sword: [0.5, -0.42, 0.76], footR: [-0.12, ANKLE, 0.34], footL: [0.13, ANKLE, -0.1], toeL: 20, smear: 1, cape: 0.45 }, e: E.lin },
  // follow-through with overshoot
  { t: 0.62, p: { pelvis: [0.02, 0.51, 0.13], lean: 22, twist: 22, hipYaw: 5, headYaw: -14, handR: [0.22, 0.46, 0.24], sword: [0.62, -0.62, -0.2], footR: [-0.12, ANKLE, 0.34], footL: [0.13, ANKLE, -0.1], toeL: 20, smear: 0.4, cape: 0.5 }, e: E.out },
  { t: 0.8, p: { pelvis: [0.01, 0.55, 0.06], lean: 10, twist: 8, hipYaw: 2, handR: [-0.08, 0.58, 0.28], sword: [0.1, 0.1, 0.95], footR: [-0.12, ANKLE, 0.2], smear: 0, cape: 0.3 }, e: E.inOut },
  { t: 1, p: {}, e: E.inOut },
], GUARD);

const castT = track([
  { t: 0, p: {} },
  // brace: crouch behind the shield
  { t: 0.28, p: { pelvis: [0, 0.5, -0.05], lean: 14, twist: 24, hipYaw: 14, headPitch: 8, handL: [0.1, 0.78, 0.22], shieldN: [0.1, 0, 1], handR: [-0.24, 0.6, -0.08], sword: [-0.2, -0.3, -0.93], footR: [-0.14, ANKLE, -0.12], footL: [0.12, ANKLE, 0.16], cape: 0.2 }, e: E.out },
  // explode forward: shield thrust, long lunge
  { t: 0.46, p: { pelvis: [0, 0.47, 0.2], lean: 26, twist: 32, hipYaw: 18, headPitch: 10, handL: [0.05, 0.8, 0.52], shieldN: [0, 0.05, 1], handR: [-0.24, 0.62, -0.14], sword: [-0.25, -0.35, -0.9], footR: [-0.13, ANKLE, -0.24], toeR: 25, footL: [0.12, ANKLE, 0.4], cape: 0.85 }, e: E.back },
  { t: 0.75, p: { pelvis: [0, 0.48, 0.18], lean: 22, twist: 28, hipYaw: 16, headPitch: 6, handL: [0.06, 0.8, 0.48], shieldN: [0, 0.05, 1], handR: [-0.24, 0.62, -0.1], sword: [-0.25, -0.35, -0.9], footR: [-0.13, ANKLE, -0.22], toeR: 20, footL: [0.12, ANKLE, 0.38], cape: 0.55 }, e: E.inOut },
  { t: 1, p: {}, e: E.inOut },
], GUARD);

const specT = track([
  { t: 0, p: {} },
  // raise the sword to the sun, both feet planted wide
  { t: 0.32, p: { pelvis: [0, 0.6, 0], lean: -8, headPitch: -14, handR: [-0.08, 1.42, 0.06], sword: [0.02, 1, 0.08], handL: [0.24, 0.72, 0.1], shieldN: [0.6, 0, 0.7], footR: [-0.15, ANKLE, 0.04], footL: [0.15, ANKLE, -0.02], glow: 0.9, cape: 0.3 }, e: E.out },
  { t: 0.42, p: { pelvis: [0, 0.61, 0], lean: -10, headPitch: -16, handR: [-0.08, 1.46, 0.05], sword: [0.02, 1, 0.06], handL: [0.24, 0.72, 0.1], shieldN: [0.6, 0, 0.7], footR: [-0.15, ANKLE, 0.04], footL: [0.15, ANKLE, -0.02], glow: 1, cape: 0.35 }, e: E.inOut },
  // drive it into the ground: drop to one knee
  { t: 0.55, p: { pelvis: [0, 0.36, 0.02], lean: 24, headPitch: 6, handR: [-0.06, 0.5, 0.34], sword: [0.02, -1, 0.12], handL: [0.22, 0.6, 0.12], shieldN: [0.5, 0.1, 0.8], footR: [-0.12, ANKLE + 0.02, -0.34], toeR: 50, footL: [0.13, ANKLE, 0.24], glow: 1, smear: 1, smearGold: 1, cape: 0.7 }, e: E.in3 },
  { t: 0.82, p: { pelvis: [0, 0.38, 0.02], lean: 18, headPitch: 2, handR: [-0.06, 0.52, 0.32], sword: [0.02, -1, 0.1], handL: [0.22, 0.62, 0.12], shieldN: [0.5, 0.1, 0.8], footR: [-0.12, ANKLE + 0.02, -0.34], toeR: 50, footL: [0.13, ANKLE, 0.24], glow: 0.8, cape: 0.25 }, e: E.out },
  { t: 1, p: { glow: 0 }, e: E.inOut },
], GUARD);

const hitT = track([
  { t: 0, p: {} },
  { t: 0.25, p: { pelvis: [0, 0.57, -0.06], lean: -14, headPitch: -16, twist: -10, handR: [-0.26, 0.66, 0.06], handL: [0.22, 0.86, 0.1], shieldN: [0.5, 0.3, 0.8], cape: 0.4 }, e: E.out3 },
  { t: 1, p: {}, e: E.inOut },
], GUARD);

const deathT = track([
  { t: 0, p: {} },
  { t: 0.18, p: { pelvis: [0, 0.56, -0.1], lean: -18, headPitch: -20, twist: -12, handR: [-0.3, 0.64, 0.02], sword: [-0.5, -0.2, 0.8], handL: [0.24, 0.7, 0.04], shieldN: [0.8, 0.2, 0.5], cape: 0.4 }, e: E.out },
  // to the knees
  { t: 0.45, p: { pelvis: [0, 0.3, -0.02], lean: 16, headPitch: 18, twist: 6, handR: [-0.26, 0.3, 0.16], sword: [-0.4, -0.8, 0.45], handL: [0.24, 0.36, 0.1], shieldN: [0.7, 0.4, 0.5], footR: [-0.12, ANKLE, -0.32], toeR: 60, footL: [0.12, ANKLE, -0.28], toeL: 60, cape: 0.2 }, e: E.in },
  // topple forward onto the ground
  { t: 0.75, p: { pelvis: [0, 0.16, 0.05], lean: 78, headPitch: 10, twist: 10, roll: 8, handR: [-0.32, 0.08, 0.48], sword: [-0.3, -0.05, 0.95], handL: [0.3, 0.1, 0.3], shieldN: [0.2, 1, 0.1], shieldUp: [0, 0, 1], footR: [-0.12, ANKLE, -0.36], toeR: 70, footL: [0.12, ANKLE, -0.32], toeL: 70, cape: 0.1 }, e: E.in },
  { t: 0.86, p: { pelvis: [0, 0.18, 0.06], lean: 74, headPitch: 6, twist: 10, roll: 8, handR: [-0.32, 0.1, 0.5], sword: [-0.3, -0.05, 0.95], handL: [0.3, 0.12, 0.3], shieldN: [0.2, 1, 0.1], shieldUp: [0, 0, 1], footR: [-0.12, ANKLE, -0.36], toeR: 70, footL: [0.12, ANKLE, -0.32], toeL: 70, cape: 0.05 }, e: E.out },
  { t: 1, p: { pelvis: [0, 0.16, 0.06], lean: 78, headPitch: 10, twist: 10, roll: 8, handR: [-0.32, 0.08, 0.5], sword: [-0.3, -0.05, 0.95], handL: [0.3, 0.1, 0.3], shieldN: [0.2, 1, 0.1], shieldUp: [0, 0, 1], footR: [-0.12, ANKLE, -0.36], toeR: 70, footL: [0.12, ANKLE, -0.32], toeL: 70, cape: 0.05 }, e: E.inOut },
], GUARD);

function victory(t: number): Pose {
  const b = S(t);
  return offset(GUARD, {
    pelvis: [0, 0.01 + 0.012 * C(t * 2), 0],
    lean: -6 + 1.5 * b,
    headPitch: -12,
    handR: [0.07, 0.83 + 0.02 * S(t * 2), -0.08],
    sword: [0.12, 0.6, -0.9 + 0.05 * b],
    handL: [0.08, -0.1, -0.12],
    shieldN: [0.5, -0.1, -0.2],
    footR: [-0.04, 0, 0.0],
    footL: [0.04, 0, 0.04],
    glow: 0.55 + 0.35 * S(t),
    cape: 0.3 + 0.12 * S(t + 0.25),
    capeSide: 0.5 * S(t),
  });
}

export const ANIMS: Record<string, AnimSpec> = {
  idle: { frames: 12, loop: true, pose: idle, dur: 1.6 },
  run: { frames: 12, loop: true, pose: run, travel: 2.2, dur: 0.5 },
  attack: { frames: 14, loop: false, pose: atk, dur: 0.85 },
  cast: { frames: 16, loop: false, pose: castT, dur: 0.9 },
  special: { frames: 22, loop: false, pose: specT, dur: 1.4 },
  hit: { frames: 6, loop: false, pose: hitT, dur: 0.22 },
  death: { frames: 18, loop: false, pose: deathT, dur: 0.9 },
  victory: { frames: 16, loop: true, pose: victory, dur: 1.8 },
};

/** blade-tip positions shortly before t (for smears) */
export function tipTrail(spec: AnimSpec, t: number, n = 4, span = 0.08): V3[] {
  const out: V3[] = [];
  for (let i = 0; i < n; i++) {
    const tt = Math.max(0, t - (span * i) / (n - 1));
    out.push(solve(spec.pose(tt)).tip);
  }
  return out;
}

export const CELL = { w: 128, h: 132, ax: 64, ay: 94 };
export const PPU = 33;
export { M as MATS };
void len;


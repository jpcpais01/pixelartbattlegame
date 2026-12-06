/**
 * Shape kit: armour, headgear and props that change a hero's silhouette.
 *
 * Every piece is fitted to the rig the hero's draw just solved (humanoid
 * LAST), so it rides the torso/head/hip frames through every frame of every
 * animation and every facing, and is depth-tested against the hero's own
 * layers (a pauldron sits over the shoulder, a fin behind the head, wings and
 * blades behind the back).
 *
 * Local axes: torso frame Rc (x = hero's left, y = up, z = forward), head
 * frame Rh, hip frame Rp. Right-hand side is local -x.
 */
import { add, sub, mul, norm, apply, cross, mat, type Mat, type V3, type Canvas } from '../core';
import { LAST, hpt, cpt, ppt, cape as capeH, strand, flow, ring, type Rig } from '../humanoid';
import type { ExtraCtx } from './kit';

const TAU = Math.PI * 2;
const rig = (): Rig => {
  if (!LAST.r) throw new Error('shape kit: no rig solved');
  return LAST.r;
};
const S = (r: Rig) => r.b.shoulder / 0.2;

/** shoulder armour: layered plates, optional spikes / fins / gems */
export function pauldrons(cv: Canvas, m: Mat, o: { r?: number; flare?: number; up?: number; out?: number; layers?: number; spikes?: number; spikeLen?: number; spikeM?: Mat; spikeW?: number; rim?: Mat; fin?: number; tilt?: number } = {}) {
  const r = rig(), k = S(r);
  const R = (o.r ?? 0.085) * k * 1.18;
  for (const s of [-1, 1]) {
    const sh = s < 0 ? r.shR : r.shL;
    const c = add(sh, apply(r.Rc, [s * (o.out ?? 0.02) * k, (o.up ?? 0.025) * k, -0.005]));
    cv.ellipsoid('pauld' + s, m, c, [R * (o.flare ?? 1.15), R * 0.72, R], r.Rc, { bias: 0.02 });
    if (o.rim) cv.ellipsoid('pauldRim' + s, o.rim, add(c, apply(r.Rc, [s * R * 0.25, -R * 0.45, 0])), [R * (o.flare ?? 1.15) * 0.95, R * 0.28, R * 0.92], r.Rc, { bias: 0.022 });
    for (let l = 1; l < (o.layers ?? 1); l++) {
      const cl = add(c, apply(r.Rc, [s * R * 0.35 * l, -R * 0.55 * l, 0]));
      cv.ellipsoid('pauldL' + s + l, l % 2 && o.rim ? o.rim : m, cl, [R * (1.05 - l * 0.12), R * 0.42, R * (0.95 - l * 0.08)], r.Rc, { bias: 0.021 + l * 0.001 });
    }
    const n = o.spikes ?? 0;
    for (let i = 0; i < n; i++) {
      const a = n === 1 ? 0 : (i / (n - 1) - 0.5) * 1.3;
      const dir = norm(apply(r.Rc, [s * (0.55 + Math.abs(a) * 0.3), 0.85, a * 0.9 - 0.05]));
      const base = add(c, mul(dir, R * 0.55));
      cv.capsule('pspike' + s + i, o.spikeM ?? m, base, add(base, mul(dir, (o.spikeLen ?? 0.09) * k * 1.4 * (1 - Math.abs(a) * 0.35))), (o.spikeW ?? 0.024) * k, 0.004, { bias: 0.018 });
    }
    if (o.fin) {
      // a swept fin rising off the shoulder (wing-guard)
      const base = add(c, apply(r.Rc, [s * R * 0.4, R * 0.3, -R * 0.2]));
      const pts: V3[] = [base, add(base, apply(r.Rc, [s * 0.05 * k, o.fin * k, -0.05])), add(base, apply(r.Rc, [s * 0.11 * k, o.fin * 0.55 * k, -0.08])), add(base, apply(r.Rc, [s * 0.08 * k, 0, -0.04]))];
      cv.poly('pfin' + s, o.spikeM ?? m, pts, { bias: 0.015 });
    }
  }
}

/** ridge crest over the helm, front to back (mohawk, fin, plume blade) */
export function crest(cv: Canvas, m: Mat, o: { h?: number; len?: number; w?: number; n?: number; y?: number; sweep?: number } = {}) {
  const r = rig();
  const n = o.n ?? 6, H = o.h ?? 0.09, L = o.len ?? 1;
  for (let i = 0; i < n; i++) {
    const k = i / (n - 1);
    const phi = 0.55 - k * 1.9 * L; // angle from the crown: + forehead, - back of the head
    const base = hpt(r, 0, (o.y ?? 0) + Math.cos(phi) * 0.14, Math.sin(phi) * 0.14);
    const tall = H * Math.sin(Math.PI * (0.15 + k * 0.85)) * (1 + (o.sweep ?? 0.4) * k);
    const tip = add(base, apply(r.Rh, [0, tall, -tall * (o.sweep ?? 0.4)]));
    cv.capsule('crest' + i, m, base, tip, (o.w ?? 0.022), 0.006, { bias: -0.004 });
  }
}

/** swept wings on the sides of the helm */
export function helmWings(cv: Canvas, m: Mat, edge: Mat, o: { size?: number; y?: number; n?: number } = {}) {
  const r = rig();
  const sz = (o.size ?? 0.14) * 1.5, n = o.n ?? 3;
  for (const s of [-1, 1]) {
    const root = hpt(r, s * 0.14, (o.y ?? 0.03), -0.02);
    for (let i = 0; i < n; i++) {
      const k = i / Math.max(1, n - 1);
      const dir = norm(apply(r.Rh, [s * (0.45 - k * 0.15), 0.75 - k * 0.45, -0.5 - k * 0.2]));
      const tip = add(root, mul(dir, sz * (1 - k * 0.3)));
      const perp = norm(cross(dir, apply(r.Rh, [s, 0, 0])));
      const w = 0.05 * (1 - k * 0.2);
      cv.poly('hwing' + s + i, i % 2 ? edge : m, [add(root, mul(perp, w * 0.4)), add(add(root, mul(dir, sz * 0.5)), mul(perp, w)), tip, add(add(root, mul(dir, sz * 0.5)), mul(perp, -w * 0.4))], { bias: -0.01 - i * 0.002 });
    }
  }
}

/** branching antlers */
export function antlers(cv: Canvas, m: Mat, o: { len?: number; w?: number; tines?: number; spread?: number; tip?: Mat; y?: number } = {}) {
  const r = rig();
  const L = (o.len ?? 0.26) * 1.4, W = (o.w ?? 0.022) * 1.2;
  for (const s of [-1, 1]) {
    let p = hpt(r, s * 0.1, (o.y ?? 0.1), -0.03);
    const seg = 4;
    for (let i = 0; i < seg; i++) {
      const k = i / seg;
      const dir = norm(apply(r.Rh, [s * (o.spread ?? 0.7) * (1 - k * 0.4), 0.8 + k * 0.3, -0.25]));
      const q = add(p, mul(dir, L / seg));
      cv.capsule('ant' + s + i, m, p, q, W * (1 - k * 0.5), W * (1 - (k + 0.25) * 0.5), { bias: -0.006 });
      if (i > 0 && i <= (o.tines ?? 3)) {
        const td = norm(apply(r.Rh, [s * 0.15, 0.9, i % 2 ? 0.35 : -0.45]));
        const tt = add(q, mul(td, L * 0.32 * (1 - k * 0.3)));
        cv.capsule('tine' + s + i, o.tip && i === seg - 1 ? o.tip : m, q, tt, W * 0.6, 0.005, { bias: -0.006 });
        if (o.tip) cv.capsule('tineTip' + s + i, o.tip, add(tt, mul(td, -0.02)), tt, 0.01, 0.006, { bias: -0.004 });
      }
      p = q;
    }
  }
}

/** a pointed hood over the head (drawn as a slightly larger shell, open at the face) */
export function hood(cv: Canvas, m: Mat, o: { r?: number; tip?: number; inner?: Mat } = {}) {
  const r = rig();
  const R = o.r ?? 0.172;
  cv.ellipsoid('hood', m, hpt(r, 0, 0.015, -0.035), [R, R * 1.02, R * 0.95], r.Rh, { bias: -0.01 });
  const t0 = hpt(r, 0, 0.1, -0.1);
  cv.capsule('hoodTip', m, t0, hpt(r, 0, 0.18 + (o.tip ?? 0.08), -0.24 - (o.tip ?? 0.08)), 0.07, 0.01, { bias: -0.012 });
}

/** wide conical hat (straw hat, witch hat, wizard) */
export function hat(cv: Canvas, m: Mat, o: { brim?: number; h?: number; tip?: number; y?: number; band?: Mat; bend?: number } = {}) {
  const r = rig();
  const B = o.brim ?? 0.26, Hh = o.h ?? 0.12;
  const c = hpt(r, 0, (o.y ?? 0.1), -0.01);
  cv.ellipsoid('hatBrim', m, c, [B, 0.018, B * 0.95], r.Rh, { bias: 0.01 });
  // stacked cone
  const n = 5;
  for (let i = 0; i < n; i++) {
    const k = i / (n - 1);
    const rr = (o.tip ?? 0.12) * (1 - k) + 0.012;
    const bend = (o.bend ?? 0) * k * k;
    cv.ellipsoid('hatCone' + i, m, add(c, apply(r.Rh, [0, 0.02 + Hh * k, -bend])), [rr, Hh / n * 0.9, rr], r.Rh, { bias: 0.009 });
  }
  if (o.band) ring(cv, 'hatBand', o.band, add(c, apply(r.Rh, [0, 0.03, 0])), apply(r.Rh, [1, 0, 0]), apply(r.Rh, [0, 0, 1]), (o.tip ?? 0.12) * 0.95, 0.012, { segs: 14, bias: 0.012 });
}

/** a ring of spikes, feathers or fur tufts around the neck/shoulders */
export function collar(cv: Canvas, m: Mat, o: { n?: number; r?: number; len?: number; w?: number; y?: number; back?: boolean; up?: number; out?: number } = {}) {
  const r = rig(), k = S(r);
  const n = o.n ?? 9, R = (o.r ?? 0.13) * k;
  for (let i = 0; i < n; i++) {
    const a = o.back ? Math.PI * (0.05 + 0.9 * (i / (n - 1))) : (i / n) * TAU;
    const lx = Math.cos(a), lz = -Math.sin(a);
    if (!o.back && lz > 0.55) continue; // keep the face clear
    const base = cpt(r, lx * R, 0.16 + (o.y ?? 0), lz * R * 0.8);
    const dir = norm(apply(r.Rc, [lx * (o.out ?? 0.55), o.up ?? 0.85, lz * 0.5]));
    cv.capsule('col' + i, m, base, add(base, mul(dir, (o.len ?? 0.09) * k * 1.6 * (i % 2 ? 0.8 : 1))), (o.w ?? 0.026) * k * 1.2, 0.005, { bias: -0.004 });
  }
}

/** a fan of blades / feathers / crystal shards behind the back */
export function backFan(cv: Canvas, m: Mat, c: ExtraCtx, o: { n?: number; len?: number; spread?: number; y?: number; w?: number; edge?: Mat; float?: number; dist?: number; hilt?: Mat } = {}) {
  const r = rig(), k = S(r);
  const n = o.n ?? 5, L = (o.len ?? 0.32) * k * 1.9, spread = (o.spread ?? 120) * Math.PI / 180;
  const bob = Math.sin(c.t * TAU) * (o.float ?? 0.015);
  const root = cpt(r, 0, (o.y ?? 0.06) + bob, -(o.dist ?? 0.16));
  for (let i = 0; i < n; i++) {
    const a = -spread / 2 + spread * (n === 1 ? 0.5 : i / (n - 1));
    const dir = norm(apply(r.Rc, [Math.sin(a), Math.cos(a), -0.25]));
    const b = add(root, mul(dir, 0.08 * k));
    const len = L * (1 - Math.abs(a) / spread * 0.45);
    cv.capsule('fan' + i, i % 2 && o.edge ? o.edge : m, b, add(b, mul(dir, len)), (o.w ?? 0.03) * k * 1.3, 0.005, { bias: -0.06 });
    if (o.hilt) cv.capsule('fanHilt' + i, o.hilt, add(b, mul(dir, -0.02)), add(b, mul(dir, 0.03)), 0.022 * k, 0.022 * k, { bias: -0.058 });
  }
}

/** a vertical ring behind the back with spokes (mandala, sun disc, gear) */
export function mandala(cv: Canvas, m: Mat, c: ExtraCtx, o: { r?: number; y?: number; spokes?: number; teeth?: number; w?: number; spin?: number; inner?: Mat; dist?: number } = {}) {
  const r = rig(), k = S(r);
  const R = (o.r ?? 0.28) * k * 1.5;
  const ctr = cpt(r, 0, o.y ?? 0.12, -(o.dist ?? 0.2));
  const u = apply(r.Rc, [1, 0, 0]), v = apply(r.Rc, [0, 1, 0]);
  ring(cv, 'mand', m, ctr, u, v, R, (o.w ?? 0.016) * 1.4, { segs: 30, bias: -0.08 });
  const sp = c.t * TAU * (o.spin ?? 0.25);
  const ns = o.spokes ?? 0;
  for (let i = 0; i < ns; i++) {
    const a = (i / ns) * TAU + sp;
    const d = add(mul(u, Math.cos(a)), mul(v, Math.sin(a)));
    cv.capsule('mspoke' + i, o.inner ?? m, add(ctr, mul(d, R * 0.35)), add(ctr, mul(d, R * (i % 2 ? 0.8 : 1.28))), 0.012, 0.004, { bias: -0.082 });
  }
  const nt = o.teeth ?? 0;
  for (let i = 0; i < nt; i++) {
    const a = (i / nt) * TAU - sp;
    const d = add(mul(u, Math.cos(a)), mul(v, Math.sin(a)));
    cv.capsule('mtooth' + i, m, add(ctr, mul(d, R)), add(ctr, mul(d, R + 0.035)), 0.02, 0.016, { bias: -0.081 });
  }
  if (o.inner) ring(cv, 'mandIn', o.inner, ctr, u, v, R * 0.55, 0.01, { segs: 18, bias: -0.079 });
}

/** a tail from the base of the spine */
export function tail(cv: Canvas, m: Mat, c: ExtraCtx, o: { len?: number; w?: number; tip?: Mat; curl?: number; n?: number; side?: number; name?: string; phase?: number } = {}) {
  const r = rig();
  const n = o.n ?? 6, L = (o.len ?? 0.45) * 1.4;
  let p = ppt(r, LAST.p!, 0, -0.02, -0.1);
  for (let i = 0; i < n; i++) {
    const k = i / n;
    const sw = Math.sin((c.t + k * 0.5 + (o.phase ?? 0)) * TAU) * 0.35 * k + (o.side ?? 0) * (0.3 + k * 0.6);
    const dir = norm(apply(r.Rp, [sw, -0.45 + k * (o.curl ?? 1.2), -1]));
    const q = add(p, mul(dir, L / n));
    cv.capsule((o.name ?? 'tail') + i, i >= n - 1 && o.tip ? o.tip : m, p, q, (o.w ?? 0.04) * (1 - k * 0.7), (o.w ?? 0.04) * (1 - (k + 1 / n) * 0.7), { bias: -0.02 });
    p = q;
  }
}

/** armoured skirt plates (tassets) hanging from the hips */
export function tassets(cv: Canvas, m: Mat, o: { n?: number; len?: number; w?: number; rim?: Mat; y?: number } = {}) {
  const r = rig(), k = S(r);
  const n = o.n ?? 5;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + Math.PI / 2;
    const lx = Math.cos(a) * 0.13 * k, lz = Math.sin(a) * 0.11 * k;
    const top = ppt(r, LAST.p!, lx, (o.y ?? 0.02), lz);
    const bot = ppt(r, LAST.p!, lx * 1.45, (o.y ?? 0.02) - (o.len ?? 0.17) * k, lz * 1.45);
    cv.capsule('tass' + i, i % 2 && o.rim ? o.rim : m, top, bot, (o.w ?? 0.05) * k, (o.w ?? 0.05) * k * 0.8, { bias: 0.004 });
  }
}

/** knee guards with a forward spike */
export function kneeSpikes(cv: Canvas, m: Mat, o: { len?: number; w?: number } = {}) {
  const r = rig();
  for (const kn of [r.knR, r.knL]) {
    const f = apply(r.Rp, [0, 0.35, 1]);
    const b = add(kn, mul(f, 0.035));
    cv.ellipsoid('knee' + kn[0], m, b, [0.05, 0.045, 0.04], r.Rp, { bias: 0.02 });
    cv.capsule('kneeS' + kn[0], m, b, add(b, mul(norm(f), o.len ?? 0.07)), o.w ?? 0.022, 0.004, { bias: 0.02 });
  }
}

/** a cape from the shoulders, fitted to the solved rig */
export function cloak(cv: Canvas, outer: Mat, inner: Mat, o: { len?: number; w0?: number; w1?: number; tattered?: boolean; top?: number } = {}) {
  capeH(cv, rig(), LAST.p!, outer, inner, o);
}

/** streamers / scarf tails flowing behind */
export function streamers(cv: Canvas, m: Mat, c: ExtraCtx, o: { n?: number; len?: number; w?: number; from?: 'neck' | 'waist' | 'head'; spread?: number } = {}) {
  const r = rig(), p = LAST.p!;
  const n = o.n ?? 2;
  for (let i = 0; i < n; i++) {
    const s = n === 1 ? 0 : (i / (n - 1) - 0.5) * 2;
    const root = o.from === 'waist' ? ppt(r, p, s * 0.08, 0.02, -0.1) : o.from === 'head' ? hpt(r, s * 0.06, 0.02, -0.14) : cpt(r, s * 0.06, 0.15, -0.1);
    const pts = flow(r, p, root, { len: (o.len ?? 0.4) * 1.5, n: 7, dir: apply(r.Rc, [s * (o.spread ?? 0.3), -0.35, -1]), back: 0.6, side: s * 0.3, wave: 0.05, t: c.t, phase: i * 0.37 });
    strand(cv, 'strm' + i, m, pts, o.w ?? 0.028, (o.w ?? 0.028) * 0.5, { bias: -0.03 });
  }
}

/** a bigger blade drawn over the hero's weapon (hand -> tip, extended) */
export function bladeOver(cv: Canvas, P: Record<string, V3>, m: Mat, o: { from?: string; to?: string; ext?: number; w0?: number; w1?: number; teeth?: number; toothM?: Mat; guard?: Mat; guardW?: number; start?: number } = {}) {
  const a = P[o.from ?? 'handR'], b = P[o.to ?? 'tip'];
  if (!a || !b) return;
  const d = sub(b, a);
  const L = Math.hypot(d[0], d[1], d[2]);
  if (L < 0.12) return;
  const dir = mul(d, 1 / L);
  const s0 = add(a, mul(dir, (o.start ?? 0.08)));
  const end = add(a, mul(dir, L * (o.ext ?? 1.15)));
  cv.capsule('bOver', m, s0, end, o.w0 ?? 0.04, o.w1 ?? 0.008, { bias: 0.012, snapEnds: false });
  const side = norm(cross(dir, [0, 0, 1]));
  const n = o.teeth ?? 0;
  for (let i = 0; i < n; i++) {
    const k = 0.2 + 0.7 * (i / Math.max(1, n - 1));
    const at = add(s0, mul(sub(end, s0), k));
    for (const sg of [-1, 1]) cv.capsule('tooth' + i + sg, o.toothM ?? m, at, add(add(at, mul(side, sg * ((o.w0 ?? 0.04) * (1 - k * 0.6) + 0.03))), mul(dir, -0.03)), 0.014, 0.003, { bias: 0.011, snapEnds: false });
  }
  if (o.guard) cv.capsule('bGuard', o.guard, add(s0, mul(side, -(o.guardW ?? 0.07))), add(s0, mul(side, o.guardW ?? 0.07)), 0.02, 0.02, { bias: 0.013 });
}

/** a head ornament: a glowing disc of rays behind the head (sun crown) */
export function sunRays(cv: Canvas, m: Mat, c: ExtraCtx, o: { n?: number; r0?: number; r1?: number; y?: number; w?: number; spin?: number } = {}) {
  const r = rig();
  const ctr = hpt(r, 0, o.y ?? 0.04, -0.12);
  const u = apply(r.Rh, [1, 0, 0]), v = apply(r.Rh, [0, 1, 0]);
  const n = o.n ?? 10;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + c.t * TAU * (o.spin ?? 0);
    if (Math.sin(a) < -0.35) continue;
    const d = add(mul(u, Math.cos(a)), mul(v, Math.sin(a)));
    const long = i % 2 ? 0.75 : 1;
    cv.capsule('ray' + i, m, add(ctr, mul(d, (o.r0 ?? 0.15) * 1.2)), add(ctr, mul(d, (o.r1 ?? 0.3) * 1.6 * long)), (o.w ?? 0.022) * 1.3, 0.005, { bias: -0.05 });
  }
}

/** big claws / gauntlet on a hand */
export function gauntlet(cv: Canvas, P: Record<string, V3>, m: Mat, o: { hand?: string; r?: number; claws?: number; clawM?: Mat; len?: number } = {}) {
  const r = rig();
  const h = P[o.hand ?? 'handR'];
  if (!h) return;
  cv.ellipsoid('gaunt' + (o.hand ?? 'R'), m, h, [o.r ?? 0.05, o.r ?? 0.05, o.r ?? 0.05], r.Rc, { bias: 0.02 });
  const n = o.claws ?? 0;
  for (let i = 0; i < n; i++) {
    const dir = norm(apply(r.Rc, [(i - (n - 1) / 2) * 0.35, -0.6, 0.8]));
    cv.capsule('claw' + (o.hand ?? 'R') + i, o.clawM ?? m, add(h, mul(dir, 0.03)), add(h, mul(dir, o.len ?? 0.09)), 0.012, 0.003, { bias: 0.021 });
  }
}

/** spiked plates down the spine (dragon, crystal ridge) */
export function spineRidge(cv: Canvas, m: Mat, o: { n?: number; h?: number; w?: number } = {}) {
  const r = rig();
  const n = o.n ?? 5;
  for (let i = 0; i < n; i++) {
    const k = i / (n - 1);
    const base = cpt(r, 0, 0.16 - k * 0.38, -0.12 + k * 0.02);
    const dir = norm(apply(r.Rc, [0, 0.55, -1]));
    cv.capsule('ridge' + i, m, base, add(base, mul(dir, (o.h ?? 0.09) * (1 - Math.abs(k - 0.3) * 0.8))), o.w ?? 0.026, 0.004, { bias: -0.02 });
  }
}

/** a plated mask / visor plate over the face */
export function faceplate(cv: Canvas, m: Mat, o: { w?: number; h?: number; y?: number; eye?: Mat } = {}) {
  const r = rig();
  cv.ellipsoid('fplate', m, hpt(r, 0, (o.y ?? -0.02), 0.11), [o.w ?? 0.13, o.h ?? 0.1, 0.06], r.Rh, { bias: 0.03 });
  if (o.eye) for (const s of [-1, 1]) cv.capsule('fpEye' + s, o.eye, hpt(r, s * 0.03, 0.0, 0.17), hpt(r, s * 0.08, 0.01, 0.15), 0.012, 0.01, { bias: 0.05 });
}

export { hpt, cpt, ppt };

/** a rig point (shoulders, elbows, hips, knees...) of the last solve */
export const rp = (k: 'shR' | 'shL' | 'elR' | 'elL' | 'hipR' | 'hipL' | 'knR' | 'knL' | 'neck' | 'pelvis' | 'chest' | 'head'): V3 => rig()[k] as V3;

/** a glowing orb or gem on a point (staff head, lantern) */
export function orbAt(cv: Canvas, at: V3 | undefined, m: Mat, o: { r?: number; ring?: Mat; c?: ExtraCtx } = {}) {
  if (!at) return;
  const R = o.r ?? 0.045;
  cv.ellipsoid('orbAt', m, at, [R, R, R], undefined, { bias: 0.03 });
  if (o.ring) {
    const a = (o.c?.t ?? 0) * TAU;
    ring(cv, 'orbAtRing', o.ring, at, [Math.cos(a), 0, Math.sin(a)], [0, 1, 0], R * 1.7, 0.008, { segs: 12, bias: 0.031 });
  }
}

export const metal = (t: string[], o: Partial<Mat> = {}) => mat(t, 'metal', o);
export const cloth = (t: string[], o: Partial<Mat> = {}) => mat(t, 'cloth', o);
export const soft = (t: string[], o: Partial<Mat> = {}) => mat(t, 'soft', o);

import { Battle } from '../src/sim/battle';
const specs: any[] = [];
const A = [['garrick',3,5],['garrick',1,5],['sol',2,7],['mirelle',4,7],['valka',5,5]];
const B = [['korrin',3,5],['lirael',1,5],['seren',5,5],['astra',2,7],['vex',4,7]];
let uid = 1;
for (const [h,c,r] of A) specs.push({ uid: uid++, hero: h, star: 1, team: 0, col: c, row: r, augments: [] });
for (const [h,c,r] of B) specs.push({ uid: uid++, hero: h, star: 1, team: 1, col: 6-(c as number), row: 7-(r as number), augments: [] });
const b = new Battle(specs, 7);
const u = b.units[0], u2 = b.units[1];
for (let t = 0; t < 120; t++) { b.step(); if (t % 3 === 0) console.log(t, b.byId.get(u2.target)?.hero, u2.action?.slot, [u,u2].map(x => `${x.x.toFixed(2)},${x.z.toFixed(2)} v=${Math.hypot(x.vx,x.vz).toFixed(2)} f=${(Math.atan2(x.fx,x.fz)*57.3).toFixed(0)}`).join(' | ')); }

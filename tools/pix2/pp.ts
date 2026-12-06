import { HEROES2 } from './heroes';
const [id, an, t] = process.argv.slice(2);
const p = HEROES2[id].anims[an].sample(+t);
for (const k of ['pel','hR','hL','aim','sw','gl','st','br','fR','fL','yaw','lean']) if (p[k] !== undefined) console.log(k, JSON.stringify(p[k]));

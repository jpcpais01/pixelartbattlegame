import { heroArg } from './heroes';
import { strandsFor } from './hero';
import { stabilise, residual } from './zfix';
const { H, key } = heroArg(process.argv[2]);
const ST = strandsFor(H);
let found = 0, left: string[] = [];
for (const an of Object.keys(H.anims)) for (let d = 0; d < 8; d++) { const r = stabilise(H, an, d, ST); found += r.found; left.push(...residual(H, an, d, ST, r.zo)); }
console.log(key, 'flips found', found, 'left', left.length); for (const l of left.slice(0, Number(process.env.N ?? 12))) console.log('  ', l);

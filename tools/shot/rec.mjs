// Record a deterministic video of the lab (or app) by stepping frames manually.
// Usage: node tools/shot/rec.mjs "<url>" <out.mp4> [seconds=12] [fps=30] [w=390] [h=844] [dpr=2] [skip=0]
//   url must point at a running `vite preview`/dev server; page must expose window.__frame(dt).
//   skip = seconds to fast-forward (stepped, not recorded) before recording.
// Frames are captured from the page (canvas + DOM HUD) with page.screenshot, then encoded with ffmpeg.
import { createRequire } from 'node:module';
import { mkdirSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
const { chromium } = createRequire(import.meta.url)('playwright');
const [url, out, secs = 12, fps = 30, w = 390, h = 844, dpr = 2, skip = 0] = process.argv.slice(2);
const dir = `/tmp/rec-${process.pid}`;
mkdirSync(dir, { recursive: true });
const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: +w, height: +h }, deviceScaleFactor: +dpr });
p.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') console.log('[console]', m.type(), m.text().slice(0, 300)); });
p.on('pageerror', (e) => console.log('[pageerror]', e.message));
await p.goto(url);
await p.waitForFunction(() => typeof window.__frame === 'function', null, { timeout: 60000 });
await p.evaluate(() => { window.__manual = true; });
const dt = 1 / +fps;
const skipN = Math.round(+skip * +fps);
for (let i = 0; i < skipN; i += 10) await p.evaluate(([n, d]) => { for (let k = 0; k < n; k++) window.__frame(d); }, [Math.min(10, skipN - i), dt]);
const n = Math.round(+secs * +fps);
for (let i = 0; i < n; i++) {
  await p.evaluate((d) => window.__frame(d), dt);
  await p.screenshot({ path: `${dir}/f${String(i).padStart(5, '0')}.png` });
}
await b.close();
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(fps), '-i', `${dir}/f%05d.png`, '-vf', 'scale=trunc(iw/2)*2:trunc(ih/2)*2', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '18', out]);
rmSync(dir, { recursive: true, force: true });
console.log('wrote', out, n, 'frames');

// Record a frame-stepped video WITH the game's sound effects mixed offline from the designed bank.
// Usage: node tools/shot/rec-audio.mjs "<url>" <out.mp4> [seconds=12] [fps=30] [w=390] [h=844] [dpr=2]
// Needs /tmp/sfxwav from `python3 tools/sfx/synth.py --wav-dir /tmp/sfxwav`.
import { createRequire } from 'node:module';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
const { chromium } = createRequire(import.meta.url)('playwright');
const [url, out, secs = 12, fps = 30, w = 390, h = 844, dpr = 2] = process.argv.slice(2);
const dir = `/tmp/reca-${process.pid}`;
mkdirSync(dir, { recursive: true });
const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: +w, height: +h }, deviceScaleFactor: +dpr });
p.on('pageerror', (e) => console.log('[pageerror]', e.message));
await p.goto(url);
await p.waitForFunction(() => typeof window.__frame === 'function', null, { timeout: 60000 });
await p.evaluate(() => { window.__manual = true; window.__sfxLog = []; for (let k = 0; k < 2; k++) window.__frame(1 / 30); });
const pre = +(process.env.PRE ?? 0); await p.evaluate((pre) => { for (let i = 0; i < 3000 && (window.__stage.battle?.tick ?? 0) < pre && !window.__stage.battle?.events.some((e) => e.type === "legendary"); i++) window.__frame(1 / 30); window.__sfxLog = []; }, pre);
await p.waitForTimeout(1500);
const n = Math.round(+secs * +fps);
for (let i = 0; i < n; i++) {
  await p.evaluate(([d, i]) => { window.__sfxFrame = i; window.__frame(d); }, [1 / +fps, i]);
  await p.screenshot({ path: `${dir}/f${String(i).padStart(5, '0')}.png` });
}
const log = await p.evaluate(() => window.__sfxLog);
await b.close();
writeFileSync(`${dir}/sfx.json`, JSON.stringify({ fps: +fps, secs: +secs, log }));
execFileSync('python3', ['tools/shot/mix_sfx.py', `${dir}/sfx.json`, `${dir}/audio.wav`], { stdio: 'inherit' });
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(fps), '-i', `${dir}/f%05d.png`, '-i', `${dir}/audio.wav`, '-vf', 'scale=trunc(iw/2)*2:trunc(ih/2)*2', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '20', '-c:a', 'aac', '-b:a', '160k', '-shortest', out]);
rmSync(dir, { recursive: true, force: true });
console.log('wrote', out, n, 'frames', log.length, 'sounds');

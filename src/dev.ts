/**
 * Dev lab: stage a specific battle from URL params so effects and cutscenes
 * can be judged frame by frame.
 *
 *   ?lab                      random 5v5
 *   ?lab&a=halvard,sayo&b=rook  explicit teams (team a = player side, bottom)
 *   &star=2                   star level for every unit (or a=halvard:3)
 *   &aug=starfall             give the first unit of team a this augment (comma list ok; @i picks unit i)
 *   &seed=7                   battle seed
 *   &speed=1                  playback speed
 *   &preview                  in-app battle preview: only the teams' atlases load, unit 1 gets
 *                             its ability and special early, titles use the rune font
 *
 * Recording hooks: window.__manual = true stops the RAF loop; call
 * window.__frame(dt) to advance and render exactly one frame.
 */
import { Renderer } from './render/renderer';
import { loadSheets } from './render/sprites';
import { Stage } from './view/stage';
import { Battle, type UnitSpec } from './sim/battle';
import { HERO_IDS, type HeroId } from './data/heroes';
import { Rng } from './sim/rng';
import { classCounts } from './sim/traits';
import { Callouts } from './ui/typer';
import { calloutColor } from './view/fx/skinned';
import { installStyle } from './ui/style';
import { HEROES } from './data/heroes';

export async function runLab(canvas: HTMLCanvasElement) {
  const q = new URLSearchParams(location.search);
  const r = new Renderer(canvas);
  const stage = new Stage(r);
  stage.reserve = { top: 40, bottom: 40, left: 0, right: 0 };
  const resize = () => {
    r.resize(innerWidth, innerHeight, devicePixelRatio || 1);
    stage.layout();
  };
  resize();
  addEventListener('resize', resize);
  const preview = q.has('preview');
  const seed = Number(q.get('seed') ?? 7);
  const rng = new Rng(seed);
  const star = Number(q.get('star') ?? 1);
  const parse = (s: string | null, n: number): { hero: HeroId; star: number }[] => {
    if (s) return s.split(',').filter(Boolean).map((t) => { const [h, st] = t.split(':'); return { hero: h as HeroId, star: Number(st ?? star) }; });
    return Array.from({ length: n }, () => ({ hero: rng.pick([...HERO_IDS]), star }));
  };
  const A = parse(q.get('a'), 5);
  const B = parse(q.get('b'), 5);
  const augs = (q.get('aug') ?? '').split(',').filter(Boolean);
  await loadSheets(r.gl, q.has('a') && q.has('b') ? [...new Set([...A, ...B].map((u) => u.hero))] : [...HERO_IDS]);
  await stage.init();
  r.warm();
  stage.layout();

  const make = () => {
    const specs: UnitSpec[] = [];
    let uid = 1;
    // front-to-back placement: melee front rows
    // &spread: game-like spacing (front line one row back, wider)
    const cellsA = q.has('spread')
      ? [[3, 5], [1, 5], [5, 5], [2, 7], [4, 7], [0, 6], [6, 6], [3, 6], [1, 7], [5, 7]]
      : [[3, 4], [2, 4], [4, 4], [1, 5], [5, 5], [3, 6], [2, 6], [4, 6], [0, 7], [6, 7]];
    A.forEach((u, i) => {
      const [col, row] = cellsA[i % cellsA.length];
      const mine = augs.filter((a) => { const [, at] = a.split('@'); return Number(at ?? 0) === i; }).map((a) => a.split('@')[0]);
      specs.push({ uid: uid++, hero: u.hero, star: u.star, team: 0, col, row, augments: mine });
    });
    B.forEach((u, i) => {
      const [col, row] = cellsA[i % cellsA.length];
      specs.push({ uid: uid++, hero: u.hero, star: u.star, team: 1, col: 6 - col, row: 7 - row, augments: [] });
    });
    const tA = classCounts(specs.filter((s) => s.team === 0));
    const tB = classCounts(specs.filter((s) => s.team === 1));
    return new Battle(specs, seed, { traits: [tA, tB] });
  };

  let battle = make();
  if (q.has('tod')) stage.setTimeOfDay(Number(q.get('tod')));
  stage.startBattle(battle);
  stage.onBattleEnd = () => {
    setTimeout(() => {
      if (w.__manual) return;
      battle = make();
      stage.startBattle(battle);
    }, 2500);
  };
  // preview: the game's own rune callouts (special names over the caster, typed cinematic titles)
  let words: Callouts | null = null;
  if (preview) {
    installStyle();
    words = new Callouts(document.getElementById('ui')!);
    stage.onTitle = (n, _s, c, d) => words!.title(n, c, d);
    stage.onSpecial = (uid, hero) => {
      const d = HEROES[hero as HeroId];
      if (d) words!.special(d.special.name, calloutColor(hero, battle.units.find((x) => x.uid === uid)?.team ?? 1), uid, () => { const p = stage.posOf(uid); return p ? stage.screenOf(p.x, p.z, p.y + 2.05) : null; });
    };
  } else stage.onTitle = (n, s, c, d) => showTitle(n, s, c, d);

  const speed = Number(q.get('speed') ?? 1);
  const w = window as unknown as { __manual?: boolean; __frame?: (dt: number) => void; __stage?: Stage; __restart?: () => void };
  w.__stage = stage;
  w.__restart = () => { battle = make(); stage.startBattle(battle); };
  let bt = 0, primed = 0, seen = battle;
  const frame = (dt: number) => {
    if (preview) {
      // the previewed unit shows off: ability, then special (and its legendary) without the usual wait
      bt += dt * speed;
      if (seen !== battle) { seen = battle; bt = 0; primed = 0; }
      const u = battle.units.find((x) => x.uid === 1);
      if (u && u.alive) {
        if (primed === 0 && bt > 1.2) { u.mana = u.stat('mana'); primed = 1; }
        if (primed === 1 && bt > 3.2) { u.special = 100; primed = 2; }
      }
    }
    stage.update(dt * speed);
    stage.render(dt * speed);
    words?.update(dt * speed);
  };
  w.__frame = frame;
  let last = performance.now();
  const loop = (now: number) => {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (!w.__manual) frame(dt);
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}

function showTitle(name: string, sub: string, color: string, dur: number) {
  const el = document.createElement('div');
  el.style.cssText = `position:fixed;left:0;right:0;top:38%;text-align:center;font:700 28px monospace;color:${color};text-shadow:0 2px 0 #000,0 0 12px ${color};pointer-events:none;letter-spacing:2px`;
  el.innerHTML = `${name}<div style="font-size:13px;color:#fff;opacity:.85">${sub}</div>`;
  document.getElementById('ui')!.appendChild(el);
  setTimeout(() => el.remove(), dur * 1000);
}

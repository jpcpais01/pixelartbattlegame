/**
 * UI core: a tiny DOM helper, the pixel-unit scale and safe-area probe.
 *
 * All UI geometry is authored in "art pixels". One art pixel = `--px` CSS px,
 * chosen so it is always a whole number of device pixels (k / dpr). Fonts are
 * built so `font-size: calc(var(--px) * 10)` is exactly 1 glyph pixel per art
 * pixel, which keeps every edge on the device grid.
 */

type Child = Node | string | number | null | undefined | false | Child[];
type Props = Record<string, unknown> & { class?: string; style?: string };

export function h<K extends keyof HTMLElementTagNameMap>(tag: K, props?: Props | null, ...kids: Child[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  if (props) {
    for (const [k, v] of Object.entries(props)) {
      if (v === undefined || v === null || v === false) continue;
      if (k === 'class') el.className = String(v);
      else if (k === 'style') el.style.cssText = String(v);
      else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v as EventListener);
      else if (k === 'html') el.innerHTML = String(v);
      else el.setAttribute(k, v === true ? '' : String(v));
    }
  }
  append(el, kids);
  return el;
}

export function append(el: Node, kids: Child[]) {
  for (const k of kids) {
    if (k === null || k === undefined || k === false) continue;
    if (Array.isArray(k)) append(el, k);
    else el.appendChild(typeof k === 'object' ? k : document.createTextNode(String(k)));
  }
}

export const clear = (el: Element) => { while (el.firstChild) el.removeChild(el.firstChild); };

/** css length for n art pixels */
export const p = (n: number) => `calc(var(--px) * ${n})`;

export const U = {
  /** css px per art px */
  px: 1,
  /** device px per art px */
  k: 1,
  dpr: 1,
  /** viewport in art px */
  w: 0,
  h: 0,
  safe: { top: 0, bottom: 0, left: 0, right: 0 },
};

let probe: HTMLDivElement | null = null;

export function measure(root: HTMLElement) {
  const dpr = window.devicePixelRatio || 1;
  const dw = innerWidth * dpr, dh = innerHeight * dpr;
  // largest whole device-pixel scale that keeps >= 236 x 420 art px (360 pt phones get 3x, not 2x).
  // Landscape turns the box on its side (>= 420 x 280): measuring a sideways phone against the portrait
  // box shrank its whole UI to 2/5 of the portrait size, with 5 px text.
  const land = dw > dh;
  const k = Math.max(1, Math.floor(land ? Math.min(dw / 420, dh / 280) : Math.min(dw / 236, dh / 420)));
  U.k = k;
  U.dpr = dpr;
  U.px = k / dpr;
  U.w = Math.floor(innerWidth / U.px);
  U.h = Math.floor(innerHeight / U.px);
  root.style.setProperty('--px', `${U.px}px`);
  if (!probe) {
    probe = document.createElement('div');
    probe.style.cssText = 'position:fixed;visibility:hidden;pointer-events:none;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)';
    document.body.appendChild(probe);
  }
  const cs = getComputedStyle(probe);
  // round safe areas up to whole art px so everything below stays on the grid
  const snap = (v: string) => Math.ceil((parseFloat(v) || 0) / U.px) * U.px;
  U.safe = { top: snap(cs.paddingTop), bottom: snap(cs.paddingBottom), left: snap(cs.paddingLeft), right: snap(cs.paddingRight) };
  root.style.setProperty('--sat', `${U.safe.top}px`);
  root.style.setProperty('--sab', `${U.safe.bottom}px`);
  root.style.setProperty('--sal', `${U.safe.left}px`);
  root.style.setProperty('--sar', `${U.safe.right}px`);
}

export const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
export const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

/** ordinal: 1st 2nd 3rd 4th ... */
export const ordinal = (n: number) => n + (n % 10 === 1 && n !== 11 ? 'st' : n % 10 === 2 && n !== 12 ? 'nd' : n % 10 === 3 && n !== 13 ? 'rd' : 'th');

/** inline marked-up kit text: "[a/b/c]" values become spans, the current star highlighted */
export function kitHtml(text: string, star = 0) {
  const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  return esc(text).replace(/\[([^\]]+)\]/g, (_m, inner: string) => {
    const parts = inner.split('/');
    if (parts.length !== 3) return `<b class="v">${inner}</b>`;
    return '<span class="tri">' + parts.map((v, i) => `<b class="${i === star - 1 ? 'on' : ''}">${v}</b>`).join('<i>/</i>') + '</span>';
  });
}

// ------------------------------------------------------------------ text that always fits
/**
 * Marks a one-line label that must never be cut: when its words don't fit the
 * box, it steps down to the small pixel font, then to the mini font. Re-checked
 * when the box resizes and once the fonts finish loading.
 */
const fitting = new Map<HTMLElement, number>();
export function refit(el: HTMLElement) {
  // not on the page yet: the resize observer checks it once it's laid out
  if (!el.isConnected) return;
  el.classList.remove('fit-s', 'fit-xs');
  if (el.scrollWidth <= el.clientWidth + 1) return;
  el.classList.add('fit-s');
  if (el.scrollWidth > el.clientWidth + 1) el.classList.add('fit-xs');
}
const fitRO = typeof ResizeObserver !== 'undefined' ? new ResizeObserver((es) => { for (const e of es) refit(e.target as HTMLElement); }) : null;
if (typeof document !== 'undefined') void document.fonts?.ready.then(() => { for (const el of fitting.keys()) refit(el); });
/** forget labels that left the page a while ago */
function sweepFit() {
  const now = performance.now();
  for (const [el, t] of fitting) if (!el.isConnected && now - t > 5000) { fitting.delete(el); fitRO?.unobserve(el); }
}
export function fit<T extends HTMLElement>(el: T): T {
  el.classList.add('fit');
  if (fitting.size > 300) sweepFit();
  fitting.set(el, performance.now());
  fitRO?.observe(el);
  return el;
}

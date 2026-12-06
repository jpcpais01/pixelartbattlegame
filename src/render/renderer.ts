/**
 * The pixel pipeline:
 *   1. G-buffer pass (albedo + normal/emissive) at internal res: map, decals, units
 *   2. lighting pass -> HDR scene (sky fills empty pixels)
 *   3. FX pass (blended, depth-tested against the G-buffer) into the scene
 *   4. bloom chain (half / quarter / eighth)
 *   5. composite to screen: nearest upscale + soft bloom + grade + distortion
 *   6. overlay pass in screen pixels (bars, numbers)
 */
import { type GL, Program, type Tex, type FBO, emptyTex, makeFBO } from './gl';
import { QUAD_VS, GBUF_FS, FX_FS, FULL_VS, LIGHT_FS, BRIGHT_FS, GLOW_FS, BLUR_FS, COMPOSITE_FS, OVERLAY_FS } from './shaders';
import { PX } from './proj';

export const FLOATS = 28;

export const enum Kind {
  Sprite = 0,
  Disc = 1,
  Ring = 2,
  Glow = 3,
  Slash = 4,
  Beam = 5,
  Flame = 6,
  Lightning = 7,
  Runes = 8,
  Vortex = 9,
  Sparkle = 10,
  Square = 11,
  Fan = 12,
  Shock = 13,
  Smoke = 14,
  Crack = 15,
  Orb = 16,
  Feather = 17,
  Petal = 18,
}

export type RGBA = [number, number, number, number];

export interface Inst {
  x: number; y: number; w: number; h: number;
  u?: number; v?: number; uw?: number; vh?: number;
  col?: RGBA; col2?: RGBA;
  kind?: number; p1?: number; p2?: number; p3?: number;
  depth?: number; rot?: number; flip?: boolean; unlit?: boolean; inten?: number;
  /** open ground that can take a snow cover (Post.snowCover) */
  ground?: boolean;
  e0?: number; e1?: number; e2?: number; e3?: number;
}

/** Instanced quad batch; flushes when the texture changes or it fills up. */
export class Batch {
  data: Float32Array;
  n = 0;
  vao: WebGLVertexArrayObject;
  buf: WebGLBuffer;
  tex: Tex | null = null;
  tex2: Tex | null = null;
  constructor(public gl: GL, quad: WebGLBuffer, public cap = 4096) {
    this.data = new Float32Array(cap * FLOATS);
    this.vao = gl.createVertexArray()!;
    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, quad);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    this.buf = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buf);
    gl.bufferData(gl.ARRAY_BUFFER, this.data.byteLength, gl.DYNAMIC_DRAW);
    for (let i = 0; i < 7; i++) {
      gl.enableVertexAttribArray(1 + i);
      gl.vertexAttribPointer(1 + i, 4, gl.FLOAT, false, FLOATS * 4, i * 16);
      gl.vertexAttribDivisor(1 + i, 1);
    }
    gl.bindVertexArray(null);
  }
  push(o: Inst) {
    if (this.n >= this.cap) return;
    const d = this.data;
    let i = this.n * FLOATS;
    d[i++] = o.x; d[i++] = o.y; d[i++] = o.w; d[i++] = o.h;
    d[i++] = o.u ?? 0; d[i++] = o.v ?? 0; d[i++] = o.uw ?? 0; d[i++] = o.vh ?? 0;
    const c = o.col ?? WHITE, c2 = o.col2 ?? CLEAR;
    d[i++] = c[0]; d[i++] = c[1]; d[i++] = c[2]; d[i++] = c[3];
    d[i++] = c2[0]; d[i++] = c2[1]; d[i++] = c2[2]; d[i++] = c2[3];
    d[i++] = o.kind ?? 0; d[i++] = o.p1 ?? 0; d[i++] = o.p2 ?? 0; d[i++] = o.p3 ?? 0;
    d[i++] = o.depth ?? 0.5; d[i++] = o.rot ?? 0; d[i++] = (o.flip ? 1 : 0) + (o.unlit ? 2 : 0) + (o.ground ? 4 : 0); d[i++] = o.inten ?? 1;
    d[i++] = o.e0 ?? 0; d[i++] = o.e1 ?? 0; d[i++] = o.e2 ?? 0; d[i++] = o.e3 ?? 0;
    this.n++;
  }
}

const WHITE: RGBA = [1, 1, 1, 1];
const CLEAR: RGBA = [0, 0, 0, 0];

export interface LightDef {
  x: number; // internal px
  y: number;
  z: number; // height (px)
  r: number; // radius px
  col: [number, number, number];
  i: number;
}

export interface Post {
  zoom: number;
  focus: [number, number]; // internal uv (0..1, y up)
  shake: [number, number];
  bloom: number;
  ca: number;
  sat: number;
  contrast: number;
  vignette: number;
  /** overtime pressure: a red pulse creeping in from the screen edges (0..1) */
  danger: number;
  flash: RGBA;
  desat: number;
  /** desat spotlight [x, y, r] in internal px (r = 0: none) */
  keep: [number, number, number];
  letter: number;
  tint: [number, number, number];
  amb: [number, number, number];
  emis: number;
  shocks: { x: number; y: number; r: number; s: number }[];
  speedLines: number;
  speedCenter: [number, number];
  skyTop: [number, number, number];
  skyBot: [number, number, number];
  cloud: [number, number, number];
  skyDark: number;
  bloomThr: number;
  /** additive glow soft knee: values above glowKnee roll off toward glowMax */
  glowKnee: number;
  /** strength of drifting cloud shadows on lit surfaces (0 = off) */
  cloudShadow: number;
  /** fresh snow lying on the open ground (0 = bare, ~0.8 = well covered) */
  snowCover: number;
  glowMax: number;
}

export function defaultPost(): Post {
  return {
    zoom: 1, focus: [0.5, 0.5], shake: [0, 0], bloom: 0.8, ca: 0, sat: 1.08, contrast: 1.04, vignette: 0.55, danger: 0, keep: [0, 0, 0],
    flash: [1, 1, 1, 0], desat: 0, letter: 0, tint: [1, 1, 1], amb: [1, 1, 1], emis: 1.6, shocks: [],
    speedLines: 0, speedCenter: [0.5, 0.5],
    skyTop: [0.22, 0.36, 0.62], skyBot: [0.62, 0.74, 0.9], cloud: [0.93, 0.95, 1.0], skyDark: 0, bloomThr: 0.82, glowKnee: 0.5, glowMax: 1.05, cloudShadow: 0, snowCover: 0,
  };
}

export class Renderer {
  gl: GL;
  iw = 0;
  ih = 0;
  scale = 1;
  sw = 0;
  sh = 0;
  quad: WebGLBuffer;
  gProg: Program;
  fxProg: Program;
  lightProg: Program;
  brightProg: Program;
  glowProg: Program;
  blurProg: Program;
  compProg: Program;
  overProg: Program;
  fullVao: WebGLVertexArrayObject;
  batch: Batch;
  gbuf!: FBO;
  scene!: FBO;
  glow!: FBO;
  depth!: WebGLRenderbuffer;
  b1!: FBO; b1t!: FBO; b2!: FBO; b2t!: FBO; b3!: FBO; b3t!: FBO;
  hdr: boolean;
  white: Tex;
  lights: LightDef[] = [];
  post: Post = defaultPost();
  time = 0;
  camX = 0;
  camY = 0;
  private l0 = new Float32Array(48 * 4);
  private l1 = new Float32Array(48 * 4);

  constructor(public canvas: HTMLCanvasElement) {
    const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, depth: false, premultipliedAlpha: false, powerPreference: 'high-performance' });
    if (!gl) throw new Error('WebGL2 is not available');
    this.gl = gl;
    this.hdr = !!(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'));
    this.quad = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quad);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
    this.fullVao = gl.createVertexArray()!;
    gl.bindVertexArray(this.fullVao);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);
    this.gProg = new Program(gl, QUAD_VS, GBUF_FS, 'gbuf');
    this.fxProg = new Program(gl, QUAD_VS, FX_FS, 'fx');
    this.lightProg = new Program(gl, FULL_VS, LIGHT_FS, 'light');
    this.brightProg = new Program(gl, FULL_VS, BRIGHT_FS, 'bright');
    this.glowProg = new Program(gl, FULL_VS, GLOW_FS, 'glow');
    this.blurProg = new Program(gl, FULL_VS, BLUR_FS, 'blur');
    this.compProg = new Program(gl, FULL_VS, COMPOSITE_FS, 'composite');
    this.overProg = new Program(gl, QUAD_VS, OVERLAY_FS, 'overlay');
    this.batch = new Batch(gl, this.quad, 8192);
    const wt = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, wt);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([255, 255, 255, 255]));
    this.white = { tex: wt, w: 1, h: 1 };
  }

  /**
   * Pick the pixel scale so the art resolution is ~target wide (portrait) or ~target*1.6 tall (landscape).
   * Low-density screens get an integer scale (crisp, even pixels); on high-density screens (dpr >= 1.5)
   * a fractional scale is invisible and lets the board fill the view exactly.
   */
  resize(cssW: number, cssH: number, dpr: number, target = 300 * PX) {
    const dw = Math.round(cssW * dpr), dh = Math.round(cssH * dpr);
    // landscape frames the board by height: ~600 internal px tall leaves the board + bench just above the dock
    const short = Math.min(dw, dh * (dw > dh * 1.2 ? 0.74 : 0.62));
    // keep at least ~0.96 * target internal px across so the whole board + bench fits on narrow phones
    const minW = target * 0.96;
    let scale = Math.min(short / target, dw / minW);
    if (dpr >= 1.5) scale = Math.max(1, scale);
    else scale = Math.max(1, Math.min(Math.round(short / target + 0.3), Math.floor(dw / minW)));
    const iw = Math.ceil(dw / scale), ih = Math.ceil(dh / scale);
    // canvas is iw*scale x ih*scale device px (a hair larger than the viewport; overflow hidden)
    const sw = Math.round(iw * scale), sh = Math.round(ih * scale);
    this.canvas.width = sw;
    this.canvas.height = sh;
    this.canvas.style.width = sw / dpr + 'px';
    this.canvas.style.height = sh / dpr + 'px';
    if (iw === this.iw && ih === this.ih && scale === this.scale) { this.sw = sw; this.sh = sh; return; }
    this.iw = iw; this.ih = ih; this.scale = scale; this.sw = sw; this.sh = sh;
    this.makeTargets();
  }

  private makeTargets() {
    const gl = this.gl;
    const { iw, ih } = this;
    const fmt = this.hdr ? gl.RGBA16F : gl.RGBA8;
    const type = this.hdr ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE;
    this.depth = gl.createRenderbuffer()!;
    gl.bindRenderbuffer(gl.RENDERBUFFER, this.depth);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, iw, ih);
    this.gbuf = makeFBO(gl, [emptyTex(gl, iw, ih, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE), emptyTex(gl, iw, ih, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE)], this.depth);
    this.scene = makeFBO(gl, [emptyTex(gl, iw, ih, fmt, gl.RGBA, type)], this.depth);
    this.glow = makeFBO(gl, [emptyTex(gl, iw, ih, fmt, gl.RGBA, type)], this.depth);
    const mk = (d: number) => makeFBO(gl, [emptyTex(gl, Math.max(1, Math.ceil(iw / d)), Math.max(1, Math.ceil(ih / d)), fmt, gl.RGBA, type, true)]);
    this.b1 = mk(2); this.b1t = mk(2);
    this.b2 = mk(4); this.b2t = mk(4);
    this.b3 = mk(8); this.b3t = mk(8);
  }

  // ------------------------------------------------------------------ passes

  private setQuadUniforms(p: Program, tex: Tex | null, w: number, h: number, yflip: number) {
    p.f2('uView', w, h).f2('uTex', tex?.w ?? 1, tex?.h ?? 1).f1('uYFlip', yflip).f1('uTime', this.time);
  }

  private draw(p: Program, list: DrawItem[], w: number, h: number, yflip: number, normalTex = false) {
    const gl = this.gl;
    const b = this.batch;
    let cur: Tex | null = null;
    let curN: Tex | null = null;
    b.n = 0;
    const flush = () => {
      if (!b.n) return;
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, (cur ?? this.white).tex);
      if (normalTex) {
        gl.activeTexture(gl.TEXTURE1);
        gl.bindTexture(gl.TEXTURE_2D, (curN ?? cur ?? this.white).tex);
      }
      this.setQuadUniforms(p, cur ?? this.white, w, h, yflip);
      gl.bindVertexArray(b.vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, b.buf);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, b.data, 0, b.n * FLOATS);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, b.n);
      b.n = 0;
    };
    for (const it of list) {
      const t = it.tex ?? null;
      if (t !== cur && (it.i.kind ?? 0) === 0) {
        flush();
        cur = t;
        curN = it.ntex ?? null;
      }
      if (b.n >= b.cap) flush();
      b.push(it.i);
    }
    flush();
  }

  /** Render a frame. Lists are pre-sorted by the caller. */
  /** `mul`: multiplicative ground decals (shadows) applied to the lit ground only, crisp and dither-free */
  render(geo: DrawItem[], fx: DrawItem[], fxAdd: DrawItem[], overlay: DrawItem[], mul: DrawItem[] = []) {
    const gl = this.gl;
    const { iw, ih } = this;
    const P = this.post;
    gl.disable(gl.BLEND);
    gl.disable(gl.CULL_FACE);

    // 1. G-buffer
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.gbuf.fb);
    gl.viewport(0, 0, iw, ih);
    gl.clearBufferfv(gl.COLOR, 0, [0, 0, 0, 0]);
    gl.clearBufferfv(gl.COLOR, 1, [0, 0, 0, 0]);
    gl.clearDepth(1);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.depthMask(true);
    this.gProg.use().i1('uColor', 0).i1('uNrm', 1);
    this.draw(this.gProg, geo, iw, ih, -1, true);

    // 2. lighting
    gl.disable(gl.DEPTH_TEST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.scene.fb);
    gl.viewport(0, 0, iw, ih);
    const lp = this.lightProg.use();
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.gbuf.tex[0].tex);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.gbuf.tex[1].tex);
    lp.i1('gC', 0).i1('gN', 1);
    const nl = Math.min(48, this.lights.length);
    for (let i = 0; i < nl; i++) {
      const l = this.lights[i];
      this.l0.set([l.x, l.y, l.z, l.r], i * 4);
      this.l1.set([l.col[0], l.col[1], l.col[2], l.i], i * 4);
    }
    lp.f4v('uL0', this.l0).f4v('uL1', this.l1).i1('uNL', nl);
    lp.f3('uAmb', P.amb[0], P.amb[1], P.amb[2]).f1('uEmis', P.emis).f1('uTime', this.time).f2('uView', iw, ih).f2('uCam', this.camX, this.camY);
    lp.f4('uSkyTop', P.skyTop[0], P.skyTop[1], P.skyTop[2], 1).f4('uSkyBot', P.skyBot[0], P.skyBot[1], P.skyBot[2], 1).f4('uCloud', P.cloud[0], P.cloud[1], P.cloud[2], 1).f1('uSkyDark', P.skyDark).f1('uCloudShadow', P.cloudShadow).f1('uSnow', P.snowCover);
    gl.bindVertexArray(this.fullVao);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

    // 3. FX (multiplied shadows, alpha-blended effects, then additive glow), depth-tested against geometry
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(false);
    this.fxProg.use().i1('uColor', 0);
    if (mul.length) {
      // multiply onto whatever is farther than the decal (the ground), never onto units standing over it
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.DST_COLOR, gl.ZERO);
      this.fxProg.i1('uMode', 1);
      this.draw(this.fxProg, mul, iw, ih, -1);
      gl.disable(gl.BLEND);
    }
    if (fx.length) {
      // real transparency (was screen-door dither)
      gl.enable(gl.BLEND);
      gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE);
      this.fxProg.i1('uMode', 0);
      this.draw(this.fxProg, fx, iw, ih, -1);
      gl.disable(gl.BLEND);
    }
    if (fxAdd.length) {
      // additive glow accumulates in its own buffer (same depth), then lands through a soft knee
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.glow.fb);
      gl.clearBufferfv(gl.COLOR, 0, [0, 0, 0, 0]);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE);
      this.fxProg.i1('uMode', 2);
      this.draw(this.fxProg, fxAdd, iw, ih, -1);
      gl.disable(gl.DEPTH_TEST);
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.scene.fb);
      const gp = this.glowProg.use();
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.glow.tex[0].tex);
      gp.i1('uSrc', 0).f1('uKnee', P.glowKnee).f1('uMax', P.glowMax);
      gl.bindVertexArray(this.fullVao);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      gl.disable(gl.BLEND);
    }
    gl.depthMask(true);
    gl.disable(gl.DEPTH_TEST);

    // 4. bloom
    gl.bindVertexArray(this.fullVao);
    const pass = (prog: Program, src: Tex, dst: FBO, setup?: (p: Program) => void) => {
      gl.bindFramebuffer(gl.FRAMEBUFFER, dst.fb);
      gl.viewport(0, 0, dst.w, dst.h);
      prog.use();
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, src.tex);
      prog.i1('uSrc', 0);
      setup?.(prog);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    };
    gl.bindTexture(gl.TEXTURE_2D, this.scene.tex[0].tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    pass(this.brightProg, this.scene.tex[0], this.b1, (p) => p.f1('uThr', P.bloomThr));
    gl.bindTexture(gl.TEXTURE_2D, this.scene.tex[0].tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    const blur = (a: FBO, t: FBO) => {
      pass(this.blurProg, a.tex[0], t, (p) => p.f2('uDir', 1 / a.w, 0));
      pass(this.blurProg, t.tex[0], a, (p) => p.f2('uDir', 0, 1 / a.h));
    };
    blur(this.b1, this.b1t);
    pass(this.blurProg, this.b1.tex[0], this.b2, (p) => p.f2('uDir', 0, 0));
    blur(this.b2, this.b2t);
    pass(this.blurProg, this.b2.tex[0], this.b3, (p) => p.f2('uDir', 0, 0));
    blur(this.b3, this.b3t);

    // 5. composite
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.sw, this.sh);
    const cp = this.compProg.use();
    const bind = (u: number, t: Tex, name: string) => {
      gl.activeTexture(gl.TEXTURE0 + u);
      gl.bindTexture(gl.TEXTURE_2D, t.tex);
      cp.i1(name, u);
    };
    bind(0, this.scene.tex[0], 'uScene');
    bind(1, this.b1.tex[0], 'uB1');
    bind(2, this.b2.tex[0], 'uB2');
    bind(3, this.b3.tex[0], 'uB3');
    // the internal buffer may be a bit larger than the screen (ceil): map screen uv onto the used part
    cp.f2('uView', iw, ih).f2('uScreen', this.sw, this.sh).f2('uFocus', P.focus[0], P.focus[1]).f1('uZoom', P.zoom)
      .f2('uShake', P.shake[0], P.shake[1]).f1('uBloom', P.bloom).f1('uCA', P.ca).f1('uSat', P.sat).f1('uContrast', P.contrast)
      .f1('uVignette', P.vignette).f1('uDanger', P.danger).f4('uFlash', P.flash[0], P.flash[1], P.flash[2], P.flash[3]).f1('uDesat', P.desat).f3('uKeep', P.keep[0], P.keep[1], P.keep[2])
      .f1('uLetter', P.letter).f3('uTint', P.tint[0], P.tint[1], P.tint[2]).f1('uTime', this.time)
      .f1('uSpeedLines', P.speedLines).f2('uSpeedCenter', P.speedCenter[0], P.speedCenter[1]);
    const sh = new Float32Array(24);
    const ns = Math.min(6, P.shocks.length);
    for (let i = 0; i < ns; i++) sh.set([P.shocks[i].x, P.shocks[i].y, P.shocks[i].r, P.shocks[i].s], i * 4);
    cp.f4v('uShock', sh).i1('uNShock', ns);
    gl.bindVertexArray(this.fullVao);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

    // 6. overlay (screen px)
    if (overlay.length) {
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      this.overProg.use().i1('uColor', 0);
      this.draw(this.overProg, overlay, this.sw, this.sh, -1);
      gl.disable(gl.BLEND);
    }
  }
}

export interface DrawItem {
  i: Inst;
  tex?: Tex;
  ntex?: Tex;
  /** already at true resolution (hero frames reused by effects): skip the effect-size scale */
  keep?: boolean;
}

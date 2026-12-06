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
import { QUAD_VS, GBUF_FS, GBUF_SPRITE_FS, FX_FS, BLOOM_MIX_FS, FULL_VS, LIGHT_FS, BRIGHT_FS, GLOW_FS, BLUR_FS, COPY_FS, COMPOSITE_FS, OVERLAY_FS } from './shaders';
import { PX } from './proj';

export const FLOATS = 28;
/** light-culling tile size (internal px) */
const TILE = 16;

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

/**
 * Instance stream: every list of a frame is packed into one array and uploaded with a single
 * orphaning bufferData call, then drawn as ranges (attribute offsets re-pointed per range).
 * Re-uploading one shared buffer between draws made mobile drivers stall or ghost the buffer.
 */
export class Batch {
  data: Float32Array;
  n = 0;
  vao: WebGLVertexArrayObject;
  buf: WebGLBuffer;
  constructor(public gl: GL, quad: WebGLBuffer, public cap = 4096) {
    this.data = new Float32Array(cap * FLOATS);
    this.vao = gl.createVertexArray()!;
    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, quad);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    this.buf = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buf);
    gl.bufferData(gl.ARRAY_BUFFER, this.data.byteLength, gl.STREAM_DRAW);
    for (let i = 0; i < 7; i++) {
      gl.enableVertexAttribArray(1 + i);
      gl.vertexAttribPointer(1 + i, 4, gl.FLOAT, false, FLOATS * 4, i * 16);
      gl.vertexAttribDivisor(1 + i, 1);
    }
    gl.bindVertexArray(null);
  }
  push(o: Inst) {
    if (this.n >= this.cap) this.grow();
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
  private grow() {
    const d = new Float32Array(this.data.length * 2);
    d.set(this.data);
    this.data = d;
    this.cap *= 2;
  }
  /** upload everything pushed this frame (orphans the old storage, so no draw in flight is waited on) */
  upload() {
    const gl = this.gl;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buf);
    gl.bufferData(gl.ARRAY_BUFFER, this.data, gl.STREAM_DRAW, 0, Math.max(1, this.n) * FLOATS);
  }
  /** point the instance attributes at instance `first` (the VAO must be bound) */
  at(first: number) {
    const gl = this.gl;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buf);
    const base = first * FLOATS * 4;
    for (let i = 0; i < 7; i++) gl.vertexAttribPointer(1 + i, 4, gl.FLOAT, false, FLOATS * 4, base + i * 16);
  }
}

/** one draw call: `n` instances from `first`, with these textures (and the lean sprite program when `lean`) */
interface Seg { first: number; n: number; tex: Tex | null; ntex: Tex | null; lean: boolean }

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
  /** G-buffer program for plain sprites and solid squares (no shape library: far fewer registers) */
  gSprite: Program;
  bloomMix: Program;
  /** one bilinear tap: the bloom downsamples (the blur kernel at zero offset summed the same texel 5 times) */
  copyProg: Program;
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
  private shockU = new Float32Array(24);
  /** per-tile light masks (bit i = light i reaches the tile), so the lighting loop only visits nearby lights */
  private tileTex: WebGLTexture | null = null;
  private tileW = 0;
  private tileH = 0;
  private tileMask = new Uint32Array(0);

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
    this.gSprite = new Program(gl, QUAD_VS, GBUF_SPRITE_FS, 'gbufSprite');
    this.bloomMix = new Program(gl, FULL_VS, BLOOM_MIX_FS, 'bloomMix');
    this.copyProg = new Program(gl, FULL_VS, COPY_FS, 'copy');
    this.gProg.use().i1('uColor', 0).i1('uNrm', 1);
    this.gSprite.use().i1('uColor', 0).i1('uNrm', 1);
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
    this.tileW = Math.ceil(iw / TILE);
    this.tileH = Math.ceil(ih / TILE);
    this.tileMask = new Uint32Array(this.tileW * this.tileH * 2);
    if (this.tileTex) gl.deleteTexture(this.tileTex);
    this.tileTex = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, this.tileTex);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RG32UI, this.tileW, this.tileH);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  }

  // ------------------------------------------------------------------ passes

  private setQuadUniforms(p: Program, tex: Tex | null, w: number, h: number, yflip: number) {
    p.f2('uView', w, h).f2('uTex', tex?.w ?? 1, tex?.h ?? 1).f1('uYFlip', yflip).f1('uTime', this.time);
  }

  /** pack a list into the instance stream as draw segments (split on texture, and on program for the G-buffer) */
  private pack(list: DrawItem[], gbuf = false): Seg[] {
    const b = this.batch;
    const segs: Seg[] = [];
    let cur: Tex | null = null;
    let curN: Tex | null = null;
    let seg: Seg | null = null;
    for (const it of list) {
      const kind = it.i.kind ?? 0;
      const lean = gbuf && (kind === 0 || kind === 11);
      if (kind === 0 && (it.tex ?? null) !== cur) {
        cur = it.tex ?? null;
        curN = it.ntex ?? null;
        seg = null;
      }
      if (!seg || seg.lean !== lean) {
        seg = { first: b.n, n: 0, tex: cur, ntex: curN, lean };
        segs.push(seg);
      }
      b.push(it.i);
      seg.n++;
    }
    return segs;
  }

  private draw(p: Program, segs: Seg[], w: number, h: number, yflip: number, normalTex = false, lean: Program | null = null) {
    const gl = this.gl;
    const b = this.batch;
    gl.bindVertexArray(b.vao);
    let prog: Program | null = null;
    for (const s of segs) {
      if (!s.n) continue;
      const pr = s.lean && lean ? lean : p;
      if (pr !== prog) { pr.use(); prog = pr; }
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, (s.tex ?? this.white).tex);
      if (normalTex) {
        gl.activeTexture(gl.TEXTURE1);
        gl.bindTexture(gl.TEXTURE_2D, (s.ntex ?? s.tex ?? this.white).tex);
      }
      this.setQuadUniforms(pr, s.tex ?? this.white, w, h, yflip);
      b.at(s.first);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, s.n);
    }
  }

  /** cull lights that reach no screen pixel, then bin the rest into TILE x TILE masks */
  private binLights(): number {
    const { iw, ih, tileW, tileH } = this;
    const m = this.tileMask;
    m.fill(0);
    let nl = 0;
    for (const l of this.lights) {
      if (nl >= 48) break;
      if (!(l.r > 0) || !(l.i !== 0)) continue;
      // the shader reaches dist <= r with y foreshortened by 0.77 (an ellipse r wide, 0.77 r tall)
      const x0 = l.x - l.r, x1 = l.x + l.r, y0 = l.y - l.r * 0.77, y1 = l.y + l.r * 0.77;
      if (x1 < 0 || y1 < 0 || x0 > iw || y0 > ih) continue;
      const i = nl++;
      this.l0[i * 4] = l.x; this.l0[i * 4 + 1] = l.y; this.l0[i * 4 + 2] = l.z; this.l0[i * 4 + 3] = l.r;
      this.l1[i * 4] = l.col[0]; this.l1[i * 4 + 1] = l.col[1]; this.l1[i * 4 + 2] = l.col[2]; this.l1[i * 4 + 3] = l.i;
      const tx0 = Math.max(0, Math.floor(x0 / TILE)), tx1 = Math.min(tileW - 1, Math.floor(x1 / TILE));
      const ty0 = Math.max(0, Math.floor(y0 / TILE)), ty1 = Math.min(tileH - 1, Math.floor(y1 / TILE));
      const word = i >> 5, bit = (1 << (i & 31)) >>> 0;
      for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) m[(ty * tileW + tx) * 2 + word] |= bit;
    }
    const gl = this.gl;
    // unit 2 is the tile texture's own unit (binding it elsewhere would clobber the G-buffer samplers)
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, this.tileTex);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, tileW, tileH, gl.RG_INTEGER, gl.UNSIGNED_INT, m);
    return nl;
  }

  /**
   * Draw one tiny item through every program and blend mode once, behind the loading screen: drivers
   * that compile shaders on first use would otherwise stall the first battle frame (or the first ring
   * or crack an ability drops) for tens to hundreds of ms.
   */
  warm() {
    const it = (kind: number): DrawItem => ({ i: { x: 0, y: 0, w: 2, h: 2, kind, col: [0, 0, 0, 1], depth: 0.999 } });
    this.render([it(0), it(11), it(2)], [it(2)], [it(3)], [it(11)], [it(1)]);
  }

  /** Render a frame. Lists are pre-sorted by the caller. */
  /** `mul`: multiplicative ground decals (shadows) applied to the lit ground only, crisp and dither-free */
  render(geo: DrawItem[], fx: DrawItem[], fxAdd: DrawItem[], overlay: DrawItem[], mul: DrawItem[] = []) {
    const gl = this.gl;
    const { iw, ih } = this;
    const P = this.post;
    gl.disable(gl.BLEND);
    gl.disable(gl.CULL_FACE);
    // every instance of the frame goes up in one upload
    const b = this.batch;
    b.n = 0;
    const sGeo = this.pack(geo, true), sMul = this.pack(mul), sFx = this.pack(fx), sAdd = this.pack(fxAdd), sOver = this.pack(overlay);
    b.upload();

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
    this.draw(this.gProg, sGeo, iw, ih, -1, true, this.gSprite);

    // 2. lighting
    gl.disable(gl.DEPTH_TEST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.scene.fb);
    gl.viewport(0, 0, iw, ih);
    const lp = this.lightProg.use();
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.gbuf.tex[0].tex);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.gbuf.tex[1].tex);
    const nl = this.binLights();
    lp.i1('gC', 0).i1('gN', 1).i1('uTiles', 2);
    lp.f4v('uL0', this.l0).f4v('uL1', this.l1).i1('uNL', nl).f1('uTile', TILE);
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
      this.draw(this.fxProg, sMul, iw, ih, -1);
      gl.disable(gl.BLEND);
    }
    if (fx.length) {
      // real transparency (was screen-door dither)
      gl.enable(gl.BLEND);
      gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE);
      this.fxProg.i1('uMode', 0);
      this.draw(this.fxProg, sFx, iw, ih, -1);
      gl.disable(gl.BLEND);
    }
    if (fxAdd.length) {
      // additive glow accumulates in its own buffer (same depth), then lands through a soft knee;
      // both passes are scissored to the glow's bounds (the buffer is black everywhere else)
      const bb = bounds(fxAdd, iw, ih);
      if (bb) {
        gl.enable(gl.SCISSOR_TEST);
        gl.scissor(bb[0], bb[1], bb[2], bb[3]);
        gl.bindFramebuffer(gl.FRAMEBUFFER, this.glow.fb);
        gl.clearBufferfv(gl.COLOR, 0, [0, 0, 0, 0]);
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.ONE, gl.ONE);
        this.fxProg.use().i1('uMode', 2);
        this.draw(this.fxProg, sAdd, iw, ih, -1);
        gl.disable(gl.DEPTH_TEST);
        gl.bindFramebuffer(gl.FRAMEBUFFER, this.scene.fb);
        const gp = this.glowProg.use();
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, this.glow.tex[0].tex);
        gp.i1('uSrc', 0).f1('uKnee', P.glowKnee).f1('uMax', P.glowMax);
        gl.bindVertexArray(this.fullVao);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        gl.disable(gl.BLEND);
        gl.disable(gl.SCISSOR_TEST);
      }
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
    pass(this.copyProg, this.b1.tex[0], this.b2);
    blur(this.b2, this.b2t);
    pass(this.copyProg, this.b2.tex[0], this.b3);
    blur(this.b3, this.b3t);
    // fold the three bloom levels into one half-res texture: the full-res composite then reads one tap, not three
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.b1t.fb);
    gl.viewport(0, 0, this.b1t.w, this.b1t.h);
    const bm = this.bloomMix.use();
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.b1.tex[0].tex);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.b2.tex[0].tex);
    gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, this.b3.tex[0].tex);
    bm.i1('uB1', 0).i1('uB2', 1).i1('uB3', 2);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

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
    bind(1, this.b1t.tex[0], 'uBloomTex');
    // the internal buffer may be a bit larger than the screen (ceil): map screen uv onto the used part
    cp.f2('uView', iw, ih).f2('uScreen', this.sw, this.sh).f2('uFocus', P.focus[0], P.focus[1]).f1('uZoom', P.zoom)
      .f2('uShake', P.shake[0], P.shake[1]).f1('uBloom', P.bloom).f1('uCA', P.ca).f1('uSat', P.sat).f1('uContrast', P.contrast)
      .f1('uVignette', P.vignette).f1('uDanger', P.danger).f4('uFlash', P.flash[0], P.flash[1], P.flash[2], P.flash[3]).f1('uDesat', P.desat).f3('uKeep', P.keep[0], P.keep[1], P.keep[2])
      .f1('uLetter', P.letter).f3('uTint', P.tint[0], P.tint[1], P.tint[2]).f1('uTime', this.time)
      .f1('uSpeedLines', P.speedLines).f2('uSpeedCenter', P.speedCenter[0], P.speedCenter[1]);
    const sh = this.shockU;
    sh.fill(0);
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
      this.draw(this.overProg, sOver, this.sw, this.sh, -1);
      gl.disable(gl.BLEND);
    }
  }
}

/** scissor box [x, y, w, h] (GL, y up) around a list of quads in internal px (y down); null if all off-screen */
function bounds(list: DrawItem[], iw: number, ih: number): [number, number, number, number] | null {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const { i } of list) {
    const cx = i.x + i.w * 0.5, cy = i.y + i.h * 0.5;
    // rotated quads: the half diagonal bounds every rotation
    const hx = i.rot ? Math.hypot(i.w, i.h) * 0.5 : Math.abs(i.w) * 0.5;
    const hy = i.rot ? hx : Math.abs(i.h) * 0.5;
    if (cx - hx < x0) x0 = cx - hx;
    if (cx + hx > x1) x1 = cx + hx;
    if (cy - hy < y0) y0 = cy - hy;
    if (cy + hy > y1) y1 = cy + hy;
  }
  const a = Math.max(0, Math.floor(x0) - 1), b = Math.min(iw, Math.ceil(x1) + 1);
  const t = Math.max(0, Math.floor(y0) - 1), d = Math.min(ih, Math.ceil(y1) + 1);
  if (!(b > a && d > t)) return null;
  return [a, ih - d, b - a, d - t];
}

export interface DrawItem {
  i: Inst;
  tex?: Tex;
  ntex?: Tex;
  /** already at true resolution (hero frames reused by effects): skip the effect-size scale */
  keep?: boolean;
}

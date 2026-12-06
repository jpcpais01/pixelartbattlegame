/** Minimal WebGL2 helpers. */
export type GL = WebGL2RenderingContext;

export function compile(gl: GL, vs: string, fs: string, name = 'prog'): WebGLProgram {
  const mk = (type: number, src: string) => {
    const s = gl.createShader(type)!;
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
      const log = gl.getShaderInfoLog(s);
      const lines = src.split('\n').map((l, i) => `${i + 1}: ${l}`).join('\n');
      console.error(lines);
      throw new Error(`${name} shader: ${log}`);
    }
    return s;
  };
  const p = gl.createProgram()!;
  gl.attachShader(p, mk(gl.VERTEX_SHADER, vs));
  gl.attachShader(p, mk(gl.FRAGMENT_SHADER, fs));
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(`${name} link: ${gl.getProgramInfoLog(p)}`);
  return p;
}

export class Program {
  prog: WebGLProgram;
  private locs = new Map<string, WebGLUniformLocation | null>();
  constructor(public gl: GL, vs: string, fs: string, name?: string) {
    this.prog = compile(gl, vs, fs, name);
  }
  use() {
    this.gl.useProgram(this.prog);
    return this;
  }
  loc(n: string) {
    let l = this.locs.get(n);
    if (l === undefined) {
      l = this.gl.getUniformLocation(this.prog, n);
      this.locs.set(n, l);
    }
    return l;
  }
  f1(n: string, v: number) { this.gl.uniform1f(this.loc(n), v); return this; }
  f2(n: string, a: number, b: number) { this.gl.uniform2f(this.loc(n), a, b); return this; }
  f3(n: string, a: number, b: number, c: number) { this.gl.uniform3f(this.loc(n), a, b, c); return this; }
  f4(n: string, a: number, b: number, c: number, d: number) { this.gl.uniform4f(this.loc(n), a, b, c, d); return this; }
  i1(n: string, v: number) { this.gl.uniform1i(this.loc(n), v); return this; }
  f4v(n: string, v: Float32Array) { this.gl.uniform4fv(this.loc(n), v); return this; }
}

export interface Tex {
  tex: WebGLTexture;
  w: number;
  h: number;
}

export function texFromImage(gl: GL, img: TexImageSource & { width: number; height: number }, linear = false, packed = false): Tex {
  const tex = gl.createTexture()!;
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
  // packed: 16-bit RGB565 (normal/emissive maps need no alpha and little precision; halves their memory)
  if (packed) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB565, gl.RGB, gl.UNSIGNED_BYTE, img);
  else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
  const f = linear ? gl.LINEAR : gl.NEAREST;
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, f);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, f);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  return { tex, w: img.width, h: img.height };
}

export function emptyTex(gl: GL, w: number, h: number, internal: number, format: number, type: number, linear = false): Tex {
  const tex = gl.createTexture()!;
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texImage2D(gl.TEXTURE_2D, 0, internal, w, h, 0, format, type, null);
  const f = linear ? gl.LINEAR : gl.NEAREST;
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, f);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, f);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  return { tex, w, h };
}

export interface FBO {
  fb: WebGLFramebuffer;
  w: number;
  h: number;
  tex: Tex[];
  depth?: WebGLRenderbuffer;
}

export function makeFBO(gl: GL, texs: Tex[], depth?: WebGLRenderbuffer): FBO {
  const fb = gl.createFramebuffer()!;
  gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
  texs.forEach((t, i) => gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t.tex, 0));
  if (depth) gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depth);
  gl.drawBuffers(texs.map((_, i) => gl.COLOR_ATTACHMENT0 + i));
  const st = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
  if (st !== gl.FRAMEBUFFER_COMPLETE) throw new Error('FBO incomplete ' + st);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  return { fb, w: texs[0].w, h: texs[0].h, tex: texs, depth };
}

export function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((res, rej) => {
    const im = new Image();
    im.onerror = () => rej(new Error('failed to load ' + url));
    im.src = url;
    // decode off the main thread so the first draw doesn't stall a frame
    im.decode().then(() => res(im), () => { if (im.complete && im.naturalWidth) res(im); else im.onload = () => res(im); });
  });
}

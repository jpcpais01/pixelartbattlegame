/**
 * GLSL for the pixel pipeline. Everything world-side renders at the internal
 * (art) resolution, so every shader effect is pixel-exact by construction;
 * bands + ordered dithering keep shader VFX in the same language as the
 * baked sprites.
 */

export const QUAD_VS = /* glsl */ `#version 300 es
layout(location=0) in vec2 aCorner;
layout(location=1) in vec4 iDst;
layout(location=2) in vec4 iSrc;
layout(location=3) in vec4 iCol;
layout(location=4) in vec4 iCol2;
layout(location=5) in vec4 iP;
layout(location=6) in vec4 iQ;
layout(location=7) in vec4 iE;
uniform vec2 uView;
uniform vec2 uTex;
uniform float uYFlip;
out vec2 vUV;
out vec2 vL;
out vec2 vSize;
out vec4 vCol;
out vec4 vCol2;
flat out vec4 vP;
flat out vec4 vQ;
flat out vec4 vE;
void main(){
  vec2 c = aCorner;
  vec2 half_ = iDst.zw * 0.5;
  vec2 local = (c - 0.5) * iDst.zw;
  float r = iQ.y;
  float cs = cos(r), sn = sin(r);
  local = vec2(local.x * cs - local.y * sn, local.x * sn + local.y * cs);
  vec2 pos = iDst.xy + half_ + local;
  vec2 ndc = pos / uView * 2.0 - 1.0;
  ndc.y *= uYFlip;
  gl_Position = vec4(ndc, iQ.x * 2.0 - 1.0, 1.0);
  float fx = mod(iQ.z, 2.0) >= 1.0 ? 1.0 - c.x : c.x;
  vUV = (iSrc.xy + vec2(fx, c.y) * iSrc.zw) / uTex;
  vL = (c - 0.5) * 2.0;
  vSize = iDst.zw;
  vCol = iCol; vCol2 = iCol2; vP = iP; vQ = iQ; vE = iE;
}`;

const BAYER = /* glsl */ `
float bayer4(vec2 p){
  ivec2 i = ivec2(mod(p, 4.0));
  int idx = i.x + i.y * 4;
  int m[16] = int[16](0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5);
  return (float(m[idx]) + 0.5) / 16.0;
}`;

/** Shared shape library. Returns rgb + coverage (a) + emissive (via out param). */
const SHAPES = /* glsl */ `
uniform float uTime;
float bayer4(vec2 p){
  ivec2 i = ivec2(mod(p, 4.0));
  int idx = i.x + i.y * 4;
  int m[16] = int[16](0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5);
  return (float(m[idx]) + 0.5) / 16.0;
}
float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
// exact integer lattice hash: identical on every GPU and for any cell (float hashes drifted on some phones and broke the noise into seams)
float ih21(vec2 c){ uvec2 q = uvec2(ivec2(c) + 131072); q = q * uvec2(1597334677u, 3812015801u); uint n = (q.x ^ q.y) * 1597334677u; n ^= n >> 16; return float(n >> 8) * (1.0 / 16777216.0); }
float vn(vec2 p){
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(ih21(i), ih21(i + vec2(1,0)), f.x), mix(ih21(i + vec2(0,1)), ih21(i + vec2(1,1)), f.x), f.y);
}
float fbm2(vec2 p){ float s = 0.0, a = 0.5; for(int i=0;i<4;i++){ s += a * vn(p); p = p * 2.03 + 7.1; a *= 0.5; } return s; }
// quantize v (0..1) to n clean bands (no dither: João wants smooth, not screen-door)
float band(float v, float n){ return clamp(floor(v * n + 0.5) / n, 0.0, 1.0); }
// 4-tone ramp: edge colour -> core colour -> white-hot
vec3 fxRamp(float v, vec3 core, vec3 edge){
  if (v > 0.86) return mix(core, vec3(1.0), 0.75);
  if (v > 0.6) return core;
  if (v > 0.33) return mix(edge, core, 0.5);
  return edge;
}
// rotate
vec2 rot2(vec2 p, float a){ float c = cos(a), s = sin(a); return vec2(c*p.x - s*p.y, s*p.x + c*p.y); }

// kind ids
// 1 disc  2 ring  3 glow  4 slash  5 beam  6 flame  7 lightning  8 runes  9 vortex
// 10 sparkle  11 square  12 fan  13 shock  14 smoke  15 crack  16 orb  17 feather  18 petal
vec4 shape(int kind, vec2 L, vec2 size, vec4 col, vec4 col2, vec4 P, vec4 E){
  float r = length(L);
  float hp = max(size.x, size.y) * 0.5; // half size in px
  if (kind == 1) { // disc: P.y = edge px
    if (r > 1.0) return vec4(0);
    float e = P.y / hp;
    return vec4(r > 1.0 - e ? col2.rgb : col.rgb, 1.0);
  }
  if (kind == 2) { // ring: P.y = thickness px, P.z = fade (0..1)
    float t = max(P.y, 1.0) / hp;
    if (r > 1.0 || r < 1.0 - t) return vec4(0);
    float k = (r - (1.0 - t)) / t;
    vec3 c = k > 0.5 ? col.rgb : col2.rgb;
    return vec4(c, 1.0 - P.z);
  }
  if (kind == 3) { // glow: banded radial falloff
    float v = clamp(1.0 - r, 0.0, 1.0);
    v = pow(v, P.y > 0.0 ? P.y : 1.4);
    float b = band(v, 4.0);
    if (b <= 0.0) return vec4(0);
    return vec4(fxRamp(b, col.rgb, col2.rgb), b);
  }
  if (kind == 4) { // slash crescent; L.x forward. P.y progress 0..1, P.z arc span (rad), E.x thickness
    float ang = atan(L.y, L.x + 1e-5);
    float span = P.z;
    float a0 = -span * 0.5;
    float head = a0 + span * clamp(P.y * 1.25, 0.0, 1.0);
    float tail = a0 + span * clamp(P.y * 1.25 - 0.55, 0.0, 1.0);
    if (ang > head || ang < tail) return vec4(0);
    float along = (ang - tail) / max(head - tail, 0.001); // 0 tail .. 1 head
    float th = (E.x > 0.0 ? E.x : 0.28) * (0.25 + 0.75 * sin(along * 3.14159));
    float inner = 1.0 - th;
    if (r > 1.0 || r < inner) return vec4(0);
    float across = (r - inner) / th;
    float v = along * (0.4 + 0.6 * across);
    float b = band(v, 4.0);
    if (b <= 0.0) return vec4(0);
    return vec4(fxRamp(b, col.rgb, col2.rgb), 1.0);
  }
  if (kind == 5) { // beam along x; P.y width falloff, P.z noise amount
    float w = 1.0 - abs(L.y);
    float n = vn(vec2(L.x * size.x * 0.12 - uTime * 18.0, L.y * 3.0 + E.w)) * P.z;
    float endFade = smoothstep(1.0, 0.85, abs(L.x));
    float v = clamp(w + n * 0.5 - 0.25, 0.0, 1.0) * endFade;
    float b = band(v, 4.0);
    if (b <= 0.0) return vec4(0);
    return vec4(fxRamp(b, col.rgb, col2.rgb), b);
  }
  if (kind == 6) { // flame blob rising (up = -y in screen local)
    vec2 q = L;
    float n = fbm2(vec2(q.x * 2.2 + E.w, q.y * 1.6 + uTime * 3.5));
    float shapeV = 1.0 - length(vec2(q.x * 1.25, (q.y + 0.2) * (q.y > -0.2 ? 0.8 : 1.6)));
    float v = shapeV + (n - 0.5) * 0.9 + (q.y + 0.2) * 0.35;
    float b = band(clamp(v, 0.0, 1.0), 4.0);
    if (b <= 0.0) return vec4(0);
    return vec4(fxRamp(b, col.rgb, col2.rgb), 1.0);
  }
  if (kind == 7) { // lightning bolt along x, seed E.w; jagged segments regenerate with P.y
    float segs = max(4.0, floor(size.x / 6.0));
    float x = (L.x * 0.5 + 0.5) * segs;
    float i = floor(x), f = fract(x);
    float s = E.w + floor(uTime * 24.0) * 0.37;
    float y0 = (h21(vec2(i, s)) - 0.5) * 1.4 * (i > 0.0 ? 1.0 : 0.0);
    float y1 = (h21(vec2(i + 1.0, s)) - 0.5) * 1.4 * (i + 1.0 < segs ? 1.0 : 0.0);
    float yc = mix(y0, y1, f);
    float d = abs(L.y - yc) * size.y * 0.5; // px from bolt core
    float w = max(P.y, 1.0);
    if (d < w * 0.5) return vec4(mix(col.rgb, vec3(1.0), 0.7), 1.0);
    if (d < w * 0.5 + 1.5) return vec4(col.rgb, 1.0);
    if (d < w * 0.5 + 3.0) return vec4(col2.rgb, 0.45 * (1.0 - (d - w * 0.5 - 1.5) / 1.5));
    return vec4(0);
  }
  if (kind == 8) { // rune circle, P.y rotation speed, P.z thickness px
    float t = max(P.z, 2.0) / hp;
    float ang = atan(L.y, L.x + 1e-5) + uTime * P.y;
    if (r > 1.0) return vec4(0);
    bool outer = r > 1.0 - t * 0.35;
    bool band1 = r > 1.0 - t && r < 1.0 - t * 0.65;
    float seg = floor((ang + 3.14159) / 6.28318 * 24.0);
    float sf = fract((ang + 3.14159) / 6.28318 * 24.0);
    bool glyph = r > 1.0 - t * 0.62 && r < 1.0 - t * 0.38 && h21(vec2(seg, 3.0)) > 0.35 && sf > 0.2 && sf < 0.8 && fract(r * hp * 0.5 + h21(vec2(seg, 1.0))) > 0.3;
    bool inner = abs(r - 0.45) < 0.6 / hp && h21(vec2(floor((ang - uTime * P.y * 2.0) * 3.0), 9.0)) > 0.3;
    bool star = false;
    for (int k = 0; k < 3; k++) {
      float a = float(k) * 2.0944 + uTime * P.y * -0.5;
      vec2 d1 = vec2(cos(a), sin(a)) * 0.9, d2 = vec2(cos(a + 2.0944), sin(a + 2.0944)) * 0.9;
      vec2 pa = L - d1, ba = d2 - d1;
      float hh = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0);
      if (length(pa - ba * hh) < 0.7 / hp) star = true;
    }
    if (outer || band1) return vec4(col.rgb, 1.0);
    if (glyph) return vec4(mix(col.rgb, vec3(1.0), 0.5), 1.0);
    if (inner || star) return vec4(col2.rgb, 1.0);
    return vec4(0);
  }
  if (kind == 9) { // vortex: P.y arms, P.z twist
    if (r > 1.0) return vec4(0);
    float ang = atan(L.y, L.x + 1e-5);
    float v = fract(ang / 6.28318 * P.y + r * P.z - uTime * 1.5);
    float m = smoothstep(0.0, 0.5, v) * (1.0 - smoothstep(0.5, 1.0, v));
    // P.w > 0: a hollow wind band peaking at radius P.w (tornado walls) instead of a centre-heavy swirl
    float fall = P.w > 0.0 ? clamp(1.0 - abs(r - P.w) / 0.38, 0.0, 1.0) : 1.0 - r * 0.8;
    float b = band(m * fall, 4.0);
    if (b <= 0.0) return vec4(0);
    return vec4(fxRamp(b, col.rgb, col2.rgb), b);
  }
  if (kind == 10) { // 4-point sparkle
    vec2 a = abs(L);
    float v = max(1.0 - (a.x * 6.0 + a.y), 1.0 - (a.y * 6.0 + a.x));
    v = max(v, 1.0 - r * 2.2);
    float b = band(clamp(v, 0.0, 1.0), 3.0);
    if (b <= 0.0) return vec4(0);
    return vec4(fxRamp(b, col.rgb, col2.rgb), 1.0);
  }
  if (kind == 11) { // solid square
    return vec4(col.rgb, 1.0);
  }
  if (kind == 12) { // fan / cone wedge along +x, P.y half angle, P.z progress (outer radius)
    float ang = abs(atan(L.y, L.x + 1e-5));
    if (ang > P.y || r > P.z || r < P.z - 0.45) return vec4(0);
    float v = (r - (P.z - 0.45)) / 0.45 * (1.0 - ang / P.y * 0.6);
    float b = band(clamp(v, 0.0, 1.0), 4.0);
    if (b <= 0.0) return vec4(0);
    return vec4(fxRamp(b, col.rgb, col2.rgb), b);
  }
  if (kind == 13) { // noisy shock ring, P.y thickness (0..1), P.z fade
    float ang = atan(L.y, L.x + 1e-5);
    // wobble in pixels, not in radius: big rings stay round instead of turning to jelly
    float n = vn(vec2(ang * 4.0 + E.w, uTime * 2.0)) * min(0.12, 7.0 / hp);
    float t = P.y;
    float d = abs(r - (1.0 - t * 0.5) + n);
    if (d > t * 0.5) return vec4(0);
    float v = 1.0 - d / (t * 0.5);
    v *= 1.0 - P.z;
    float b = band(v, 3.0);
    if (b <= 0.0) return vec4(0);
    // the crest keeps its colour (the shared ramp's white-hot core turned every shockwave into a white scribble)
    vec3 rc = b > 0.86 ? mix(col.rgb, vec3(1.0), 0.3) : b > 0.5 ? mix(col2.rgb, col.rgb, 0.7) : col2.rgb;
    return vec4(rc, b);
  }
  if (kind == 14) { // smoke puff (soft alpha)
    float n = fbm2(L * 2.0 + E.w + vec2(0.0, uTime * 0.6));
    float v = (1.0 - r) + (n - 0.5) * 0.8;
    v *= col.a;
    if (v <= 0.0) return vec4(0);
    return vec4(mix(col2.rgb, col.rgb, smoothstep(0.35, 0.55, v)), clamp(v * 1.6, 0.0, 1.0));
  }
  if (kind == 15) { // ground crack: radial jagged lines, P.y count, P.z glow
    float ang = atan(L.y, L.x + 1e-5);
    float cnt = max(P.y, 5.0);
    float sector = floor((ang + 3.14159) / 6.28318 * cnt);
    float ca = (sector + 0.5) / cnt * 6.28318 - 3.14159 + (h21(vec2(sector, E.w)) - 0.5) * 0.5;
    float wob = (vn(vec2(r * 9.0, sector + E.w)) - 0.5) * 0.25;
    float da = abs(mod(ang - ca + wob + 3.14159, 6.28318) - 3.14159) * r * hp;
    float len = 0.5 + 0.5 * h21(vec2(sector, E.w + 1.0));
    if (r > len || r < 0.08) return vec4(0);
    if (da < 0.8) return vec4(col.rgb, 1.0);
    if (da < 1.8 && P.z > 0.0) return vec4(col2.rgb, 0.6);
    return vec4(0);
  }
  if (kind == 16) { // orb with bright core + rim
    if (r > 1.0) return vec4(0);
    vec2 hl = L - vec2(-0.35, -0.35);
    float v = 1.0 - r * 0.7;
    if (length(hl) < 0.3) v = 1.0;
    float b = band(v, 4.0);
    return vec4(fxRamp(b, col.rgb, col2.rgb), 1.0);
  }
  if (kind == 17) { // feather / leaf: ellipse along x with spine
    vec2 q = L;
    float e = q.x * q.x + q.y * q.y * 6.0;
    if (e > 1.0) return vec4(0);
    if (abs(q.y) < 1.0 / size.y && q.x < 0.9) return vec4(col2.rgb, 1.0);
    return vec4(q.y < 0.0 ? col.rgb : mix(col.rgb, col2.rgb, 0.35), 1.0);
  }
  if (kind == 18) { // petal teardrop
    vec2 q = L;
    float w = (1.0 - q.x) * 0.5;
    if (q.x < -0.6 || abs(q.y) > w + (q.x < -0.2 ? (q.x + 0.6) : 0.4) * 0.0) {}
    float d = length(vec2(q.x + 0.2, q.y * 1.6));
    if (d > 0.8) return vec4(0);
    return vec4(q.y > 0.1 ? col2.rgb : col.rgb, 1.0);
  }
  return vec4(0);
}
`;

/** skin colour filter for textured effects: e2 = 10 + hue (radians), e1 = saturation (see view/vfx.ts filtC) */
const SKIN_FILT = /* glsl */ `
vec3 skinFilt(vec3 c){
  if (vE.z < 5.0) return c;
  if (vE.z > 19.5) {
    float th = vE.z - 20.0;
    vec3 k6 = mod(vec3(5.0, 3.0, 1.0) + th / 1.0471976, 6.0);
    vec3 t = 1.0 - 0.72 * clamp(min(k6, 4.0 - k6), 0.0, 1.0);
    t /= dot(t, vec3(0.299, 0.587, 0.114));
    float l = dot(c, vec3(0.299, 0.587, 0.114));
    return mix(vec3(l), t * l, vE.y);
  }
  float h = vE.z - 10.0, ca = cos(h), sa = sin(h);
  const float k = 0.57735027;
  float d = (c.r + c.g + c.b) / 3.0 * (1.0 - ca);
  vec3 r = c * ca + k * vec3(c.b - c.g, c.r - c.b, c.g - c.r) * sa + d;
  float l = dot(r, vec3(0.299, 0.587, 0.114));
  return max(vec3(0.0), mix(vec3(l), r, vE.y));
}`;

/** G-buffer pass: albedo + normal/emissive. Binary alpha (discard), ordered-dither transparency. */
export const GBUF_FS = /* glsl */ `#version 300 es
precision highp float;
in vec2 vUV; in vec2 vL; in vec2 vSize; in vec4 vCol; in vec4 vCol2;
flat in vec4 vP; flat in vec4 vQ; flat in vec4 vE;
uniform sampler2D uColor;
uniform sampler2D uNrm;
layout(location=0) out vec4 oC;
layout(location=1) out vec4 oN;
${SHAPES}
${SKIN_FILT}
void main(){
  int kind = int(vP.x + 0.5);
  float fade = vCol.a;
  if (fade < 0.999 && bayer4(gl_FragCoord.xy) >= fade) discard;
  if (kind == 0) {
    vec4 c = texture(uColor, vUV);
    if (c.a < 0.5) discard;
    vec4 n = texture(uNrm, vUV);
    vec3 col = skinFilt(c.rgb) * vCol.rgb;
    // flash toward col2 by col2.a
    col = mix(col, vCol2.rgb, vCol2.a);
    float nx = n.r;
    if (mod(vQ.z, 2.0) >= 1.0) nx = 1.0 - nx; // mirrored sprite: flip normal x
    float unlit = mod(floor(vQ.z / 2.0), 2.0);
    float gnd = mod(floor(vQ.z / 4.0), 2.0);
    oC = vec4(col, 1.0);
    // e3 > 0 scales the atlas emissive (skins)
    oN = vec4(nx, n.g, max(n.b * (vE.w > 0.0 ? vE.w : 1.0), vE.x), unlit > 0.5 ? 0.5 : gnd > 0.5 ? 0.875 : 1.0);
    return;
  }
  vec4 s = shape(kind, vL, vSize, vCol, vCol2, vP, vE);
  if (s.a < 0.5) discard;
  float unlit = mod(floor(vQ.z / 2.0), 2.0);
  oC = vec4(s.rgb, 1.0);
  // ground-facing normal for decals
  oN = vec4(0.5, 0.82, vE.x, unlit > 0.5 ? 0.5 : 1.0);
}`;

/**
 * G-buffer program for plain sprites (kind 0) and solid squares (kind 11): exactly GBUF_FS's
 * output for those kinds, without the shape library, so the full-screen ground and every hero
 * run a small shader (the uber-shader's register pressure slows every fragment on mobile GPUs).
 */
export const GBUF_SPRITE_FS = /* glsl */ `#version 300 es
precision highp float;
in vec2 vUV; in vec2 vL; in vec2 vSize; in vec4 vCol; in vec4 vCol2;
flat in vec4 vP; flat in vec4 vQ; flat in vec4 vE;
uniform sampler2D uColor;
uniform sampler2D uNrm;
layout(location=0) out vec4 oC;
layout(location=1) out vec4 oN;
${BAYER}
${SKIN_FILT}
void main(){
  float fade = vCol.a;
  if (fade < 0.999 && bayer4(gl_FragCoord.xy) >= fade) discard;
  float unlit = mod(floor(vQ.z / 2.0), 2.0);
  if (vP.x > 0.5) { // solid square
    oC = vec4(vCol.rgb, 1.0);
    oN = vec4(0.5, 0.82, vE.x, unlit > 0.5 ? 0.5 : 1.0);
    return;
  }
  vec4 c = texture(uColor, vUV);
  if (c.a < 0.5) discard;
  vec4 n = texture(uNrm, vUV);
  vec3 col = skinFilt(c.rgb) * vCol.rgb;
  col = mix(col, vCol2.rgb, vCol2.a);
  float nx = n.r;
  if (mod(vQ.z, 2.0) >= 1.0) nx = 1.0 - nx;
  float gnd = mod(floor(vQ.z / 4.0), 2.0);
  oC = vec4(col, 1.0);
  oN = vec4(nx, n.g, max(n.b * (vE.w > 0.0 ? vE.w : 1.0), vE.x), unlit > 0.5 ? 0.5 : gnd > 0.5 ? 0.875 : 1.0);
}`;

/** Effect pass (HDR, blended over the lit scene). */
export const FX_FS = /* glsl */ `#version 300 es
precision highp float;
in vec2 vUV; in vec2 vL; in vec2 vSize; in vec4 vCol; in vec4 vCol2;
flat in vec4 vP; flat in vec4 vQ; flat in vec4 vE;
uniform sampler2D uColor;
uniform int uMode; // 0 alpha blend, 1 multiply (ground shadows), 2 additive glow
out vec4 o;
${SHAPES}
${SKIN_FILT}
vec4 outFx(vec3 c, float a){
  if (a <= 0.004) discard;
  if (uMode == 1) return vec4(mix(vec3(1.0), c, a), 1.0);
  if (uMode == 2) return vec4(c * a, 1.0);
  return vec4(c, a);
}
void main(){
  int kind = int(vP.x + 0.5);
  float inten = max(vQ.w, 0.0);
  if (kind == 0) {
    vec4 c = texture(uColor, vUV);
    if (c.a < 0.5) discard;
    vec3 col = mix(skinFilt(c.rgb) * vCol.rgb, vCol2.rgb, vCol2.a);
    o = outFx(col * inten, vCol.a);
    return;
  }
  vec4 s = shape(kind, vL, vSize, vCol, vCol2, vP, vE);
  if (s.a <= 0.0) discard;
  // shapes are solid wherever they draw; only the soft ones (ring fade, bolt halo, smoke) carry real alpha
  float sa = (kind == 2 || kind == 7 || kind == 14) ? clamp(s.a, 0.0, 1.0) : 1.0;
  o = outFx(s.rgb * inten, sa * vCol.a);
}`;

export const FULL_VS = /* glsl */ `#version 300 es
layout(location=0) in vec2 aCorner;
out vec2 vUV;
void main(){ vUV = aCorner; gl_Position = vec4(aCorner * 2.0 - 1.0, 0.0, 1.0); }`;

/** Lighting: albedo * (ambient + quantised dynamic lights) + emissive; sky where empty. */
export const LIGHT_FS = /* glsl */ `#version 300 es
precision highp float;
in vec2 vUV;
uniform sampler2D gC;
uniform sampler2D gN;
uniform vec4 uL0[48];
uniform vec4 uL1[48];
uniform int uNL;
uniform highp usampler2D uTiles;
uniform float uTile;
uniform vec3 uAmb;
uniform float uEmis;
uniform float uTime;
uniform vec2 uView;
uniform vec2 uCam;
uniform vec4 uSkyTop;
uniform vec4 uSkyBot;
uniform vec4 uCloud;
uniform float uSkyDark;
uniform float uCloudShadow;
uniform float uSnow;
out vec4 o;
float bayer4(vec2 p){
  ivec2 i = ivec2(mod(p, 4.0));
  int idx = i.x + i.y * 4;
  int m[16] = int[16](0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5);
  return (float(m[idx]) + 0.5) / 16.0;
}
float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
// exact integer lattice hash: identical on every GPU and for any cell (float hashes drifted on some phones and broke the noise into seams)
float ih21(vec2 c){ uvec2 q = uvec2(ivec2(c) + 131072); q = q * uvec2(1597334677u, 3812015801u); uint n = (q.x ^ q.y) * 1597334677u; n ^= n >> 16; return float(n >> 8) * (1.0 / 16777216.0); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(ih21(i), ih21(i+vec2(1,0)), f.x), mix(ih21(i+vec2(0,1)), ih21(i+vec2(1,1)), f.x), f.y); }
float fbm(vec2 p){ float s=0.0,a=0.5; for(int i=0;i<5;i++){ s+=a*vn(p); p=p*2.02+3.7; a*=0.5;} return s; }
vec3 sky(vec2 px){
  // px in internal pixels, y down
  vec2 w = px + uCam;
  float g = clamp(px.y / uView.y, 0.0, 1.0);
  vec3 c = mix(uSkyTop.rgb, uSkyBot.rgb, g);
  // two cloud layers drifting (parallax), banded
  float n1 = fbm(vec2(w.x * 0.012 + uTime * 0.012, w.y * 0.03));
  float n2 = fbm(vec2(w.x * 0.02 - uTime * 0.02 + 9.0, w.y * 0.05 + 3.0));
  float c1 = n1 + g * 0.25 - 0.55;
  float c2 = n2 + g * 0.35 - 0.62;
  c = mix(c, uCloud.rgb * 0.82, 0.55 * smoothstep(-0.015, 0.015, c1));
  c = mix(c, uCloud.rgb, 0.7 * smoothstep(0.065, 0.095, c1));
  c = mix(c, uCloud.rgb * 1.05, 0.65 * smoothstep(-0.015, 0.015, c2));
  c = mix(c, mix(uCloud.rgb, vec3(1.0), 0.35), 0.8 * smoothstep(0.085, 0.115, c2));
  // stars on dark sky
  if (uSkyDark > 0.0 && ih21(floor(w * 0.5)) > 0.995) c += vec3(0.6, 0.65, 0.8) * uSkyDark * (0.5 + 0.5 * sin(uTime * 3.0 + ih21(floor(w)) * 30.0));
  return c;
}
void main(){
  ivec2 ip = ivec2(gl_FragCoord.xy);
  vec4 n = texelFetch(gN, ip, 0);
  vec2 px = vec2(gl_FragCoord.x, uView.y - gl_FragCoord.y);
  if (n.a < 0.25) { o = vec4(sky(px) * (uAmb * 0.6 + 0.4), 1.0); return; }
  vec3 a = texelFetch(gC, ip, 0).rgb;
  if (n.a < 0.75) { o = vec4(a * (1.0 + n.b * uEmis), 1.0); return; } // unlit
  vec3 nv = vec3(n.r * 2.0 - 1.0, n.g * 2.0 - 1.0, 0.0);
  nv.z = sqrt(max(0.0, 1.0 - dot(nv.xy, nv.xy)));
  if (uSnow > 0.0 && n.a < 0.95) {
    // fresh snow on the open ground: settles first on flat, upward-facing stone and grass in
    // world-anchored drifts, stepped into two dithered bands so it reads as pixel art
    vec2 w = px + uCam;
    float up = clamp(nv.y * 1.6 + 0.2, 0.0, 1.0);
    float dr = fbm(w * vec2(0.018, 0.026)) * 0.8 + vn(w * 0.11) * 0.2;
    float k = dr * up + uSnow - 0.96;
    float cov = smoothstep(-0.02, 0.12, k) * 0.64;
    a = mix(a, vec3(0.86, 0.9, 0.98), cov);
  }
  vec3 acc = vec3(0.0);
  // only the lights binned into this pixel's tile (same order and sum as looping over all of them)
  uvec2 tm = uNL > 0 ? texelFetch(uTiles, ivec2(floor(px / uTile)), 0).rg : uvec2(0u);
  for (int w = 0; w < 2; w++) {
   uint bits = w == 0 ? tm.r : tm.g;
   while (bits != 0u) {
    // index of the lowest set bit (no findLSB in GLSL ES 3.0): exponent of the isolated bit as a float
    int i = int((floatBitsToUint(float(bits & (~bits + 1u))) >> 23) - 127u) + w * 32;
    bits &= bits - 1u;
    vec4 l0 = uL0[i];
    vec4 l1 = uL1[i];
    vec2 d = l0.xy - px;
    d.y /= 0.77; // ground foreshortening
    float dist = length(d);
    if (dist > l0.w) continue;
    vec3 L = normalize(vec3(d.x, -d.y * 0.77, l0.z));
    float ndl = max(dot(nv, L), 0.0) * 0.75 + 0.25;
    float att = 1.0 - dist / l0.w;
    att *= att;
    acc += l1.rgb * l1.a * att * ndl;
   }
  }
  // smooth dynamic light (the old ordered-dither bands read as a noisy mesh on phones)
  vec3 q = acc;
  vec3 amb = uAmb;
  if (uCloudShadow > 0.0) {
    // drifting cloud shadows (world-anchored, soft-edged, slightly cool)
    vec2 w = px + uCam;
    float cn = fbm(vec2(w.x * 0.0042 + uTime * 0.018, w.y * 0.0065 + uTime * 0.007));
    float sh = smoothstep(0.0, 0.09, cn - 0.52);
    vec3 m = mix(vec3(1.0), vec3(0.7, 0.74, 0.88), sh * uCloudShadow / 0.2);
    amb *= m;
    q *= mix(vec3(1.0), m, 0.5);
  }
  vec3 lit = a * (amb + q) + a * n.b * uEmis;
  o = vec4(lit, 1.0);
}`;

export const BRIGHT_FS = /* glsl */ `#version 300 es
precision highp float;
in vec2 vUV;
uniform sampler2D uSrc;
uniform float uThr;
out vec4 o;
void main(){
  vec3 c = texture(uSrc, vUV).rgb;
  float l = max(c.r, max(c.g, c.b));
  float k = max(l - uThr, 0.0) / max(l, 0.0001);
  o = vec4(c * k, 1.0);
}`;

/**
 * Additive glow composite: every additive effect accumulates in its own buffer, then lands on the
 * scene through a soft knee, so one effect keeps its full punch while ten overlapping ones can no
 * longer stack into a white-out (hue is kept: the brightest channel is compressed, the rest scaled).
 */
export const GLOW_FS = /* glsl */ `#version 300 es
precision highp float;
in vec2 vUV;
uniform sampler2D uSrc;
uniform float uKnee;
uniform float uMax;
out vec4 o;
void main(){
  vec3 g = texture(uSrc, vUV).rgb;
  float m = max(g.r, max(g.g, g.b));
  float r = uMax - uKnee;
  float t = m <= uKnee ? m : uKnee + r * (1.0 - exp(-(m - uKnee) / r));
  o = vec4(g * (t / max(m, 0.0001)), 1.0);
}`;

export const BLUR_FS = /* glsl */ `#version 300 es
precision highp float;
in vec2 vUV;
uniform sampler2D uSrc;
uniform vec2 uDir;
out vec4 o;
void main(){
  vec3 s = texture(uSrc, vUV).rgb * 0.227027;
  s += texture(uSrc, vUV + uDir * 1.3846).rgb * 0.3162162;
  s += texture(uSrc, vUV - uDir * 1.3846).rgb * 0.3162162;
  s += texture(uSrc, vUV + uDir * 3.2308).rgb * 0.0702703;
  s += texture(uSrc, vUV - uDir * 3.2308).rgb * 0.0702703;
  o = vec4(s, 1.0);
}`;

/** fold the bloom chain into one half-res texture for the composite */
export const BLOOM_MIX_FS = /* glsl */ `#version 300 es
precision highp float;
in vec2 vUV;
uniform sampler2D uB1;
uniform sampler2D uB2;
uniform sampler2D uB3;
out vec4 o;
void main(){ o = vec4(texture(uB1, vUV).rgb * 0.5 + texture(uB2, vUV).rgb * 0.8 + texture(uB3, vUV).rgb * 1.1, 1.0); }`;

export const COPY_FS = /* glsl */ `#version 300 es
precision highp float;
in vec2 vUV;
uniform sampler2D uSrc;
out vec4 o;
void main(){ o = texture(uSrc, vUV); }`;

/** Final composite at screen resolution. */
export const COMPOSITE_FS = /* glsl */ `#version 300 es
precision highp float;
in vec2 vUV;
uniform sampler2D uScene;
uniform sampler2D uBloomTex; // B1*0.5 + B2*0.8 + B3*1.1, pre-mixed at half res
uniform vec2 uView;     // internal size
uniform vec2 uScreen;   // screen px
uniform vec2 uFocus;    // zoom focus (internal uv)
uniform float uZoom;
uniform vec2 uShake;    // internal px
uniform float uBloom;
uniform float uCA;
uniform float uSat;
uniform float uContrast;
uniform float uVignette;
uniform float uDanger;
/** desat spotlight: internal-px centre + radius; the caster keeps its colour while the world greys (r = 0: off) */
uniform vec3 uKeep;
uniform vec4 uFlash;
uniform float uDesat;
uniform float uLetter;
uniform vec3 uTint;
uniform float uTime;
uniform vec4 uShock[6]; // x,y (internal px), radius px, strength
uniform int uNShock;
uniform float uSpeedLines;
uniform vec2 uSpeedCenter;
out vec4 o;
float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
// exact integer lattice hash: identical on every GPU and for any cell (float hashes drifted on some phones and broke the noise into seams)
float ih21(vec2 c){ uvec2 q = uvec2(ivec2(c) + 131072); q = q * uvec2(1597334677u, 3812015801u); uint n = (q.x ^ q.y) * 1597334677u; n ^= n >> 16; return float(n >> 8) * (1.0 / 16777216.0); }
vec3 sampleScene(vec2 uv){ return texture(uScene, uv).rgb; }
void main(){
  vec2 uv = vUV;
  // letterbox
  float lb = uLetter * 0.5;
  if (uv.y < lb * 0.28 || uv.y > 1.0 - lb * 0.28) { o = vec4(0.0, 0.0, 0.0, 1.0); return; }
  vec2 iuv = (uv - uFocus) / uZoom + uFocus + uShake / uView;
  // shockwave distortion
  vec2 ipx = vec2(iuv.x * uView.x, (1.0 - iuv.y) * uView.y);
  for (int i = 0; i < 6; i++) {
    if (i >= uNShock) break;
    vec4 s = uShock[i];
    vec2 d = ipx - s.xy;
    d.y /= 0.77;
    float r = length(d);
    float w = 10.0;
    float k = 1.0 - clamp(abs(r - s.z) / w, 0.0, 1.0);
    if (k > 0.0) {
      vec2 dir = d / max(r, 0.001);
      ipx -= dir * k * k * s.w;
    }
  }
  iuv = vec2(ipx.x / uView.x, 1.0 - ipx.y / uView.y);
  // snap to art pixel centres for crisp pixels
  vec2 snapped = (floor(iuv * uView) + 0.5) / uView;
  vec3 c;
  if (uCA > 0.0) {
    vec2 dir = (snapped - 0.5) * uCA / uView * 6.0;
    c = vec3(sampleScene(snapped + dir).r, sampleScene(snapped).g, sampleScene(snapped - dir).b);
  } else c = sampleScene(snapped);
  vec3 bl = texture(uBloomTex, iuv).rgb;
  c += bl * uBloom;
  // soft shoulder so HDR highlights don't clip harshly; leaves 0..0.8 untouched
  if (max(c.r, max(c.g, c.b)) > 0.8) c = mix(c, 0.8 + (1.0 - exp(-(c - 0.8) * 2.5)) * 0.35, step(0.8, c));
  float l = dot(c, vec3(0.299, 0.587, 0.114));
  c = mix(vec3(l), c, uSat);
  c = (c - 0.5) * uContrast + 0.5;
  c *= uTint;
  float dsk = uDesat;
  if (uKeep.z > 0.0 && dsk > 0.0) { vec2 kd = (ipx - uKeep.xy) * vec2(1.0, 0.8); dsk *= smoothstep(uKeep.z * 0.55, uKeep.z, length(kd)); }
  if (dsk > 0.0) c = mix(c, vec3(l) * vec3(0.85, 0.9, 1.1), dsk);
  // speed lines (cutscenes)
  if (uSpeedLines > 0.0) {
    vec2 d = uv - uSpeedCenter;
    d.x *= uScreen.x / uScreen.y;
    float a = atan(d.y, d.x);
    float n = h21(vec2(floor(a * 60.0), floor(uTime * 20.0)));
    float r = length(d);
    if (n > 0.8 && r > 0.25 + n * 0.2) c = mix(c, vec3(1.0), uSpeedLines * 0.6 * smoothstep(0.25, 0.7, r));
  }
  vec2 vd = uv - 0.5;
  c *= 1.0 - dot(vd, vd) * uVignette;
  // overtime: the edges bleed toward a hot red (luma-kept so it reads as light, not paint)
  if (uDanger > 0.0) {
    float dz = clamp(dot(vd, vd) * 3.2 - 0.12, 0.0, 1.0) * uDanger;
    c = mix(c, vec3(dot(c, vec3(0.3, 0.59, 0.11))) * vec3(1.9, 0.55, 0.45), dz);
  }
  if (uFlash.a > 0.0) c = mix(c, uFlash.rgb, uFlash.a);
  o = vec4(clamp(c, 0.0, 1.0), 1.0);
}`;

/** Screen-space overlay (UI-in-world: bars, numbers). Unlit, alpha-blended. */
export const OVERLAY_FS = /* glsl */ `#version 300 es
precision highp float;
in vec2 vUV; in vec2 vL; in vec2 vSize; in vec4 vCol; in vec4 vCol2;
flat in vec4 vP; flat in vec4 vQ; flat in vec4 vE;
uniform sampler2D uColor;
out vec4 o;
void main(){
  int kind = int(vP.x + 0.5);
  if (kind == 0) {
    vec4 c = texture(uColor, vUV);
    if (c.a < 0.5) discard;
    o = vec4(mix(c.rgb * vCol.rgb, vCol2.rgb, vCol2.a), vCol.a);
    return;
  }
  o = vCol;
}`;

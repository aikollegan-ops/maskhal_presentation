/**
 * Procedural skies for the ray tracer (brief §1.10 point 5), rendered once into cubemaps on the GPU.
 * Purely decorative content (no external images): star fields, faint nebulae and three
 * landmarks per side (spiral galaxy, ringed planet, bright star cluster) so the lensing is easy to read.
 *
 * Sky frame: +Z is the camera's angular position (the direction "outward" from the wormhole
 * through the camera), Y is up. Looking at the throat means looking along −Z.
 * Sida A (cool) puts its landmarks around −Z, so they appear lensed around the throat;
 * Sida B (warm) puts them around +Z, so they are seen through the throat from Sida A.
 */

export const FULLSCREEN_VERT = /* glsl */ `#version 300 es
in vec2 aPos;
out vec2 vUv;
void main() {
  vUv = aPos;
  gl_Position = vec4(aPos, 0.0, 1.0);
}`;

export const SKY_FRAG = /* glsl */ `#version 300 es
precision highp float;
precision highp int;
out vec4 outColor;
uniform int uFace;
uniform float uSize;
uniform int uSky; // 0 = Sida A, 1 = Sida B

const float PI = 3.14159265358979;

vec3 faceDir(int face, vec2 st) {
  float sc = 2.0 * st.x - 1.0;
  float tc = 2.0 * st.y - 1.0;
  if (face == 0) return vec3(1.0, -tc, -sc);
  if (face == 1) return vec3(-1.0, -tc, sc);
  if (face == 2) return vec3(sc, 1.0, tc);
  if (face == 3) return vec3(sc, -1.0, -tc);
  if (face == 4) return vec3(sc, -tc, 1.0);
  return vec3(-sc, -tc, -1.0);
}

vec3 hash33(vec3 p) {
  p = fract(p * vec3(0.1031, 0.1030, 0.0973));
  p += dot(p, p.yxz + 33.33);
  return fract((p.xxy + p.yxx) * p.zyx);
}
float hash13(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.zyx + 31.32);
  return fract((p.x + p.y) * p.z);
}

float vnoise(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float n000 = hash13(i), n100 = hash13(i + vec3(1, 0, 0));
  float n010 = hash13(i + vec3(0, 1, 0)), n110 = hash13(i + vec3(1, 1, 0));
  float n001 = hash13(i + vec3(0, 0, 1)), n101 = hash13(i + vec3(1, 0, 1));
  float n011 = hash13(i + vec3(0, 1, 1)), n111 = hash13(i + vec3(1, 1, 1));
  return mix(mix(mix(n000, n100, f.x), mix(n010, n110, f.x), f.y),
             mix(mix(n001, n101, f.x), mix(n011, n111, f.x), f.y), f.z);
}
float fbm(vec3 p) {
  float a = 0.5, s = 0.0;
  for (int i = 0; i < 6; i++) { s += a * vnoise(p); p = p * 2.03 + 11.7; a *= 0.5; }
  return s;
}

// Star colour from a 0..1 "temperature" value: orange → white → blue.
vec3 starColor(float t) {
  vec3 warm = vec3(1.0, 0.72, 0.45);
  vec3 white = vec3(1.0, 0.97, 0.92);
  vec3 blue = vec3(0.66, 0.78, 1.0);
  return t < 0.5 ? mix(warm, white, t * 2.0) : mix(white, blue, t * 2.0 - 1.0);
}

vec3 starLayer(vec3 d, float scale, float density, float sigma, float bright, float tempBias) {
  vec3 p = d * scale;
  vec3 c = floor(p);
  vec3 acc = vec3(0.0);
  for (int x = -1; x <= 1; x++)
  for (int y = -1; y <= 1; y++)
  for (int z = -1; z <= 1; z++) {
    vec3 cell = c + vec3(float(x), float(y), float(z));
    vec3 h = hash33(cell);
    if (h.x > density) continue;
    vec3 sp = cell + hash33(cell + 17.31);
    float rad = length(sp);
    if (abs(rad - scale) > 0.5) continue;
    vec3 sd = sp / rad;
    float ang = length(d - sd);
    float b = bright * pow(h.y, 5.0) + 0.08 * bright;
    float g = exp(-0.5 * ang * ang / (sigma * sigma));
    float halo = 0.04 * exp(-ang / (sigma * 5.0)) * smoothstep(0.6, 1.0, h.y);
    acc += (g + halo) * b * starColor(clamp(h.z + tempBias, 0.0, 1.0));
  }
  return acc;
}

// Local tangent-plane coordinates of d around centre c, in units of tan(radius).
vec2 localXY(vec3 d, vec3 c, float radius, float pa, out float front) {
  vec3 up = abs(c.y) < 0.95 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
  vec3 e1 = normalize(cross(up, c));
  vec3 e2 = cross(c, e1);
  float z = dot(d, c);
  front = z;
  vec2 q = vec2(dot(d, e1), dot(d, e2)) / max(z, 1e-4) / tan(radius);
  float cs = cos(pa), sn = sin(pa);
  return vec2(cs * q.x - sn * q.y, sn * q.x + cs * q.y);
}

vec3 spiralGalaxy(vec3 d, vec3 c, float radius, float pa, float incl, vec3 core, vec3 arms) {
  float front;
  vec2 q = localXY(d, c, radius, pa, front);
  if (front <= 0.0) return vec3(0.0);
  q.y /= cos(incl);
  float r = length(q);
  if (r > 1.6) return vec3(0.0);
  float th = atan(q.y, q.x);
  float arm = pow(0.5 + 0.5 * cos(2.0 * (th - 2.6 * log(r + 0.03))), 3.0);
  float clump = 0.55 + 0.9 * fbm(vec3(q * 7.0, 3.1));
  float disk = exp(-r / 0.32);
  float bulge = exp(-r * r / 0.012);
  float edge = 1.0 - smoothstep(1.1, 1.6, r);
  return (bulge * 1.25 * core + disk * (0.18 + 1.1 * arm * clump) * arms) * edge;
}

vec3 ringedPlanet(vec3 d, vec3 c, float radius, float pa, float tilt, vec3 base, vec3 band, vec3 ringCol) {
  float front;
  vec2 q = localXY(d, c, radius, pa, front);
  if (front <= 0.0) return vec3(0.0);
  vec3 col = vec3(0.0);
  float r = length(q);
  // Ring in a plane tilted by 'tilt': ellipse with minor axis sin(tilt).
  vec2 rq = vec2(q.x, q.y / sin(tilt));
  float rr = length(rq);
  float ring = smoothstep(1.32, 1.38, rr) * (1.0 - smoothstep(2.25, 2.35, rr));
  ring *= 0.55 + 0.45 * sin(rr * 38.0) * sin(rr * 11.0 + 1.0);
  ring *= 1.0 - 0.85 * smoothstep(1.78, 1.8, rr) * (1.0 - smoothstep(1.86, 1.88, rr));
  bool ringInFront = q.y < 0.0;
  if (r < 1.0) {
    vec3 nrm = vec3(q, sqrt(1.0 - r * r));
    vec3 light = normalize(vec3(-0.65, 0.45, 0.62));
    float lit = max(dot(nrm, light), 0.0);
    float bands = 0.5 + 0.5 * sin(q.y * 15.0 + 2.0 * fbm(vec3(q * 3.0, 1.7)));
    vec3 surf = mix(base, band, bands) * (0.04 + 1.05 * lit);
    float aa = 1.0 - smoothstep(0.985, 1.0, r);
    col = surf * aa;
    if (ringInFront) col = mix(col, ringCol * 0.9, ring * 0.85);
  } else {
    col = ringCol * ring * 0.75;
  }
  return col;
}

vec3 starCluster(vec3 d, vec3 c, float radius, vec3 tint) {
  float front;
  vec2 q = localXY(d, c, radius, 0.0, front);
  if (front <= 0.0) return vec3(0.0);
  float r2 = dot(q, q);
  if (r2 > 9.0) return vec3(0.0);
  vec3 acc = tint * 0.10 * exp(-r2 / 0.5);
  for (int i = 0; i < 48; i++) {
    vec3 h = hash33(vec3(float(i), 7.0, 3.0) + c * 13.0);
    vec3 h2 = hash33(vec3(float(i), 1.3, 9.1) + c * 5.0);
    // Box–Muller for a Gaussian spread of stars.
    float rad = sqrt(-2.0 * log(max(h.x, 1e-3))) * 0.45;
    vec2 sp = rad * vec2(cos(6.2831853 * h.y), sin(6.2831853 * h.y));
    float dist = length(q - sp) * tan(radius);
    float b = 0.5 + 1.8 * pow(h.z, 3.0);
    float s = 0.0013 + 0.0012 * h2.x;
    acc += b * exp(-0.5 * dist * dist / (s * s)) * mix(tint, vec3(1.0), 0.45 + 0.3 * h2.y);
  }
  return acc;
}

void main() {
  vec2 st = gl_FragCoord.xy / uSize;
  vec3 d = normalize(faceDir(uFace, st));
  vec3 col;
  if (uSky == 0) {
    // Sida A: cool blue/violet.
    float band = exp(-pow(dot(d, normalize(vec3(0.35, 1.0, 0.25))), 2.0) / 0.06);
    float neb = fbm(d * 2.6 + 4.0);
    float neb2 = fbm(d * 6.0 + 1.0);
    col = vec3(0.006, 0.008, 0.02);
    col += band * vec3(0.05, 0.06, 0.13) * (0.4 + neb2);
    col += pow(neb, 3.0) * vec3(0.10, 0.07, 0.22) * 0.9;
    col += pow(neb2, 4.0) * vec3(0.03, 0.08, 0.16);
    col += starLayer(d, 90.0, 0.07, 0.0013, 1.6, 0.25);
    col += starLayer(d, 240.0, 0.06, 0.0010, 0.55, 0.3) * (0.6 + 0.8 * band);
    col += spiralGalaxy(d, normalize(vec3(-0.27, 0.14, -1.0)), 0.13, 0.6, 0.9, vec3(1.0, 0.93, 0.85), vec3(0.55, 0.68, 1.0));
    col += ringedPlanet(d, normalize(vec3(0.62, 0.3, -0.75)), 0.055, -0.35, 0.32, vec3(0.62, 0.78, 0.9), vec3(0.42, 0.55, 0.78), vec3(0.78, 0.84, 0.95));
    col += starCluster(d, normalize(vec3(-0.68, -0.38, -0.62)), 0.07, vec3(0.6, 0.75, 1.0));
  } else {
    // Sida B: warm gold/red.
    float band = exp(-pow(dot(d, normalize(vec3(-0.4, 1.0, -0.2))), 2.0) / 0.07);
    float neb = fbm(d * 2.4 + 9.0);
    float neb2 = fbm(d * 5.5 + 3.0);
    col = vec3(0.03, 0.013, 0.006);
    col += band * vec3(0.22, 0.12, 0.04) * (0.4 + neb2);
    col += pow(neb, 2.5) * vec3(0.42, 0.13, 0.06);
    col += pow(neb2, 3.5) * vec3(0.28, 0.17, 0.05);
    col += starLayer(d, 90.0, 0.07, 0.0013, 1.6, -0.25);
    col += starLayer(d, 240.0, 0.06, 0.0010, 0.55, -0.3) * (0.6 + 0.8 * band);
    col += 1.4 * spiralGalaxy(d, normalize(vec3(0.16, 0.1, 1.0)), 0.3, -0.4, 0.75, vec3(1.0, 0.9, 0.7), vec3(1.0, 0.66, 0.32));
    col += ringedPlanet(d, normalize(vec3(-0.48, -0.22, 0.85)), 0.075, 0.25, 0.28, vec3(0.95, 0.62, 0.34), vec3(0.7, 0.32, 0.16), vec3(0.98, 0.82, 0.6));
    col += starCluster(d, normalize(vec3(0.42, -0.45, 0.8)), 0.06, vec3(1.0, 0.55, 0.35));
    float red = smoothstep(0.55, 0.75, fbm(d * 9.0 + 2.0)) * exp(-pow(length(d - normalize(vec3(0.42, -0.45, 0.8))), 2.0) / 0.02);
    col += red * vec3(0.5, 0.08, 0.06);
  }
  outColor = vec4(col, 1.0);
}`;

/** Main ray-tracer fragment shader: table lookup, sky reconstruction, grid and redshift. */
export const TRACE_FRAG = /* glsl */ `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;
in vec2 vUv;
out vec4 outColor;
uniform sampler2D uTable;      // RG32F: (psi, side), row width 1024
uniform samplerCube uSkyA;
uniform samplerCube uSkyB;
uniform vec4 uSegA[3];         // a0, a1, i0, count
uniform vec4 uSegB[3];         // mode (0 none, 1 left, 2 right), trapped, dMin, d1
uniform int uSegCount;
uniform mat3 uView;            // camera space -> world
uniform mat3 uSkyRot;          // world -> sky frame
uniform vec2 uTanHalf;         // tan(fov_x/2), tan(fov_y/2)
uniform int uGrid;
uniform float uShift;          // frequency factor e^{-Phi(l_c)} (1 when off)
uniform float uFade;

const float LOGF = 0.5;
const float PI = 3.14159265358979;

float tOfDelta(float delta, float D, vec4 b) {
  float t;
  if (delta <= b.w) t = LOGF * log(max(delta, b.z) / b.z) / log(b.w / b.z);
  else t = LOGF + (delta - b.w) / (D - b.w) * (1.0 - LOGF);
  return clamp(t, 0.0, 1.0);
}

vec2 fetchT(int i) {
  return texelFetch(uTable, ivec2(i & 1023, i >> 10), 0).rg;
}

// Piecewise-linear spectrum through the three colour channels (R 610 nm, G 550 nm, B 465 nm),
// extended to the infrared and ultraviolet so that shifted light is not lost.
float spectrum(float lam, vec3 c) {
  if (lam <= 300.0 || lam >= 1000.0) return 0.0;
  if (lam < 465.0) return c.b * clamp((lam - 300.0) / 165.0, 0.0, 1.0);
  if (lam < 550.0) return mix(c.b, c.g, (lam - 465.0) / 85.0);
  if (lam < 610.0) return mix(c.g, c.r, (lam - 550.0) / 60.0);
  return c.r * (1000.0 - lam) / 390.0;
}

vec3 shiftColor(vec3 c, float D) {
  if (abs(D - 1.0) < 1e-5) return c;
  // Observed wavelength lambda receives light emitted at lambda * D; total intensity scales as D^4.
  vec3 lam = vec3(610.0, 550.0, 465.0) * D;
  vec3 o = vec3(spectrum(lam.r, c), spectrum(lam.g, c), spectrum(lam.b, c));
  return o * D * D * D * D;
}

float gridLines(vec3 q, float px) {
  float lat = asin(clamp(q.y, -1.0, 1.0));
  float lon = atan(q.z, q.x);
  float step = PI / 12.0; // 15 degrees
  float dLat = abs(fract(lat / step + 0.5) - 0.5) * step;
  float dLon = abs(fract(lon / step + 0.5) - 0.5) * step * cos(lat);
  // Anti-aliased line width from the pixel footprint, capped so strongly lensed regions keep thin lines.
  float w = clamp(px, 1e-5, 0.035);
  float l1 = 1.0 - smoothstep(0.6 * w, 1.6 * w, dLat);
  float l2 = 1.0 - smoothstep(0.6 * w, 1.6 * w, dLon);
  float main = 0.0;
  main = max(main, 1.0 - smoothstep(0.6 * w, 2.4 * w, abs(lat)));
  return clamp(max(max(l1, l2) * 0.75, main), 0.0, 1.0);
}

void main() {
  vec3 dc = normalize(vec3(vUv * uTanHalf, -1.0));
  vec3 d = uView * dc;
  float perp = length(d.xy);
  float alpha = atan(perp, -d.z);

  int k = 0;
  for (int j = 0; j < 3; j++) {
    if (j >= uSegCount) break;
    k = j;
    if (alpha <= uSegA[j].y) break;
  }
  vec4 sa = uSegA[k];
  vec4 sb = uSegB[k];
  float D = sa.y - sa.x;
  float s;
  if (sb.x < 0.5) s = D > 0.0 ? clamp((alpha - sa.x) / D, 0.0, 1.0) : 0.0;
  else if (sb.x < 1.5) s = tOfDelta(alpha - sa.x, D, sb);
  else s = 1.0 - tOfDelta(sa.y - alpha, D, sb);
  float x = sa.z + s * (sa.w - 1.0);
  int i = min(int(floor(x)), int(sa.z + sa.w) - 2);
  i = max(i, int(sa.z));
  float f = clamp(x - float(i), 0.0, 1.0);
  vec2 t0 = fetchT(i);
  vec2 t1 = fetchT(i + 1);
  float side = f < 0.5 ? t0.y : t1.y;
  bool dark = sb.y > 0.5 || abs(t0.y) < 0.5 || abs(t1.y) < 0.5;
  float psi = dark ? 0.0 : mix(t0.x, t1.x, f);

  vec2 ep = perp > 1e-9 ? d.xy / perp : vec2(1.0, 0.0);
  vec3 sky = vec3(sin(psi) * ep, cos(psi));
  vec3 q = uSkyRot * sky;

  // Derivatives in uniform control flow (used for mip selection and line widths).
  vec3 qx = dFdx(q);
  vec3 qy = dFdy(q);
  float px = max(length(qx), length(qy));

  vec3 col;
  if (uGrid == 1) {
    float g = gridLines(q, px);
    vec3 bg = side > 0.0 ? vec3(0.02, 0.035, 0.07) : vec3(0.07, 0.04, 0.015);
    vec3 fg = side > 0.0 ? vec3(0.45, 0.72, 1.0) : vec3(1.0, 0.72, 0.36);
    col = mix(bg, fg, g);
  } else {
    vec3 ca = textureGrad(uSkyA, q, qx, qy).rgb;
    vec3 cb = textureGrad(uSkyB, q, qx, qy).rgb;
    col = side > 0.0 ? ca : cb;
  }
  col = shiftColor(col, uShift);
  if (dark) col = vec3(0.0);
  outColor = vec4(col * uFade, 1.0);
}`;

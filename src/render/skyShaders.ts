/**
 * Procedural skies for the ray tracer (brief §1.10 point 5), rendered once into cubemaps on the GPU.
 * Purely decorative content (no external images): star fields, faint nebulae and three
 * landmarks per side (spiral galaxy, ringed planet, bright star cluster) so the lensing is easy to read.
 *
 * Sky frame: +Z is the camera's angular position (the direction "outward" from the wormhole
 * through the camera), Y is up. Looking at the throat means looking along −Z.
 * Both skies use natural colours (no colour coding of the sides). Sida A puts its landmarks
 * around −Z, so they appear lensed around the throat; Sida B puts them around +Z, so they are
 * seen through the throat from Sida A.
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

// Faint emission nebula (hydrogen-alpha red with a pink core), natural colours.
vec3 emissionNebula(vec3 d, vec3 c, float radius, float seed) {
  float front;
  vec2 q = localXY(d, c, radius, 0.4, front);
  if (front <= 0.0) return vec3(0.0);
  float r = length(q);
  if (r > 2.2) return vec3(0.0);
  float n = fbm(vec3(q * 2.2, seed));
  float m = fbm(vec3(q * 6.0, seed + 4.0));
  float shape = smoothstep(0.42, 0.75, n + 0.35 * (1.0 - r)) * (1.0 - smoothstep(1.2, 2.2, r));
  float dust = smoothstep(0.55, 0.75, m);
  return shape * (1.0 - 0.75 * dust) * (vec3(0.42, 0.07, 0.10) + 0.25 * m * vec3(0.5, 0.25, 0.35));
}

// Old, centrally concentrated globular cluster: many faint yellow-white stars.
vec3 globularCluster(vec3 d, vec3 c, float radius) {
  float front;
  vec2 q = localXY(d, c, radius, 0.0, front);
  if (front <= 0.0) return vec3(0.0);
  float r2 = dot(q, q);
  if (r2 > 9.0) return vec3(0.0);
  vec3 tint = vec3(1.0, 0.88, 0.7);
  vec3 acc = tint * 0.35 * exp(-r2 / 0.06) + tint * 0.06 * exp(-r2 / 0.6);
  for (int i = 0; i < 64; i++) {
    vec3 h = hash33(vec3(float(i), 4.0, 8.0) + c * 11.0);
    float rad = sqrt(-2.0 * log(max(h.x, 1e-3))) * 0.32;
    vec2 sp = rad * vec2(cos(6.2831853 * h.y), sin(6.2831853 * h.y));
    float dist = length(q - sp) * tan(radius);
    float s = 0.0011;
    acc += (0.25 + 0.9 * pow(h.z, 4.0)) * exp(-0.5 * dist * dist / (s * s)) * starColor(0.25 + 0.3 * h.z);
  }
  return acc;
}

// Milky-Way-like band: unresolved starlight with dark dust lanes, neutral to slightly warm.
vec3 galacticBand(vec3 d, vec3 pole, float width, float seed) {
  float lat = dot(d, pole);
  float band = exp(-lat * lat / width);
  float glow = fbm(d * 3.0 + seed);
  float lanes = smoothstep(0.5, 0.72, fbm(d * 7.0 + seed + 5.0)) * exp(-lat * lat / (0.25 * width));
  vec3 light = mix(vec3(0.12, 0.11, 0.1), vec3(0.18, 0.155, 0.13), glow);
  return band * light * (0.45 + glow) * (1.0 - 0.8 * lanes);
}

void main() {
  vec2 st = gl_FragCoord.xy / uSize;
  vec3 d = normalize(faceDir(uFace, st));
  // Both sides are ordinary, natural-coloured skies (Edvin's choice, M6): a dark background,
  // a galactic band, stars coloured by temperature and a few landmarks. The two universes differ
  // only in what lies where, so the lensing and the view through the throat stay recognisable.
  vec3 col = vec3(0.004, 0.0045, 0.006);
  col += starLayer(d, 90.0, 0.07, 0.0013, 1.6, 0.0);
  if (uSky == 0) {
    // Sida A: band across the sky, landmarks around −Z (seen lensed around the throat).
    vec3 pole = normalize(vec3(0.35, 1.0, 0.25));
    col += galacticBand(d, pole, 0.05, 4.0);
    col += starLayer(d, 240.0, 0.06, 0.0010, 0.55, 0.0) * (0.5 + 1.2 * exp(-pow(dot(d, pole), 2.0) / 0.05));
    col += spiralGalaxy(d, normalize(vec3(-0.27, 0.14, -1.0)), 0.13, 0.6, 0.9, vec3(1.0, 0.9, 0.75), vec3(0.72, 0.8, 1.0));
    col += ringedPlanet(d, normalize(vec3(0.62, 0.3, -0.75)), 0.055, -0.35, 0.32, vec3(0.86, 0.76, 0.58), vec3(0.66, 0.54, 0.38), vec3(0.88, 0.82, 0.7));
    col += starCluster(d, normalize(vec3(-0.68, -0.38, -0.62)), 0.07, vec3(0.75, 0.84, 1.0));
    col += emissionNebula(d, normalize(vec3(0.3, -0.55, -0.78)), 0.09, 2.0);
  } else {
    // Sida B: a differently oriented band, landmarks around +Z (seen through the throat from Sida A).
    vec3 pole = normalize(vec3(-0.4, 1.0, 0.0));
    col += galacticBand(d, pole, 0.07, 9.0);
    col += starLayer(d, 240.0, 0.06, 0.0010, 0.55, 0.0) * (0.5 + 1.2 * exp(-pow(dot(d, pole), 2.0) / 0.07));
    col += 1.3 * spiralGalaxy(d, normalize(vec3(0.16, 0.1, 1.0)), 0.3, -0.4, 0.75, vec3(1.0, 0.88, 0.7), vec3(0.78, 0.84, 1.0));
    col += ringedPlanet(d, normalize(vec3(-0.48, -0.22, 0.85)), 0.075, 0.25, 0.28, vec3(0.7, 0.8, 0.86), vec3(0.5, 0.62, 0.72), vec3(0.82, 0.86, 0.9));
    col += globularCluster(d, normalize(vec3(0.42, -0.45, 0.8)), 0.06);
    col += emissionNebula(d, normalize(vec3(-0.5, 0.42, 0.75)), 0.12, 7.0);
  }
  outColor = vec4(col, 1.0);
}`;

/**
 * Main ray-tracer fragment shader: table lookup, sky reconstruction, grid and frequency shift.
 * For the flight (brief §1.10 point 7) it also applies aberration and the Doppler factor to the
 * viewing direction before the lookup, and blends two static-observer tables (the two computed
 * camera positions around the traveler).
 */
export const TRACE_FRAG = /* glsl */ `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;
in vec2 vUv;
out vec4 outColor;
uniform sampler2D uTable;      // RG32F: (psi, side), row width 1024
uniform sampler2D uTable2;     // second table (flight), same layout
uniform samplerCube uSkyA;
uniform samplerCube uSkyB;
uniform vec4 uSegA[3];         // a0, a1, i0, count
uniform vec4 uSegB[3];         // mode (0 none, 1 left, 2 right), trapped, dMin, d1
uniform int uSegCount;
uniform vec4 uSegA2[3];
uniform vec4 uSegB2[3];
uniform int uSegCount2;
uniform float uMix;            // weight of the second table (0 = first table only)
uniform vec3 uFlip1;           // per-table map from the view frame to the table's world frame
uniform vec3 uFlip2;
uniform mat3 uView;            // camera space -> view frame
uniform mat3 uSkyRot;          // world -> sky frame
uniform vec2 uTanHalf;         // tan(fov_x/2), tan(fov_y/2)
uniform int uGrid;
uniform float uShift;          // frequency factor e^{-Phi(l_c)} (1 when off)
uniform float uFade;
uniform float uVel;            // traveler speed v (fraction of c); 0 for a static camera
uniform vec3 uMove;            // direction of motion in the view frame
uniform int uDoppler;          // 1: apply the Doppler factor to the colours

const float LOGF = 0.5;
const float PI = 3.14159265358979;

float tOfDelta(float delta, float D, vec4 b) {
  float t;
  if (delta <= b.w) t = LOGF * log(max(delta, b.z) / b.z) / log(b.w / b.z);
  else t = LOGF + (delta - b.w) / (D - b.w) * (1.0 - LOGF);
  return clamp(t, 0.0, 1.0);
}

vec2 fetchT(sampler2D tab, int i) {
  return texelFetch(tab, ivec2(i & 1023, i >> 10), 0).rg;
}

// Table lookup at the angle alpha: returns psi; side (+1 A, -1 B) and dark (trapped / no sky) as outputs.
float lookupPsi(sampler2D tab, vec4 segA[3], vec4 segB[3], int count, float alpha, out float side, out bool dark) {
  int k = 0;
  for (int j = 0; j < 3; j++) {
    if (j >= count) break;
    k = j;
    if (alpha <= segA[j].y) break;
  }
  vec4 sa = segA[k];
  vec4 sb = segB[k];
  float D = sa.y - sa.x;
  float s;
  if (sb.x < 0.5) s = D > 0.0 ? clamp((alpha - sa.x) / D, 0.0, 1.0) : 0.0;
  else if (sb.x < 1.5) s = tOfDelta(alpha - sa.x, D, sb);
  else s = 1.0 - tOfDelta(sa.y - alpha, D, sb);
  float x = sa.z + s * (sa.w - 1.0);
  int i = min(int(floor(x)), int(sa.z + sa.w) - 2);
  i = max(i, int(sa.z));
  float f = clamp(x - float(i), 0.0, 1.0);
  vec2 t0 = fetchT(tab, i);
  vec2 t1 = fetchT(tab, i + 1);
  side = f < 0.5 ? t0.y : t1.y;
  dark = sb.y > 0.5 || abs(t0.y) < 0.5 || abs(t1.y) < 0.5;
  return dark ? 0.0 : mix(t0.x, t1.x, f);
}

// Sky-frame direction for a world-frame viewing direction d and table angle psi.
vec3 skyDir(vec3 d, float psi) {
  float perp = length(d.xy);
  vec2 ep = perp > 1e-9 ? d.xy / perp : vec2(1.0, 0.0);
  return uSkyRot * vec3(sin(psi) * ep, cos(psi));
}

// Frequency shift of thermal light (CPU mirror for tests: src/render/colourShift.ts). Each pixel is treated as light from a black body: its colour
// temperature T is found from the blue/red ratio (channels at 465 and 610 nm). Light shifted by a
// frequency factor D (Doppler or gravitational) is again black-body light, now at temperature D·T,
// so each channel is multiplied by B(λ, D·T)/B(λ, T) (Planck). That factor also contains the change
// in brightness, so no separate D⁴ is needed. hc/k = 1.4388e7 nm·K.
const float HCK = 1.4388e7;

// B(λ, T·D)/B(λ, T) for x = hc/(λkT), written so that nothing overflows for small D.
float planckRatio(float x, float D) {
  float xs = x / D;
  return exp(x - xs) * (1.0 - exp(-x)) / max(1.0 - exp(-xs), 1e-30);
}

// Blue/red ratio B(465 nm, T)/B(610 nm, T); increases with T towards (610/465)^4.
float bbRatio(float T) {
  float xr = HCK / (610.0 * T);
  float xb = HCK / (465.0 * T);
  return pow(610.0 / 465.0, 5.0) * exp(xr - xb) * (1.0 - exp(-xr)) / (1.0 - exp(-xb));
}

float colourTemperature(vec3 c) {
  float target = (c.b + 1e-6) / (c.r + 1e-6);
  float lo = log(1500.0);
  float hi = log(60000.0);
  if (target <= bbRatio(1500.0)) return 1500.0;
  if (target >= bbRatio(60000.0)) return 60000.0;
  for (int k = 0; k < 18; k++) {
    float mid = 0.5 * (lo + hi);
    if (bbRatio(exp(mid)) < target) lo = mid; else hi = mid;
  }
  return exp(0.5 * (lo + hi));
}

// Display only: a strongly blueshifted sky is far brighter than the screen can show. Clipping each
// channel separately would turn blue-white light cyan or green, so scale all three channels by the
// same factor (the hue stays the one the spectrum model gives) and compress only above 0.8.
vec3 toneMap(vec3 c) {
  float m = max(c.r, max(c.g, c.b));
  if (m <= 0.8) return c;
  float t = 0.8 + 0.2 * (1.0 - exp(-(m - 0.8) / 0.2));
  return c * (t / m);
}

vec3 shiftColor(vec3 c, float D) {
  if (abs(D - 1.0) < 1e-5) return c;
  if (c.r + c.g + c.b < 1e-6) return c;
  float T = colourTemperature(c);
  vec3 x = HCK / (vec3(610.0, 550.0, 465.0) * T);
  vec3 f = vec3(planckRatio(x.r, D), planckRatio(x.g, D), planckRatio(x.b, D));
  return toneMap(c * f);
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

vec3 skyColor(vec3 q, vec3 qx, vec3 qy, float side, float px) {
  if (uGrid == 1) {
    float g = gridLines(q, px);
    vec3 bg = side > 0.0 ? vec3(0.02, 0.035, 0.07) : vec3(0.07, 0.04, 0.015);
    vec3 fg = side > 0.0 ? vec3(0.45, 0.72, 1.0) : vec3(1.0, 0.72, 0.36);
    return mix(bg, fg, g);
  }
  return side > 0.0 ? textureGrad(uSkyA, q, qx, qy).rgb : textureGrad(uSkyB, q, qx, qy).rgb;
}

void main() {
  vec3 dc = normalize(vec3(vUv * uTanHalf, -1.0));
  vec3 d = uView * dc;

  // Aberration: the traveler's viewing direction d (angle th' to the motion) -> static-frame direction.
  float D = 1.0;
  if (uVel > 0.0) {
    float cp = clamp(dot(d, uMove), -1.0, 1.0);
    float cs = (cp - uVel) / (1.0 - uVel * cp);
    vec3 perpv = d - cp * uMove;
    float pl = length(perpv);
    vec3 e = pl > 1e-7 ? perpv / pl : vec3(0.0);
    d = normalize(cs * uMove + sqrt(max(0.0, 1.0 - cs * cs)) * e);
    float g = inversesqrt(1.0 - uVel * uVel);
    D = 1.0 / (g * (1.0 - uVel * cp));
  }

  vec3 d1 = d * uFlip1;
  float side1;
  bool dark1;
  float psi1 = lookupPsi(uTable, uSegA, uSegB, uSegCount, atan(length(d1.xy), -d1.z), side1, dark1);
  vec3 q1 = skyDir(d1, psi1);
  vec3 q1x = dFdx(q1);
  vec3 q1y = dFdy(q1);

  vec3 d2 = d * uFlip2;
  float side2 = side1;
  bool dark2 = dark1;
  vec3 q2 = q1;
  if (uMix > 0.0) {
    float psi2 = lookupPsi(uTable2, uSegA2, uSegB2, uSegCount2, atan(length(d2.xy), -d2.z), side2, dark2);
    q2 = skyDir(d2, psi2);
  }
  vec3 q2x = dFdx(q2);
  vec3 q2y = dFdy(q2);
  float px = max(max(length(q1x), length(q1y)), max(length(q2x), length(q2y)));

  vec3 col;
  if (uMix <= 0.0) {
    col = dark1 ? vec3(0.0) : skyColor(q1, q1x, q1y, side1, px);
  } else if (!dark1 && !dark2 && side1 == side2 && dot(q1, q2) > 0.995) {
    // Both tables see the same sky in nearly the same direction: interpolate the direction,
    // so stars move smoothly between the two computed camera positions.
    vec3 q = normalize(mix(q1, q2, uMix));
    col = skyColor(q, q1x, q1y, side1, px);
  } else {
    vec3 c1 = dark1 ? vec3(0.0) : skyColor(q1, q1x, q1y, side1, px);
    vec3 c2 = dark2 ? vec3(0.0) : skyColor(q2, q2x, q2y, side2, px);
    col = mix(c1, c2, uMix);
  }
  col = shiftColor(col, uShift * (uDoppler == 1 ? D : 1.0));
  outColor = vec4(col * uFade, 1.0);
}`;

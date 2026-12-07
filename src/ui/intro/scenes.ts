/**
 * Canvas figures for the introduction (2D). Each scene draws one frame from the scroll progress p
 * through its step (0…1) and the time t in seconds. The physics figures use exact expressions from
 * src/physics/intro.ts; the star fields are decoration and say so in the text.
 */
import { ellisZ, flammZ, lightClockStretch } from '../../physics';
import { sv } from '../../content/sv';
import { formatFixed } from '../format';

export type SceneId =
  | 'none' | 'stars' | 'film' | 'sr' | 'ekv' | 'geodet' | 'metrik' | 'tensor' | 'globe' | 'falt'
  | 'schwarzschild' | 'bro' | 'mt' | 'exotisk' | 'fraga';

export interface SceneFrame {
  readonly ctx: CanvasRenderingContext2D;
  readonly w: number;
  readonly h: number;
  /** Scroll progress through the step, 0…1. */
  readonly p: number;
  /** Seconds since the scene became active (frozen when motion is reduced). */
  readonly t: number;
  /** Seconds since the previous frame. */
  readonly dt: number;
}

const ACCENT = '227,196,143';
const BLUE = '160,186,232';
const FG = '236,231,223';
const t = sv.intro.fig;

const rgba = (c: string, a: number): string => `rgba(${c},${a})`;
const clamp01 = (x: number): number => Math.min(1, Math.max(0, x));
const smooth = (x: number): number => { const y = clamp01(x); return y * y * (3 - 2 * y); };

function label(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, opts: {
  size?: number; color?: string; align?: CanvasTextAlign; serif?: boolean; alpha?: number;
} = {}): void {
  ctx.save();
  ctx.globalAlpha *= opts.alpha ?? 1;
  ctx.font = `${opts.serif ? 'italic 400' : '500'} ${opts.size ?? 13}px ${opts.serif ? "'Cormorant Garamond', Georgia, serif" : "'Manrope', system-ui, sans-serif"}`;
  ctx.fillStyle = opts.color ?? rgba(FG, 0.85);
  ctx.textAlign = opts.align ?? 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x, y);
  ctx.restore();
}

function glowDot(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, c: string): void {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r * 4);
  g.addColorStop(0, rgba(c, 1));
  g.addColorStop(0.25, rgba(c, 0.55));
  g.addColorStop(1, rgba(c, 0));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r * 4, 0, 2 * Math.PI);
  ctx.fill();
}

// ---------------------------------------------------------------------------------------------
// Star field (decoration): stars stream past the viewer; speed grows with the scroll progress.

interface Star { x: number; y: number; z: number; c: string; m: number }
let stars: Star[] = [];
function seededStars(): Star[] {
  if (stars.length) return stars;
  let s = 1234567;
  const rnd = (): number => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  const cols = ['255,244,230', '214,226,255', '255,226,190', '236,231,223'];
  stars = Array.from({ length: 520 }, () => ({
    x: rnd() * 2 - 1, y: rnd() * 2 - 1, z: rnd(), c: cols[Math.floor(rnd() * cols.length)] ?? FG, m: 0.4 + rnd() * 1.1,
  }));
  return stars;
}

function starField(f: SceneFrame, speed: number, glow: number): void {
  const { ctx, w, h, dt } = f;
  const cx = w / 2;
  const cy = h / 2;
  const sc = Math.max(w, h) * 0.5;
  const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, Math.max(w, h) * 0.6);
  g.addColorStop(0, rgba(ACCENT, 0.18 * glow));
  g.addColorStop(0.4, rgba(BLUE, 0.06 * glow));
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  for (const st of seededStars()) {
    st.z -= dt * speed;
    if (st.z <= 0.02) st.z += 1;
    const zp = Math.min(1, st.z + Math.max(dt * speed * 6, 0.002));
    const x1 = cx + (st.x / st.z) * sc * 0.25;
    const y1 = cy + (st.y / st.z) * sc * 0.25;
    if (x1 < -20 || x1 > w + 20 || y1 < -20 || y1 > h + 20) continue;
    const x0 = cx + (st.x / zp) * sc * 0.25;
    const y0 = cy + (st.y / zp) * sc * 0.25;
    const a = Math.min(1, (1 - st.z) * 1.4) * st.m;
    ctx.strokeStyle = rgba(st.c, Math.min(1, a));
    ctx.lineWidth = Math.max(0.6, (1 - st.z) * 2.2 * st.m);
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1 + 0.01, y1);
    ctx.stroke();
  }
}

// ---------------------------------------------------------------------------------------------
// Light clocks (special relativity): exact time dilation γ = 1/√(1 − v²).

const clockState = { rest: 0, moving: 0, x: 0 };
function lightClocks(f: SceneFrame): void {
  const { ctx, w, h, p, dt } = f;
  const v = 0.3 + 0.6 * smooth(p);
  const g = lightClockStretch(v);
  const H = Math.min(h * 0.46, 300);
  const top = h / 2 - H / 2 - 10;
  const bot = top + H;
  const oneWay = 0.85; // seconds for light to cross the clock at rest (display time scale)
  clockState.rest += dt / oneWay;
  clockState.moving += dt / (oneWay * g);
  const span = w * 0.5;
  const left = w * 0.42;
  const cpx = H / oneWay;
  clockState.x = (clockState.x + v * cpx * dt) % span;
  const tri = (ph: number): number => { const fr = ph % 2; return fr < 1 ? fr : 2 - fr; };

  const mirror = (x: number, a: number): void => {
    ctx.strokeStyle = rgba(FG, 0.75 * a);
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x - 26, top); ctx.lineTo(x + 26, top);
    ctx.moveTo(x - 26, bot); ctx.lineTo(x + 26, bot);
    ctx.stroke();
    ctx.strokeStyle = rgba(FG, 0.15 * a);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x - 26, top); ctx.lineTo(x - 26, bot);
    ctx.moveTo(x + 26, top); ctx.lineTo(x + 26, bot);
    ctx.stroke();
  };

  // Clock at rest.
  const xr = w * 0.2;
  mirror(xr, 1);
  const yr = bot - tri(clockState.rest) * H;
  ctx.strokeStyle = rgba(BLUE, 0.35);
  ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(xr, top); ctx.lineTo(xr, bot); ctx.stroke();
  glowDot(ctx, xr, yr, 3, BLUE);
  label(ctx, t.rest, xr, bot + 28, { size: 13 });
  label(ctx, t.ticks(String(Math.floor(clockState.rest))), xr, bot + 50, { size: 12, color: rgba(FG, 0.6) });

  // Moving clock with the slanted light path (trail over the last ~1.6 s).
  const xm = left + clockState.x;
  mirror(xm, 1);
  ctx.strokeStyle = rgba(ACCENT, 0.55);
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  const steps = 80;
  const back = 1.6;
  let started = false;
  for (let k = steps; k >= 0; k--) {
    const tau = (back * k) / steps;
    const x = xm - v * cpx * tau;
    if (x < left - 30) { started = false; continue; }
    const y = bot - tri(Math.max(0, clockState.moving - tau / (oneWay * g))) * H;
    if (!started) { ctx.moveTo(x, y); started = true; } else ctx.lineTo(x, y);
  }
  ctx.stroke();
  glowDot(ctx, xm, bot - tri(clockState.moving) * H, 3, ACCENT);
  ctx.strokeStyle = rgba(FG, 0.25);
  ctx.beginPath();
  ctx.moveTo(left - 30, bot + 12); ctx.lineTo(left + span + 30, bot + 12);
  ctx.stroke();
  label(ctx, t.moving(formatFixed(v, 2)), w * 0.67, bot + 34, { size: 13 });
  label(ctx, t.ticks(String(Math.floor(clockState.moving))), w * 0.67, bot + 56, { size: 12, color: rgba(FG, 0.6) });
  label(ctx, t.slower(formatFixed(g, 2)), w / 2, top - 34, { size: 22, serif: true, color: rgba(ACCENT, 0.95) });
}

// ---------------------------------------------------------------------------------------------
// Equivalence principle: the same fall in an elevator on Earth and in an accelerating rocket.

function equivalence(f: SceneFrame): void {
  const { ctx, w, h, t: time } = f;
  const bw = Math.min(w * 0.3, 230);
  const bh = bw * 1.35;
  const gap = Math.min(w * 0.12, 90);
  const y0 = h / 2 - bh / 2 - 10;
  const xs = [w / 2 - gap / 2 - bw, w / 2 + gap / 2];
  const cycle = 2.2;
  const tf = 1.1; // fall time in the figure
  const ph = time % cycle;
  const fall = ph < tf ? (ph / tf) ** 2 : 1; // y = ½ a t², same a in both boxes
  xs.forEach((x, i) => {
    ctx.strokeStyle = rgba(FG, 0.7);
    ctx.lineWidth = 1.5;
    ctx.strokeRect(x, y0, bw, bh);
    // Hand height and floor.
    const yb = y0 + bh * 0.22 + fall * (bh * 0.78 - 14);
    ctx.setLineDash([3, 5]);
    ctx.strokeStyle = rgba(FG, 0.25);
    ctx.beginPath(); ctx.moveTo(x + bw / 2, y0 + bh * 0.22); ctx.lineTo(x + bw / 2, y0 + bh - 6); ctx.stroke();
    ctx.setLineDash([]);
    glowDot(ctx, x + bw / 2, yb, 5, i === 0 ? BLUE : ACCENT);
    ctx.fillStyle = rgba(i === 0 ? BLUE : ACCENT, 0.9);
    ctx.beginPath(); ctx.arc(x + bw / 2, yb, 7, 0, 2 * Math.PI); ctx.fill();
    if (i === 0) {
      // Earth below the elevator.
      const R = bw * 2.2;
      ctx.strokeStyle = rgba(BLUE, 0.6);
      ctx.beginPath(); ctx.arc(x + bw / 2, y0 + bh + 10 + R, R, Math.PI * 1.32, Math.PI * 1.68); ctx.stroke();
      label(ctx, t.earth, x + bw / 2, y0 + bh + 44, { size: 13 });
    } else {
      // Rocket flame under the box, stars streaming past.
      const fl = 18 + 8 * Math.sin(time * 18);
      ctx.fillStyle = rgba(ACCENT, 0.75);
      ctx.beginPath(); ctx.moveTo(x + bw * 0.35, y0 + bh); ctx.lineTo(x + bw / 2, y0 + bh + fl); ctx.lineTo(x + bw * 0.65, y0 + bh); ctx.fill();
      for (let k = 0; k < 7; k++) {
        const sy = (y0 - 20 + ((k * 53 + time * 140) % (bh + 60)));
        const sx = x + bw + 16 + ((k * 37) % 30);
        ctx.strokeStyle = rgba(FG, 0.35);
        ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx, sy + 10); ctx.stroke();
      }
      label(ctx, t.rocket, x + bw / 2, y0 + bh + 44, { size: 13 });
    }
  });
  label(ctx, t.same, w / 2, y0 - 30, { size: 22, serif: true, color: rgba(ACCENT, 0.95) });
}

// ---------------------------------------------------------------------------------------------
// Sphere (orthographic): geodesics converging, and zooming in until the surface looks flat.

interface SphereView { cx: number; cy: number; R: number; tilt: number; lon0: number }
function proj(s: SphereView, lat: number, lon: number): { x: number; y: number; d: number } {
  const cl = Math.cos(lat);
  const x = cl * Math.sin(lon - s.lon0);
  const yz = Math.sin(lat);
  const xz = cl * Math.cos(lon - s.lon0);
  const y = yz * Math.cos(s.tilt) - xz * Math.sin(s.tilt);
  const d = xz * Math.cos(s.tilt) + yz * Math.sin(s.tilt);
  return { x: s.cx + s.R * x, y: s.cy - s.R * y, d };
}

function sphereLine(ctx: CanvasRenderingContext2D, s: SphereView, pts: [number, number][], color: string, alpha: number, width = 1): void {
  ctx.lineWidth = width;
  let prev: { x: number; y: number; d: number } | null = null;
  for (const [la, lo] of pts) {
    const q = proj(s, la, lo);
    if (prev) {
      ctx.strokeStyle = rgba(color, alpha * (q.d > 0 ? 1 : 0.18));
      ctx.beginPath(); ctx.moveTo(prev.x, prev.y); ctx.lineTo(q.x, q.y); ctx.stroke();
    }
    prev = q;
  }
}

const D2R = Math.PI / 180;
function sphereGrid(ctx: CanvasRenderingContext2D, s: SphereView, stepDeg: number, alpha: number): void {
  for (let la = -90 + stepDeg; la < 90; la += stepDeg) {
    const pts: [number, number][] = [];
    for (let lo = -180; lo <= 180; lo += 3) pts.push([la * D2R, lo * D2R]);
    sphereLine(ctx, s, pts, FG, alpha);
  }
  for (let lo = -180; lo < 180; lo += stepDeg) {
    const pts: [number, number][] = [];
    for (let la = -90; la <= 90; la += 3) pts.push([la * D2R, lo * D2R]);
    sphereLine(ctx, s, pts, FG, alpha);
  }
}

function geodesics(f: SceneFrame): void {
  const { ctx, w, h, t: time } = f;
  const s: SphereView = { cx: w / 2, cy: h / 2 + 10, R: Math.min(w, h) * 0.34, tilt: 28 * D2R, lon0: 0 };
  ctx.strokeStyle = rgba(FG, 0.3);
  ctx.beginPath(); ctx.arc(s.cx, s.cy, s.R, 0, 2 * Math.PI); ctx.stroke();
  sphereGrid(ctx, s, 30, 0.16);
  // Equator.
  const eq: [number, number][] = [];
  for (let lo = -180; lo <= 180; lo += 3) eq.push([0, lo * D2R]);
  sphereLine(ctx, s, eq, FG, 0.45);
  const prog = smooth((time % 5) / 4);
  const lons = [-16 * D2R, 16 * D2R];
  lons.forEach((lo, i) => {
    const pts: [number, number][] = [];
    for (let k = 0; k <= 60; k++) pts.push([(prog * 90 * k / 60) * D2R, lo]);
    sphereLine(ctx, s, pts, i === 0 ? BLUE : ACCENT, 0.95, 2.2);
    const q = proj(s, prog * 90 * D2R, lo);
    glowDot(ctx, q.x, q.y, 3.5, i === 0 ? BLUE : ACCENT);
  });
  const e0 = proj(s, 0, 0);
  label(ctx, t.parallel, e0.x, e0.y + 26, { size: 13 });
  const pole = proj(s, Math.PI / 2, 0);
  label(ctx, t.meet, pole.x, pole.y - 22, { size: 13, alpha: smooth((prog - 0.8) * 5) });
}

function zoomFlat(f: SceneFrame): void {
  const { ctx, w, h, p } = f;
  const z = 1 + 26 * smooth(p * 1.25) ** 2;
  const lat0 = 25 * D2R;
  const R0 = Math.min(w, h) * 0.3;
  const s: SphereView = { cx: w / 2, cy: h / 2, R: R0 * z, tilt: lat0, lon0: 0 };
  // Put the patch centre (lat0, 0) at the canvas centre.
  const c = proj(s, lat0, 0);
  const sv2: SphereView = { ...s, cx: s.cx + (w / 2 - c.x), cy: s.cy + (h / 2 - c.y) };
  ctx.save();
  ctx.beginPath(); ctx.rect(0, 0, w, h); ctx.clip();
  if (z < 3) {
    ctx.strokeStyle = rgba(FG, 0.3 * (1 - (z - 1) / 2));
    ctx.beginPath(); ctx.arc(sv2.cx, sv2.cy, sv2.R, 0, 2 * Math.PI); ctx.stroke();
  }
  const step = 5;
  for (let la = -85; la <= 85; la += step) {
    const pts: [number, number][] = [];
    for (let lo = -90; lo <= 90; lo += 1) pts.push([la * D2R, lo * D2R]);
    sphereLine(ctx, sv2, pts, FG, 0.22);
  }
  for (let lo = -90; lo <= 90; lo += step) {
    const pts: [number, number][] = [];
    for (let la = -89; la <= 89; la += 1) pts.push([la * D2R, lo * D2R]);
    sphereLine(ctx, sv2, pts, FG, 0.22);
  }
  // The patch that the camera zooms into.
  const sq: [number, number][] = [];
  const a = 2.5;
  for (const [la, lo] of [[-a, -a], [-a, a], [a, a], [a, -a], [-a, -a]] as const) sq.push([(25 + la) * D2R, lo * D2R]);
  sphereLine(ctx, sv2, sq, ACCENT, 0.9, 2);
  ctx.restore();

  const tri = smooth((p - 0.55) * 3);
  if (tri > 0) {
    const cx = w / 2;
    const cy = h / 2;
    const dx = Math.min(w * 0.22, 170);
    const dy = dx * 0.62;
    ctx.globalAlpha = tri;
    ctx.strokeStyle = rgba(ACCENT, 1);
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(cx - dx / 2, cy + dy / 2); ctx.lineTo(cx + dx / 2, cy + dy / 2); ctx.lineTo(cx + dx / 2, cy - dy / 2); ctx.closePath();
    ctx.stroke();
    label(ctx, 'dx', cx, cy + dy / 2 + 18, { size: 22, serif: true });
    label(ctx, 'dy', cx + dx / 2 + 20, cy, { size: 22, serif: true });
    label(ctx, 'dl', cx - 18, cy - 14, { size: 22, serif: true, color: rgba(ACCENT, 1) });
    label(ctx, 'dl² = dx² + dy²', cx, cy - dy / 2 - 44, { size: 30, serif: true, color: rgba(ACCENT, 1) });
    ctx.globalAlpha = 1;
  }
  label(ctx, z < 4 ? t.curved : t.flat, w / 2, h - 34, { size: 13, color: rgba(FG, 0.7) });
}

// ---------------------------------------------------------------------------------------------
// Tensors: one arrow seen from rotating axes. The components change, the length does not.

const REDUCED_MOTION = typeof window !== 'undefined'
  && typeof window.matchMedia === 'function'
  && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function arrowLine(ctx: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number, color: string, width: number): void {
  const a = Math.atan2(y1 - y0, x1 - x0);
  const head = 6 + width * 2.5;
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1 - Math.cos(a) * head * 0.8, y1 - Math.sin(a) * head * 0.8);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x1 - head * Math.cos(a - 0.38), y1 - head * Math.sin(a - 0.38));
  ctx.lineTo(x1 - head * Math.cos(a + 0.38), y1 - head * Math.sin(a + 0.38));
  ctx.closePath();
  ctx.fill();
  ctx.lineWidth = 1;
}

function miniGrid(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, color: string): void {
  const c = size / 4;
  ctx.strokeStyle = color;
  ctx.lineWidth = 1;
  for (let i = 0; i < 4; i++) {
    for (let j = 0; j < 4; j++) ctx.strokeRect(x - size / 2 + j * c, y - size / 2 + i * c, c, c);
  }
}

function tensorAxes(f: SceneFrame): void {
  const { ctx, w, h, p, t: time } = f;
  const m = Math.min(w, h);
  const cx = w / 2;
  const cy = h * 0.44;
  const ax = m * 0.3;
  const unit = ax / 5;
  const len = 4;
  const dir = 35 * D2R;
  const turn = REDUCED_MOTION ? 0.3 : 0.55 * Math.sin(time * 0.7);

  label(ctx, t.axesTurn, cx, Math.max(28, cy - ax - 34), { size: 22, serif: true, color: rgba(ACCENT, 0.95) });
  // Rotated axes with a tick at every length unit.
  const axis = (a: number, name: string): void => {
    const ux = Math.cos(a);
    const uy = Math.sin(a);
    ctx.strokeStyle = rgba(BLUE, 0.6);
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(cx - ux * ax * 0.3, cy + uy * ax * 0.3);
    ctx.lineTo(cx + ux * ax, cy - uy * ax);
    ctx.stroke();
    for (let k = 1; k <= 4; k++) {
      const px = cx + ux * k * unit;
      const py = cy - uy * k * unit;
      ctx.beginPath();
      ctx.moveTo(px - uy * 4, py - ux * 4);
      ctx.lineTo(px + uy * 4, py + ux * 4);
      ctx.stroke();
    }
    label(ctx, name, cx + ux * (ax + 16), cy - uy * (ax + 16), { size: 22, serif: true, color: rgba(BLUE, 0.95) });
  };
  axis(turn, 'x');
  axis(turn + Math.PI / 2, 'y');

  // Components of the fixed arrow along the rotated axes.
  const vx = len * Math.cos(dir - turn);
  const vy = len * Math.sin(dir - turn);
  const tipX = cx + len * unit * Math.cos(dir);
  const tipY = cy - len * unit * Math.sin(dir);
  const footX = { x: cx + vx * unit * Math.cos(turn), y: cy - vx * unit * Math.sin(turn) };
  const footY = { x: cx - vy * unit * Math.sin(turn), y: cy - vy * unit * Math.cos(turn) };
  ctx.setLineDash([4, 5]);
  ctx.strokeStyle = rgba(FG, 0.45);
  ctx.beginPath();
  ctx.moveTo(tipX, tipY); ctx.lineTo(footX.x, footX.y);
  ctx.moveTo(tipX, tipY); ctx.lineTo(footY.x, footY.y);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.strokeStyle = rgba(BLUE, 1);
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(footX.x, footX.y); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(footY.x, footY.y); ctx.stroke();
  ctx.lineWidth = 1;
  arrowLine(ctx, cx, cy, tipX, tipY, rgba(ACCENT, 1), 3);
  glowDot(ctx, cx, cy, 2.5, FG);

  const yText = cy + ax * 0.3 + 34;
  label(ctx, t.components(formatFixed(vx, 2), formatFixed(vy, 2)), cx, yText, { size: 16, color: rgba(BLUE, 1) });
  label(ctx, t.length(formatFixed(Math.hypot(vx, vy), 2)), cx, yText + 26, { size: 16, color: rgba(ACCENT, 1) });

  // Scalar, vector, tensor: one, four and sixteen numbers in spacetime.
  const yRow = Math.min(h - 30, yText + 96);
  const xs = [w * 0.18, w * 0.5, w * 0.82];
  const names = [t.scalar, t.vector, t.tensor];
  xs.forEach((x, i) => {
    const a = 0.25 + 0.75 * smooth((p - 0.1 - i * 0.18) * 5);
    ctx.save();
    ctx.globalAlpha *= a;
    const gy = yRow - 30;
    if (i === 0) glowDot(ctx, x, gy, 3, ACCENT);
    else if (i === 1) arrowLine(ctx, x - 16, gy + 8, x + 16, gy - 8, rgba(ACCENT, 1), 2);
    else miniGrid(ctx, x, gy, 30, rgba(ACCENT, 0.9));
    ctx.restore();
    label(ctx, names[i] ?? '', x, yRow, { size: 12, alpha: a });
  });
}

// ---------------------------------------------------------------------------------------------
// Metric tensor on a globe: the same step dφ is r·sin θ·dφ long, shortest near the pole.

function globeMetric(f: SceneFrame): void {
  const { ctx, w, h, p, t: time } = f;
  const s: SphereView = {
    cx: w / 2, cy: h * 0.48, R: Math.min(w, h) * 0.32, tilt: 20 * D2R,
    lon0: REDUCED_MOTION ? -0.2 : -0.2 + 0.12 * Math.sin(time * 0.3),
  };
  ctx.strokeStyle = rgba(FG, 0.3);
  ctx.beginPath(); ctx.arc(s.cx, s.cy, s.R, 0, 2 * Math.PI); ctx.stroke();
  sphereGrid(ctx, s, 30, 0.13);
  const half = 22 * D2R;
  for (const lo of [-half, half]) {
    const pts: [number, number][] = [];
    for (let la = -90; la <= 90; la += 2) pts.push([la * D2R, lo]);
    sphereLine(ctx, s, pts, BLUE, 0.55, 1.2);
  }
  const segment = (lat: number, color: string): void => {
    const pts: [number, number][] = [];
    for (let k = 0; k <= 30; k++) pts.push([lat, -half + (2 * half * k) / 30]);
    sphereLine(ctx, s, pts, color, 1, 3.5);
  };
  segment(0, BLUE);
  const lat = 60 * D2R * smooth(p * 1.4);
  const theta = Math.PI / 2 - lat;
  segment(lat, ACCENT);

  const eqMid = proj(s, 0, 0);
  label(ctx, t.equator, eqMid.x, eqMid.y + 24, { size: 13, color: rgba(BLUE, 1) });
  const top = proj(s, lat, 0);
  label(ctx, t.theta(formatFixed(theta / D2R, 0)), top.x, top.y - 20, { size: 15, serif: true, color: rgba(ACCENT, 1), alpha: smooth(lat / (8 * D2R)) });
  const pole = proj(s, Math.PI / 2, 0);
  glowDot(ctx, pole.x, pole.y, 2.5, FG);
  label(ctx, t.sameStep, w / 2, Math.max(24, s.cy - s.R - 34), { size: 22, serif: true, color: rgba(ACCENT, 0.95) });
  label(ctx, t.ratio(formatFixed(Math.sin(theta), 2)), w / 2, Math.min(h - 24, s.cy + s.R + 40), { size: 14 });
}

// ---------------------------------------------------------------------------------------------
// Field equations: two symmetric 4 × 4 tensors, 16 equations of which 10 are independent.

function fieldEquations(f: SceneFrame): void {
  const { ctx, w, h, t: time } = f;
  const cs = Math.min(w * 0.075, h * 0.075, 46);
  const gw = cs * 4;
  const gap = Math.min(w * 0.17, 130);
  const xL = w / 2 - gap / 2 - gw;
  const xR = w / 2 + gap / 2;
  const y0 = h / 2 - gw / 2 - 10;
  const upper: [number, number][] = [];
  for (let i = 0; i < 4; i++) for (let j = i; j < 4; j++) upper.push([i, j]);
  const n = REDUCED_MOTION ? 10 : Math.min(10, Math.floor(time * 1.6) + 1);
  const lit = new Map<number, number>();
  for (let k = 0; k < n; k++) {
    const [i, j] = upper[k] ?? [0, 0];
    lit.set(i * 4 + j, k);
    lit.set(j * 4 + i, k);
  }
  const grid = (x0: number, sym: string, caption: string): void => {
    for (let i = 0; i < 4; i++) {
      for (let j = 0; j < 4; j++) {
        const k = lit.get(i * 4 + j);
        if (k !== undefined) {
          const newest = k === n - 1 && n < 10;
          ctx.fillStyle = rgba(i === j ? ACCENT : BLUE, newest ? 0.85 : i === j ? 0.45 : 0.32);
          ctx.fillRect(x0 + j * cs + 2, y0 + i * cs + 2, cs - 4, cs - 4);
        }
        ctx.strokeStyle = rgba(FG, 0.35);
        ctx.strokeRect(x0 + j * cs + 2, y0 + i * cs + 2, cs - 4, cs - 4);
      }
      label(ctx, String(i), x0 - 12, y0 + i * cs + cs / 2, { size: 11, color: rgba(FG, 0.5) });
      label(ctx, String(i), x0 + i * cs + cs / 2, y0 - 12, { size: 11, color: rgba(FG, 0.5) });
    }
    ctx.setLineDash([3, 5]);
    ctx.strokeStyle = rgba(FG, 0.4);
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x0 + gw, y0 + gw); ctx.stroke();
    ctx.setLineDash([]);
    label(ctx, sym, x0 + gw / 2 - 6, y0 - 44, { size: 32, serif: true, color: rgba(FG, 0.95) });
    label(ctx, 'μν', x0 + gw / 2 + 14, y0 - 36, { size: 17, serif: true, color: rgba(FG, 0.95) });
    label(ctx, caption, x0 + gw / 2, y0 + gw + 22, { size: 13, color: rgba(FG, 0.7) });
  };
  grid(xL, 'G', t.curvature);
  grid(xR, 'T', t.matter);
  label(ctx, '=', w / 2, y0 + gw / 2 + 12, { size: 30, color: rgba(FG, 0.9) });
  label(ctx, '8πG/c⁴', w / 2, y0 + gw / 2 - 18, { size: 15, serif: true, color: rgba(FG, 0.8) });
  label(ctx, t.independent(n), w / 2, y0 + gw + 66, { size: 22, serif: true, color: rgba(ACCENT, 0.95) });
  label(ctx, t.symmetric, w / 2, y0 + gw + 94, { size: 13, color: rgba(FG, 0.65) });
}

// ---------------------------------------------------------------------------------------------
// Embedding diagrams (exact profiles z(r)).

interface FunnelSpec {
  z: (r: number) => number;
  rIn: number;
  rUpper: number;
  rLower: number;
  colorUpper: string;
  colorLower: string;
  throat: string;
}

function funnel(f: SceneFrame, spec: FunnelSpec, scaleR: number, scaleZ: number): { cx: number; cy: number; sc: number } {
  const { ctx, w, h } = f;
  const tilt = 0.26;
  const sc = Math.min((w * 0.86) / (2 * scaleR), (h * 0.8) / (2 * scaleZ + 2 * scaleR * tilt));
  const cx = w / 2;
  const cy = h / 2;
  const ringsUpper: number[] = [];
  const ringsLower: number[] = [];
  const n = 16;
  for (let k = 0; k <= n; k++) {
    const r = spec.rIn + (scaleR - spec.rIn) * (k / n) ** 1.5;
    if (r <= spec.rUpper + 1e-9) ringsUpper.push(r);
    if (r <= spec.rLower + 1e-9) ringsLower.push(r);
  }
  const ring = (r: number, sign: number, half: number, color: string, a: number): void => {
    const y = cy - sign * spec.z(r) * sc;
    ctx.strokeStyle = rgba(color, a);
    ctx.beginPath();
    ctx.ellipse(cx, y, r * sc, r * sc * tilt, 0, half === 0 ? Math.PI : 0, half === 0 ? 2 * Math.PI : Math.PI);
    ctx.stroke();
  };
  const meridians = (sign: number, rMax: number, color: string): void => {
    if (rMax <= spec.rIn) return;
    for (let k = 0; k < 12; k++) {
      const ph = (k / 12) * 2 * Math.PI;
      const front = Math.sin(ph) > 0;
      ctx.strokeStyle = rgba(color, front ? 0.45 : 0.14);
      ctx.beginPath();
      for (let j = 0; j <= 40; j++) {
        const r = spec.rIn + (rMax - spec.rIn) * (j / 40) ** 1.5;
        const x = cx + r * sc * Math.cos(ph);
        const y = cy - sign * spec.z(r) * sc + r * sc * tilt * Math.sin(ph);
        if (j === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  };
  ctx.lineWidth = 1;
  for (const r of ringsUpper) ring(r, 1, 0, spec.colorUpper, 0.16);
  for (const r of ringsLower) ring(r, -1, 0, spec.colorLower, 0.16);
  meridians(1, spec.rUpper, spec.colorUpper);
  meridians(-1, spec.rLower, spec.colorLower);
  for (const r of ringsUpper) ring(r, 1, 1, spec.colorUpper, 0.55);
  for (const r of ringsLower) ring(r, -1, 1, spec.colorLower, 0.55);
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = rgba(spec.throat, 0.95);
  ctx.beginPath();
  ctx.ellipse(cx, cy - spec.z(spec.rIn) * sc, spec.rIn * sc, spec.rIn * sc * tilt, 0, 0, 2 * Math.PI);
  ctx.stroke();
  ctx.lineWidth = 1;
  return { cx, cy, sc };
}

const R_FIG = 7;

function schwarzschild(f: SceneFrame): void {
  const z = (r: number): number => flammZ(r, 1);
  // The well: drawn with the far region at the top.
  const zTop = z(R_FIG);
  const spec: FunnelSpec = {
    z: (r) => z(r) - zTop / 2, rIn: 1, rUpper: R_FIG, rLower: 1, colorUpper: BLUE, colorLower: BLUE, throat: ACCENT,
  };
  const { cx, cy, sc } = funnel(f, spec, R_FIG, zTop / 2);
  const { ctx, t: time } = f;
  // A test body falling in: through the horizon, one way only.
  const ph = (time % 3.2) / 3.2;
  const r = R_FIG - (R_FIG - 1) * ph ** 1.6;
  const x = cx + r * sc * Math.cos(1.1);
  const y = cy - spec.z(r) * sc + r * sc * 0.26 * Math.sin(1.1);
  if (ph < 0.98) glowDot(ctx, x, y, 3, FG);
  label(ctx, t.horizon, cx, cy - spec.z(1) * sc + 34, { size: 13, color: rgba(ACCENT, 0.95) });
  label(ctx, t.embedding, cx, f.h - 72, { size: 12, color: rgba(FG, 0.55) });
}

function bridge(f: SceneFrame): void {
  const z = (r: number): number => flammZ(r, 1);
  const grow = smooth(f.p * 2.2);
  const spec: FunnelSpec = {
    z, rIn: 1, rUpper: R_FIG, rLower: 1 + (R_FIG - 1) * grow, colorUpper: BLUE, colorLower: ACCENT, throat: ACCENT,
  };
  const { cx, cy, sc } = funnel(f, spec, R_FIG, z(R_FIG));
  const { ctx } = f;
  label(ctx, t.ourUniverse, cx + R_FIG * sc * 0.62, cy - z(R_FIG) * sc * 0.6, { size: 13, align: 'left' });
  label(ctx, t.otherSide, cx + R_FIG * sc * 0.62, cy + z(R_FIG) * sc * 0.6, { size: 13, align: 'left', alpha: grow });
  label(ctx, t.horizon, cx - sc * 1.25, cy, { size: 13, align: 'right', color: rgba(ACCENT, 0.95) });
  label(ctx, t.embedding, cx, f.h - 72, { size: 12, color: rgba(FG, 0.55) });
}

function morrisThorne(f: SceneFrame): void {
  const spec: FunnelSpec = {
    z: (r) => ellisZ(r), rIn: 1, rUpper: R_FIG, rLower: R_FIG, colorUpper: BLUE, colorLower: ACCENT, throat: ACCENT,
  };
  const { cx, cy, sc } = funnel(f, spec, R_FIG, ellisZ(R_FIG) * 1.6);
  const { ctx, t: time } = f;
  // A traveler going all the way through and out on the other side.
  const ph = (time % 6) / 6;
  const s = ph * 2 - 1; // −1 … 1
  const r = 1 + (R_FIG - 1) * Math.abs(s) ** 2;
  const sign = s < 0 ? 1 : -1;
  const ang = 1.15;
  const x = cx + r * sc * Math.cos(ang);
  const y = cy - sign * ellisZ(r) * sc + r * sc * 0.26 * Math.sin(ang);
  glowDot(ctx, x, y, 3.5, FG);
  label(ctx, sv.paths.sideA, cx - R_FIG * sc * 0.72, cy - ellisZ(R_FIG) * sc * 0.75, { size: 14, serif: true, alpha: 0.9 });
  label(ctx, sv.paths.sideB, cx - R_FIG * sc * 0.72, cy + ellisZ(R_FIG) * sc * 0.75, { size: 14, serif: true, alpha: 0.9 });
  label(ctx, t.throat, cx + sc * 1.35, cy, { size: 13, align: 'left', color: rgba(ACCENT, 0.95) });
  label(ctx, t.ellis, cx, f.h - 72, { size: 12, color: rgba(FG, 0.55) });
}

// ---------------------------------------------------------------------------------------------
// Energy density divided by tension, on a log axis: the strongest steel (> 10^11, see sv.ts) vs. a wormhole throat.

function exoticBars(f: SceneFrame): void {
  const { ctx, w, h, p } = f;
  const x0 = w * 0.1;
  const x1 = w * 0.9;
  const lo = -2;
  const hi = 12;
  const X = (e: number): number => x0 + ((e - lo) / (hi - lo)) * (x1 - x0);
  const yAxis = h * 0.68;
  ctx.strokeStyle = rgba(FG, 0.4);
  ctx.beginPath(); ctx.moveTo(x0, yAxis); ctx.lineTo(x1, yAxis); ctx.stroke();
  for (let e = lo; e <= hi; e += 2) {
    ctx.beginPath(); ctx.moveTo(X(e), yAxis); ctx.lineTo(X(e), yAxis + 6); ctx.stroke();
    label(ctx, e === 0 ? '1' : `10${sup(e)}`, X(e), yAxis + 20, { size: 12, color: rgba(FG, 0.6) });
  }
  label(ctx, t.axis, (x0 + x1) / 2, yAxis + 46, { size: 12, color: rgba(FG, 0.7) });
  // Exotic region: energy density smaller than the tension.
  ctx.fillStyle = rgba(ACCENT, 0.08);
  ctx.fillRect(x0, h * 0.18, X(0) - x0, yAxis - h * 0.18);
  ctx.setLineDash([4, 4]);
  ctx.strokeStyle = rgba(ACCENT, 0.7);
  ctx.beginPath(); ctx.moveTo(X(0), h * 0.18); ctx.lineTo(X(0), yAxis); ctx.stroke();
  ctx.setLineDash([]);
  label(ctx, t.equal, X(0), h * 0.14, { size: 12, color: rgba(ACCENT, 0.9) });
  label(ctx, t.exoticZone, (x0 + X(0)) / 2, h * 0.24, { size: 12, color: rgba(ACCENT, 0.9) });

  const grow = smooth(p * 2);
  const steelY = h * 0.38;
  ctx.fillStyle = rgba(BLUE, 0.7);
  ctx.fillRect(X(0), steelY - 9, (X(11) - X(0)) * grow, 18);
  label(ctx, t.steel, X(0) + 10, steelY - 24, { size: 13, align: 'left' });
  label(ctx, '> 10¹¹', X(0) + (X(11) - X(0)) * grow + 8, steelY, { size: 13, align: 'left', alpha: grow });

  const wy = h * 0.54;
  const g2 = smooth((p - 0.35) * 2.5);
  ctx.strokeStyle = rgba(ACCENT, 0.95);
  ctx.fillStyle = rgba(ACCENT, 0.95);
  ctx.lineWidth = 3;
  const xe = X(0) - (X(0) - x0) * 0.8 * g2;
  ctx.beginPath(); ctx.moveTo(X(0), wy); ctx.lineTo(xe, wy); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(xe - 8, wy); ctx.lineTo(xe + 4, wy - 7); ctx.lineTo(xe + 4, wy + 7); ctx.fill();
  ctx.lineWidth = 1;
  label(ctx, t.throatBar, X(0) + 10, wy, { size: 13, align: 'left', alpha: g2 });
}

const SUP: Record<string, string> = { '-': '⁻', 0: '⁰', 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶', 7: '⁷', 8: '⁸', 9: '⁹' };
function sup(e: number): string {
  return String(e).split('').map((c) => SUP[c] ?? c).join('');
}

// ---------------------------------------------------------------------------------------------

export function drawScene(id: SceneId, f: SceneFrame): void {
  switch (id) {
    case 'none': break;
    case 'stars': starField(f, 0.04, 0.6); break;
    case 'film': starField(f, 0.06 + 0.25 * f.p, 0.9); break;
    case 'fraga': starField(f, 0.1 + 0.6 * f.p * f.p, 1.2); break;
    case 'sr': lightClocks(f); break;
    case 'ekv': equivalence(f); break;
    case 'geodet': geodesics(f); break;
    case 'metrik': zoomFlat(f); break;
    case 'tensor': tensorAxes(f); break;
    case 'globe': globeMetric(f); break;
    case 'falt': fieldEquations(f); break;
    case 'schwarzschild': schwarzschild(f); break;
    case 'bro': bridge(f); break;
    case 'mt': morrisThorne(f); break;
    case 'exotisk': exoticBars(f); break;
  }
}

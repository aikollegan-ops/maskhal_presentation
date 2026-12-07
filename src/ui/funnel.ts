/** Perspective embedding funnel (exact z(r)) with a moving traveler. Used by Bygg and Resan. */
import { sv } from '../content/sv';
import { R0, uOfL, zOfR, type RadialMap } from '../physics';

const RING_COUNT = 30;
const TILT = 0.3;
/** The funnel figure is drawn out to at most this radius by default. */
export const FIG_R_MAX = 12;

/**
 * Embedding profile in perspective from l = +L to −L (at most out to r = rMaxFig), with a traveler at l = lNow.
 * Returns the displayed |l| extent.
 */
export function drawFunnel(canvas: HTMLCanvasElement, map: RadialMap, L: number, lNow: number, rMaxFig = FIG_R_MAX): number {
  const ctx = canvas.getContext('2d');
  const W = canvas.clientWidth || 480;
  const H = canvas.clientHeight || 320;
  if (!ctx) return L;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(W * dpr);
  canvas.height = Math.round(H * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, W, H);

  const rOf = (l: number): number => { const u = uOfL(map, l); return R0 + u * u; };
  const zOf = (l: number): number => Math.sign(l) * zOfR(map, rOf(l));
  // Displayed extent: the whole trip, but at most r = rMaxFig and only where the surface exists.
  let lShow = L;
  if (rOf(lShow) > rMaxFig) {
    let lo = 0;
    let hi = L;
    for (let i = 0; i < 50; i++) {
      const mid = 0.5 * (lo + hi);
      if (rOf(mid) > rMaxFig) hi = mid; else lo = mid;
    }
    lShow = lo;
  }
  const rings: { l: number; r: number; z: number }[] = [];
  for (let k = 0; k < RING_COUNT; k++) {
    const s = -1 + (2 * k) / (RING_COUNT - 1);
    const l = lShow * Math.sign(s) * Math.pow(Math.abs(s), 1.6);
    const z = zOf(l);
    if (Number.isFinite(z)) rings.push({ l, r: rOf(l), z });
  }
  const meridian: { l: number; r: number; z: number }[] = [];
  for (let k = 0; k <= 240; k++) {
    const s = -1 + (2 * k) / 240;
    const l = lShow * Math.sign(s) * Math.pow(Math.abs(s), 1.6);
    meridian.push({ l, r: rOf(l), z: zOf(l) });
  }
  const fin = meridian.filter((p) => Number.isFinite(p.z));
  if (fin.length < 2) return lShow;
  const rMax = Math.max(...fin.map((p) => p.r));
  const zMax = Math.max(1e-6, ...fin.map((p) => Math.abs(p.z)));
  const sc = Math.min((W - 24) / (2 * rMax), (H - 36) / (2 * zMax + 2 * rMax * TILT));
  const cx = W / 2;
  const cy = H / 2;
  const colorAt = (l: number, a: number): string => {
    const t = Math.min(1, Math.max(0, 0.5 - l / (2 * lShow)));
    const r = Math.round(150 + (227 - 150) * t);
    const g = Math.round(170 + (196 - 170) * t);
    const b = Math.round(205 + (143 - 205) * t);
    return `rgba(${r},${g},${b},${a})`;
  };

  // Back halves of the rings first, then the front halves.
  ctx.lineWidth = 1;
  for (const half of [0, 1]) {
    for (const ring of rings) {
      ctx.strokeStyle = colorAt(ring.l, half === 0 ? 0.18 : 0.55);
      ctx.beginPath();
      ctx.ellipse(cx, cy - ring.z * sc, ring.r * sc, ring.r * sc * TILT, 0, half === 0 ? Math.PI : 0, half === 0 ? 2 * Math.PI : Math.PI);
      ctx.stroke();
    }
  }
  // Silhouette.
  for (const side of [-1, 1]) {
    ctx.beginPath();
    let pen = false;
    for (const p of meridian) {
      if (!Number.isFinite(p.z)) { pen = false; continue; }
      const x = cx + side * p.r * sc;
      const y = cy - p.z * sc;
      if (pen) ctx.lineTo(x, y); else ctx.moveTo(x, y);
      pen = true;
    }
    ctx.strokeStyle = 'rgba(236,231,223,0.5)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }
  // Path along the right-hand silhouette (a meridian of the surface); the travelled part in the accent colour.
  const front = (p: { r: number; z: number }): [number, number] => [cx + p.r * sc, cy - p.z * sc];
  const lClamped = Math.max(-lShow, Math.min(lShow, lNow));
  ctx.lineWidth = 2;
  for (const travelled of [false, true]) {
    ctx.beginPath();
    let pen = false;
    for (let k = meridian.length - 1; k >= 0; k--) {
      const p = meridian[k];
      if (!p || !Number.isFinite(p.z)) { pen = false; continue; }
      if (travelled && p.l < lClamped) break;
      const [x, y] = front(p);
      if (pen) ctx.lineTo(x, y); else ctx.moveTo(x, y);
      pen = true;
    }
    ctx.strokeStyle = travelled ? 'rgba(227,196,143,0.95)' : 'rgba(227,196,143,0.22)';
    ctx.stroke();
  }
  // Labels.
  ctx.font = '11px Manrope, system-ui, sans-serif';
  ctx.fillStyle = 'rgba(236,231,223,0.6)';
  ctx.textBaseline = 'top';
  ctx.fillText(sv.trip.sideA, 8, 8);
  ctx.textBaseline = 'bottom';
  ctx.fillText(sv.trip.sideB, 8, H - 8);
  // Traveler.
  const zNow = zOf(lClamped);
  if (Number.isFinite(zNow)) {
    const [x, y] = front({ r: rOf(lClamped), z: zNow });
    const glow = ctx.createRadialGradient(x, y, 0, x, y, 16);
    glow.addColorStop(0, 'rgba(255,236,200,0.9)');
    glow.addColorStop(1, 'rgba(227,196,143,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(x, y, 16, 0, 2 * Math.PI);
    ctx.fill();
    ctx.fillStyle = '#fff4dc';
    ctx.beginPath();
    ctx.arc(x, y, 3.6, 0, 2 * Math.PI);
    ctx.fill();
    if (Math.abs(lNow) > lShow + 1e-9) {
      ctx.fillStyle = 'rgba(236,231,223,0.75)';
      ctx.textBaseline = 'middle';
      ctx.fillText(`(${sv.trip.figOutside})`, x + 12, y);
    }
  }
  return lShow;
}

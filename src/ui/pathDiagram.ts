/**
 * 2D diagram of paths in the equatorial plane (brief §2.2.5b). The radial coordinate is the
 * monotonic compactification ϱ(l) of the proper distance (see render/pathMap.ts):
 * Sida B inside the throat circle, Sida A outside. The angle is the true azimuth φ.
 */
import { sv } from '../content/sv';
import { compactify } from '../render/pathMap';

export interface DiagramRay {
  readonly l: ArrayLike<number>;
  readonly phi: ArrayLike<number>;
  readonly color: string;
  readonly emphasis: boolean;
}

export interface DiagramSpec {
  readonly rays: readonly DiagramRay[];
  /** 0..1: fraction of every path drawn (by index). */
  readonly progress: number;
  readonly startL: number;
}

const REF_L = [-20, -10, -5, -2, 2, 5, 10, 20];

export function drawDiagram(canvas: HTMLCanvasElement, spec: DiagramSpec): void {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const size = Math.max(200, canvas.clientWidth);
  if (canvas.width !== Math.round(size * dpr) || canvas.height !== Math.round(size * dpr)) {
    canvas.width = Math.round(size * dpr);
    canvas.height = Math.round(size * dpr);
  }
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, size, size);
  const cx = size / 2;
  const cy = size / 2;
  const R = size * 0.44;
  const pt = (l: number, phi: number): [number, number] => {
    const rho = compactify(l) * R;
    return [cx + rho * Math.cos(phi), cy - rho * Math.sin(phi)];
  };

  // Sida A (outside the throat circle) cool, Sida B (inside) warm.
  ctx.fillStyle = 'rgba(70, 120, 170, 0.07)';
  ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(210, 150, 80, 0.09)';
  ctx.beginPath(); ctx.arc(cx, cy, R * 0.5, 0, Math.PI * 2); ctx.fill();

  // Reference circles at fixed proper distance.
  ctx.font = '10px Manrope, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const l of REF_L) {
    const rr = compactify(l) * R;
    ctx.strokeStyle = 'rgba(236, 231, 223, 0.09)';
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(cx, cy, rr, 0, Math.PI * 2); ctx.stroke();
    if (Math.abs(l) >= 5) {
      ctx.fillStyle = 'rgba(236, 231, 223, 0.38)';
      ctx.fillText(`l = ${l < 0 ? '−' : ''}${Math.abs(l)}`, cx, cy - rr - 7);
    }
  }
  // Rim (l → +∞) and throat (l = 0).
  ctx.strokeStyle = 'rgba(236, 231, 223, 0.22)';
  ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.stroke();
  ctx.setLineDash([5, 4]);
  ctx.strokeStyle = 'rgba(227, 196, 143, 0.9)';
  ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.arc(cx, cy, R * 0.5, 0, Math.PI * 2); ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = 'rgba(227, 196, 143, 0.95)';
  ctx.textAlign = 'left';
  ctx.fillText(sv.paths.throatLabel, cx + R * 0.5 * Math.cos(-0.75) + 6, cy - R * 0.5 * Math.sin(-0.75) + 12);
  ctx.fillStyle = 'rgba(236, 231, 223, 0.45)';
  ctx.textAlign = 'right';
  ctx.fillText(sv.paths.rimLabel, cx - R * 0.72, cy - R * 0.72 - 4);
  ctx.textAlign = 'center';
  ctx.fillText(sv.paths.centreLabel, cx, cy + 12);
  ctx.beginPath(); ctx.arc(cx, cy, 1.6, 0, Math.PI * 2); ctx.fill();

  // Paths (emphasised ones last so they sit on top).
  const ordered = [...spec.rays].sort((a, b) => Number(a.emphasis) - Number(b.emphasis));
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  for (const ray of ordered) {
    const n = ray.l.length;
    const last = Math.max(1, Math.round((n - 1) * Math.min(1, spec.progress)));
    ctx.strokeStyle = ray.color;
    ctx.globalAlpha = ray.emphasis ? 1 : 0.88;
    ctx.lineWidth = ray.emphasis ? 2.6 : 1.7;
    ctx.beginPath();
    for (let i = 0; i <= last; i++) {
      const [x, y] = pt(ray.l[i] as number, ray.phi[i] as number);
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();
    if (spec.progress < 1) {
      const [x, y] = pt(ray.l[last] as number, ray.phi[last] as number);
      ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.arc(x, y, 2.6, 0, Math.PI * 2); ctx.fill();
    }
  }
  ctx.globalAlpha = 1;

  // Start marker.
  const [sx, sy] = pt(spec.startL, 0);
  ctx.strokeStyle = '#f2f0ea';
  ctx.lineWidth = 1.4;
  ctx.beginPath(); ctx.arc(sx, sy, 5, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = '#f2f0ea';
  ctx.textAlign = 'center';
  ctx.fillText(sv.paths.start, sx, sy + (sy < cy + 8 ? 15 : -15));
}

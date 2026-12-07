/**
 * "Vågen i halsen": a beam balance with the throat's energy density ρ₀c² on one pan and its tension τ₀ on
 * the other. The numbers are exact; the tilt only shows which side is larger (a display choice), and the
 * swing is a damped spring towards that tilt.
 */
import { sv } from '../content/sv';
import { R0, pressureToSI, rho, tension } from '../physics';
import { formatFixed, formatWithUnit } from './format';
import type { Store } from './state';

const MAX_TILT = (16 * Math.PI) / 180;

export function createExoticBalance(store: Store): HTMLElement {
  const t = sv.exotic;
  const card = document.createElement('div');
  card.className = 'card balance reveal';
  card.innerHTML = `
    <div class="balance__grid">
      <canvas class="balance__canvas" role="img"></canvas>
      <div>
        <h3 class="card__title">${t.balanceTitle}</h3>
        <p class="note">${t.balanceNote}</p>
      </div>
    </div>`;
  const canvas = card.querySelector<HTMLCanvasElement>('canvas');
  if (!canvas) return card;
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  let target = 0;
  let angle = 0;
  let vel = 0;
  let rhoText = '';
  let tauText = '';
  let verdict = '';
  const update = (): void => {
    const w = store.effective.wormhole;
    const { unit, r0SI } = store.state;
    const r = rho(w, R0);
    const ta = tension(w, R0);
    const f = (v: number): string => (unit === 'si' ? formatWithUnit(pressureToSI(v, r0SI), 'Pa', 2) : formatWithUnit(v, 'r₀⁻²', 3));
    rhoText = f(r);
    tauText = f(ta);
    // Positive tilt: the tension side (right) goes down.
    target = MAX_TILT * Math.max(-1, Math.min(1, (ta - r) / (Math.abs(ta) + Math.abs(r) || 1)));
    verdict = r <= 0 ? t.balanceVerdictNeg : t.balanceVerdict(formatFixed(ta / r, 2));
    canvas.setAttribute('aria-label', t.balanceAria(rhoText, tauText));
    if (reduced) { angle = target; vel = 0; }
  };
  update();

  const draw = (): void => {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const W = canvas.clientWidth || 400;
    const H = canvas.clientHeight || 240;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (canvas.width !== Math.round(W * dpr) || canvas.height !== Math.round(H * dpr)) {
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const cx = W / 2;
    const py = H * 0.36;
    const arm = Math.min(W * 0.34, 220);
    // Stand.
    ctx.strokeStyle = 'rgba(236,231,223,0.45)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx, py); ctx.lineTo(cx, H * 0.86);
    ctx.moveTo(cx - 40, H * 0.86); ctx.lineTo(cx + 40, H * 0.86);
    ctx.stroke();
    // Beam.
    const dx = Math.cos(angle) * arm;
    const dy = Math.sin(angle) * arm;
    ctx.strokeStyle = 'rgba(236,231,223,0.85)';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(cx - dx, py - dy); ctx.lineTo(cx + dx, py + dy); ctx.stroke();
    ctx.fillStyle = '#ece7df';
    ctx.beginPath(); ctx.arc(cx, py, 4, 0, 2 * Math.PI); ctx.fill();
    // Pans hang straight down from the beam ends.
    const pan = (x: number, y: number, color: string, name: string, value: string): void => {
      const drop = H * 0.22;
      const half = Math.min(56, W * 0.12);
      ctx.strokeStyle = 'rgba(236,231,223,0.35)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x, y); ctx.lineTo(x - half, y + drop);
      ctx.moveTo(x, y); ctx.lineTo(x + half, y + drop);
      ctx.stroke();
      ctx.strokeStyle = color;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(x - half - 6, y + drop);
      ctx.quadraticCurveTo(x, y + drop + 16, x + half + 6, y + drop);
      ctx.stroke();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '500 12px Manrope, system-ui, sans-serif';
      ctx.fillStyle = 'rgba(236,231,223,0.7)';
      ctx.fillText(name, x, y + drop + 30);
      ctx.font = '600 14px Manrope, system-ui, sans-serif';
      ctx.fillStyle = color;
      ctx.fillText(value, x, y + drop + 50);
    };
    pan(cx - dx, py - dy, '#a0bae8', t.balanceRho, rhoText);
    pan(cx + dx, py + dy, '#e3c48f', t.balanceTau, tauText);
    ctx.textAlign = 'center';
    ctx.font = 'italic 400 22px "Cormorant Garamond", Georgia, serif';
    ctx.fillStyle = '#e3c48f';
    ctx.fillText(verdict, cx, 20);
  };

  let raf = 0;
  let last = 0;
  const step = (now: number): void => {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    // Damped spring towards the target tilt.
    vel += (-(angle - target) * 30 - vel * 3.2) * dt;
    angle += vel * dt;
    draw();
    if (Math.abs(angle - target) > 1e-4 || Math.abs(vel) > 1e-4) raf = requestAnimationFrame(step);
    else raf = 0;
  };
  const kick = (): void => {
    if (reduced) { draw(); return; }
    if (!raf) { last = performance.now(); raf = requestAnimationFrame(step); }
  };
  store.subscribe(() => { update(); kick(); });
  window.addEventListener('resize', () => draw());
  // Start level and let it tip when it first comes into view.
  angle = reduced ? target : 0;
  new IntersectionObserver((entries, obs) => {
    if (entries.some((e) => e.isIntersecting)) { obs.disconnect(); kick(); }
  }, { threshold: 0.4 }).observe(canvas);
  requestAnimationFrame(draw);
  return card;
}

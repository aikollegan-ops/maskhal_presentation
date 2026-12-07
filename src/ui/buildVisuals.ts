/**
 * Live, animated figures in "Bygg": the exact embedding funnel of the wormhole (shape, b) and four static
 * clocks that tick at the rate e^Φ(r) relative to a clock far away (time, Φ). Both follow the sliders.
 */
import { sv } from '../content/sv';
import { R0, lOfR } from '../physics';
import { formatFixed } from './format';
import { drawFunnel } from './funnel';
import type { Store } from './state';

const FUNNEL_R = 6;
const CLOCK_R = [R0, 2, 4, Infinity] as const;
/** Seconds for one turn of the far-away clock (display time scale). */
const TURN = 8;
const TRIP = 7;

const clamp01 = (x: number): number => Math.min(1, Math.max(0, x));
const smooth = (x: number): number => { const y = clamp01(x); return y * y * (3 - 2 * y); };

function fitCanvas(c: HTMLCanvasElement): { ctx: CanvasRenderingContext2D; w: number; h: number } | null {
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  const w = c.clientWidth || 300;
  const h = c.clientHeight || 220;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) {
    c.width = Math.round(w * dpr);
    c.height = Math.round(h * dpr);
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  return { ctx, w, h };
}

export function drawClocks(c: HTMLCanvasElement, rates: readonly number[], phases: readonly number[]): void {
  const fit = fitCanvas(c);
  if (!fit) return;
  const { ctx, w, h } = fit;
  const n = rates.length;
  const cellW = w / n;
  const rad = Math.max(14, Math.min(cellW * 0.36, h * 0.3));
  const cy = h * 0.4;
  for (let k = 0; k < n; k++) {
    const cx = cellW * (k + 0.5);
    const rate = rates[k] ?? 1;
    const near = k === 0;
    ctx.strokeStyle = near ? 'rgba(227,196,143,0.85)' : 'rgba(236,231,223,0.55)';
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(cx, cy, rad, 0, 2 * Math.PI); ctx.stroke();
    for (let j = 0; j < 12; j++) {
      const a = (j / 12) * 2 * Math.PI;
      const r1 = rad * (j % 3 === 0 ? 0.78 : 0.86);
      ctx.beginPath();
      ctx.moveTo(cx + Math.sin(a) * r1, cy - Math.cos(a) * r1);
      ctx.lineTo(cx + Math.sin(a) * rad * 0.95, cy - Math.cos(a) * rad * 0.95);
      ctx.stroke();
    }
    // Swept sector since the last full turn, then the hand.
    const ph = (phases[k] ?? 0) % 1;
    ctx.fillStyle = near ? 'rgba(227,196,143,0.16)' : 'rgba(160,186,232,0.14)';
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, rad * 0.92, -Math.PI / 2, -Math.PI / 2 + ph * 2 * Math.PI);
    ctx.closePath();
    ctx.fill();
    const a = ph * 2 * Math.PI;
    ctx.strokeStyle = near ? '#e3c48f' : '#ece7df';
    ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.sin(a) * rad * 0.82, cy - Math.cos(a) * rad * 0.82); ctx.stroke();
    ctx.fillStyle = near ? '#e3c48f' : '#ece7df';
    ctx.beginPath(); ctx.arc(cx, cy, 2.6, 0, 2 * Math.PI); ctx.fill();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '500 12px Manrope, system-ui, sans-serif';
    ctx.fillStyle = 'rgba(236,231,223,0.7)';
    ctx.fillText(sv.build.clockPlaces[k] ?? '', cx, cy + rad + 20);
    ctx.font = 'italic 400 19px "Cormorant Garamond", Georgia, serif';
    ctx.fillStyle = near ? '#e3c48f' : 'rgba(236,231,223,0.9)';
    ctx.fillText(sv.build.clockRate(formatFixed(rate, 2)), cx, cy + rad + 42);
  }
}

export function createBuildVisuals(store: Store): HTMLElement {
  const t = sv.build;
  const card = document.createElement('div');
  card.className = 'card build-vis reveal';
  card.innerHTML = `
    <h3 class="card__title">${t.visualTitle}</h3>
    <div class="build-vis__grid">
      <figure class="figure">
        <figcaption>${t.funnelTitle}</figcaption>
        <canvas class="build-vis__canvas" data-role="funnel" role="img" aria-label="${t.funnelAria}"></canvas>
        <p class="warn" data-role="invalid" hidden>${t.invalidFunnel}</p>
        <p class="note">${t.funnelNote}</p>
      </figure>
      <figure class="figure">
        <figcaption>${t.clocksTitle}</figcaption>
        <canvas class="build-vis__canvas build-vis__canvas--clocks" data-role="clocks" role="img" aria-label="${t.clocksAria}"></canvas>
        <p class="note">${t.clocksNote}</p>
      </figure>
    </div>`;
  const funnel = card.querySelector<HTMLCanvasElement>('[data-role="funnel"]');
  const clocks = card.querySelector<HTMLCanvasElement>('[data-role="clocks"]');
  const invalid = card.querySelector<HTMLElement>('[data-role="invalid"]');
  if (!funnel || !clocks || !invalid) return card;
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  let rates: number[] = [];
  let L = 1;
  const update = (): void => {
    const phi = store.current.wormhole.phi;
    rates = CLOCK_R.map((r) => (Number.isFinite(r) ? Math.exp(phi(r)) : 1));
    L = lOfR(store.radialMap(), R0 + (FUNNEL_R - R0));
    invalid.hidden = store.valid;
    funnel.classList.toggle('is-dim', !store.valid);
  };
  update();

  const phases = CLOCK_R.map(() => 0);
  let time = 0;
  let last = performance.now();
  let running = false;
  let raf = 0;
  const draw = (): void => {
    const s = (time % TRIP) / TRIP;
    const lNow = L * (1 - 2 * smooth((s - 0.08) / 0.8));
    drawFunnel(funnel, store.radialMap(), L, lNow, FUNNEL_R);
    drawClocks(clocks, rates, phases);
  };
  const frame = (now: number): void => {
    raf = 0;
    if (!running) return;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    time += dt;
    rates.forEach((r, k) => { phases[k] = (phases[k] ?? 0) + (dt * r) / TURN; });
    draw();
    raf = requestAnimationFrame(frame);
  };
  store.subscribe(() => { update(); if (!running) draw(); });
  if (reduced) {
    time = TRIP * 0.48;
    rates.forEach((r, k) => { phases[k] = 0.7 * r; });
    requestAnimationFrame(draw);
    window.addEventListener('resize', draw);
    return card;
  }
  new IntersectionObserver((entries) => {
    const vis = entries.some((e) => e.isIntersecting);
    if (vis && !running) {
      running = true;
      last = performance.now();
      raf = requestAnimationFrame(frame);
    } else if (!vis) {
      running = false;
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
    }
  }).observe(card);
  return card;
}

/** Schwarzschild in Morris–Thorne form: b = r₀, e^Φ = √(1 − r₀/r). The throat clock stands still (horizon). */
export function createSchwarzschildCard(store: Store): HTMLElement {
  const t = sv.build.schw;
  const card = document.createElement('div');
  card.className = 'card schw reveal';
  card.hidden = true;
  const mark = (k: string): string => (k === 'ok' ? '✓' : '✕');
  card.innerHTML = `
    <h3 class="card__title">${sv.controls.schwarzschild}</h3>
    <p class="schw__badge">${t.badge}</p>
    <div class="build-vis__grid">
      <div>${t.text.map((p) => `<p>${p}</p>`).join('')}</div>
      <figure class="figure">
        <figcaption>${sv.build.clocksTitle}</figcaption>
        <canvas class="build-vis__canvas build-vis__canvas--clocks" role="img" aria-label="${sv.build.clocksAria}"></canvas>
      </figure>
    </div>
    <ul class="checks">${t.rows.map(([k, text]) => `<li class="check check--${k}"><span class="check__mark" aria-hidden="true">${mark(k ?? '')}</span><span class="check__text">${text ?? ''}</span></li>`).join('')}</ul>
    <p class="note">${t.note}</p>`;
  const canvas = card.querySelector<HTMLCanvasElement>('canvas');
  if (!canvas) return card;
  const rates = CLOCK_R.map((r) => (Number.isFinite(r) ? Math.sqrt(Math.max(0, 1 - R0 / r)) : 1));
  const phases = rates.map(() => 0);
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let raf = 0;
  let last = 0;
  const frame = (now: number): void => {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    rates.forEach((r, k) => { phases[k] = (phases[k] ?? 0) + (dt * r) / TURN; });
    drawClocks(canvas, rates, phases);
    raf = card.hidden ? 0 : requestAnimationFrame(frame);
  };
  const sync = (): void => {
    card.hidden = !store.state.schwarzschild;
    if (card.hidden) return;
    if (reduced) {
      rates.forEach((r, k) => { phases[k] = 0.7 * r; });
      requestAnimationFrame(() => drawClocks(canvas, rates, phases));
    } else if (!raf) {
      last = performance.now();
      raf = requestAnimationFrame(frame);
    }
  };
  store.subscribe(sync);
  sync();
  return card;
}

/**
 * Glowing custom cursor: a precise dot, a lagging ring and a soft champagne glow.
 * Only active for fine pointers (mouse/trackpad) and when motion is not reduced.
 * Pure DOM + CSS transforms driven by one requestAnimationFrame loop that sleeps when idle,
 * so it costs nothing while the WebGL scenes render.
 */

const NATIVE_SELECTOR = 'input, select, textarea, [contenteditable="true"]';
const INTERACTIVE_SELECTOR = 'a, button, summary, label, [role="button"], .seg__item';

export function initCursor(): void {
  const fine = window.matchMedia('(hover: hover) and (pointer: fine)');
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  if (!fine.matches || reduced.matches) return;

  const glow = document.createElement('div');
  glow.className = 'cursor-glow';
  const ring = document.createElement('div');
  ring.className = 'cursor-ring';
  const dot = document.createElement('div');
  dot.className = 'cursor-dot';
  for (const el of [glow, ring, dot]) el.setAttribute('aria-hidden', 'true');
  document.body.append(glow, ring, dot);
  document.body.classList.add('has-cursor');

  let tx = -100;
  let ty = -100;
  let gx = tx;
  let gy = ty;
  let rx = tx;
  let ry = ty;
  let raf = 0;

  const place = (el: HTMLElement, x: number, y: number): void => {
    el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
  };

  const frame = (): void => {
    rx += (tx - rx) * 0.22;
    ry += (ty - ry) * 0.22;
    gx += (tx - gx) * 0.09;
    gy += (ty - gy) * 0.09;
    place(dot, tx, ty);
    place(ring, rx, ry);
    place(glow, gx, gy);
    const settled = Math.abs(tx - gx) < 0.2 && Math.abs(ty - gy) < 0.2;
    raf = settled ? 0 : requestAnimationFrame(frame);
  };

  const wake = (): void => {
    if (!raf) raf = requestAnimationFrame(frame);
  };

  window.addEventListener(
    'pointermove',
    (e) => {
      if (e.pointerType !== 'mouse') return;
      tx = e.clientX;
      ty = e.clientY;
      document.body.classList.remove('cursor-hidden');
      wake();
    },
    { passive: true },
  );

  document.addEventListener('pointerover', (e) => {
    const target = e.target instanceof Element ? e.target : null;
    document.body.classList.toggle('cursor-native', !!target?.closest(NATIVE_SELECTOR));
    document.body.classList.toggle('cursor-active', !!target?.closest(INTERACTIVE_SELECTOR));
  });
  document.addEventListener('pointerdown', () => document.body.classList.add('cursor-down'));
  document.addEventListener('pointerup', () => document.body.classList.remove('cursor-down'));
  document.documentElement.addEventListener('pointerleave', () => document.body.classList.add('cursor-hidden'));
}

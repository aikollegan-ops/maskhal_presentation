/**
 * Custom cursor, cursor spotlight and magnetic buttons.
 * - Cursor: a precise dot and a slightly lagging ring.
 * - Spotlight: a warm light that follows the mouse and lights up the surfaces of nearby
 *   cards and control panels (the gaps between them stay dark), via CSS variables --mx/--my.
 * - Magnetic buttons: important buttons drift gently towards the mouse when it comes close
 *   and spring back when it leaves (CSS `translate`, so existing transforms are untouched).
 * - Tilt: readout and equation cards lean gently towards the mouse (CSS `rotate` about a
 *   tilted axis, so GSAP's scroll-reveal transform is untouched). Cards with sliders, inputs
 *   or canvases never tilt, so precise controls stay still.
 * Only active for fine pointers (mouse/trackpad) and when motion is not reduced.
 * One requestAnimationFrame loop that sleeps when idle, so it costs nothing while
 * the WebGL scenes render.
 */

const NATIVE_SELECTOR = 'input, select, textarea, [contenteditable="true"]';
const INTERACTIVE_SELECTOR = 'a, button, summary, label, [role="button"], .seg__item';
const SPOT_SELECTOR = '.card, .ctl';
const MAGNET_SELECTOR = '.btn, .panel__open';
const TILT_SELECTOR = '.card';
const NO_TILT_INSIDE = 'input, select, textarea, canvas, button';

/** Spotlight is computed for surfaces whose edge is within this many px of the pointer. */
const SPOT_REACH = 320;
/** Magnetic pull starts this many px outside a button's edge. */
const MAGNET_ZONE = 48;
/** Fraction of the pointer's offset from the button center that the button follows. */
const MAGNET_STRENGTH = 0.32;
/** Largest drift of a magnetic button, px. */
const MAGNET_MAX = 16;
/** Largest tilt of a card, degrees (at its corners). */
const TILT_MAX = 5;

interface Magnet {
  x: number;
  y: number;
}

export function initCursor(): void {
  const fine = window.matchMedia('(hover: hover) and (pointer: fine)');
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  if (!fine.matches || reduced.matches) return;

  const ring = document.createElement('div');
  ring.className = 'cursor-ring';
  const dot = document.createElement('div');
  dot.className = 'cursor-dot';
  for (const el of [ring, dot]) el.setAttribute('aria-hidden', 'true');
  document.body.append(ring, dot);
  document.body.classList.add('has-cursor');

  let tx = -1000;
  let ty = -1000;
  let rx = tx;
  let ry = ty;
  let inside = false;
  let raf = 0;
  const magnets = new Map<HTMLElement, Magnet>();
  const lit = new Set<HTMLElement>();
  const tilts = new Map<HTMLElement, Magnet>();

  const place = (el: HTMLElement, x: number, y: number): void => {
    el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
  };

  /** Distance from a point to a rectangle (0 inside). */
  const distToRect = (r: DOMRect, x: number, y: number): number => {
    const dx = Math.max(r.left - x, 0, x - r.right);
    const dy = Math.max(r.top - y, 0, y - r.bottom);
    return Math.hypot(dx, dy);
  };

  const updateSpotlight = (): void => {
    const surfaces = document.querySelectorAll<HTMLElement>(SPOT_SELECTOR);
    // Read all rects first, then write, so the loop never forces repeated layouts.
    const writes: [HTMLElement, number, number][] = [];
    for (const el of surfaces) {
      const r = el.getBoundingClientRect();
      if (inside && distToRect(r, tx, ty) < SPOT_REACH) writes.push([el, tx - r.left, ty - r.top]);
    }
    const now = new Set<HTMLElement>();
    for (const [el, x, y] of writes) {
      el.style.setProperty('--mx', `${x.toFixed(1)}px`);
      el.style.setProperty('--my', `${y.toFixed(1)}px`);
      el.classList.add('is-spotlit');
      now.add(el);
    }
    for (const el of lit) {
      if (!now.has(el)) el.classList.remove('is-spotlit');
    }
    lit.clear();
    for (const el of now) lit.add(el);
  };

  /** Returns true while any button is still moving. */
  const updateMagnets = (): boolean => {
    let moving = false;
    const targets: [HTMLElement, Magnet, number, number][] = [];
    for (const el of document.querySelectorAll<HTMLElement>(MAGNET_SELECTOR)) {
      const m = magnets.get(el) ?? { x: 0, y: 0 };
      magnets.set(el, m);
      // The rect includes the current drift; remove it to get the resting position.
      const r = el.getBoundingClientRect();
      const rest = new DOMRect(r.left - m.x, r.top - m.y, r.width, r.height);
      let gx = 0;
      let gy = 0;
      if (inside && distToRect(rest, tx, ty) < MAGNET_ZONE) {
        const cx = rest.left + rest.width / 2;
        const cy = rest.top + rest.height / 2;
        gx = Math.max(-MAGNET_MAX, Math.min(MAGNET_MAX, (tx - cx) * MAGNET_STRENGTH));
        gy = Math.max(-MAGNET_MAX, Math.min(MAGNET_MAX, (ty - cy) * MAGNET_STRENGTH));
      }
      targets.push([el, m, gx, gy]);
    }
    for (const [el, m, gx, gy] of targets) {
      // Pull in quickly, snap back a little slower (a soft spring).
      const k = gx !== 0 || gy !== 0 ? 0.2 : 0.14;
      m.x += (gx - m.x) * k;
      m.y += (gy - m.y) * k;
      if (Math.abs(gx - m.x) < 0.05 && Math.abs(gy - m.y) < 0.05) {
        m.x = gx;
        m.y = gy;
      } else {
        moving = true;
      }
      el.style.translate = m.x === 0 && m.y === 0 ? '' : `${m.x.toFixed(2)}px ${m.y.toFixed(2)}px`;
    }
    return moving;
  };

  /** Returns true while any card is still turning. x = rotation about the screen's y axis, y = about x. */
  const updateTilts = (): boolean => {
    let moving = false;
    const targets: [HTMLElement, Magnet, number, number][] = [];
    for (const el of document.querySelectorAll<HTMLElement>(TILT_SELECTOR)) {
      if (el.querySelector(NO_TILT_INSIDE)) continue;
      const t = tilts.get(el) ?? { x: 0, y: 0 };
      tilts.set(el, t);
      const r = el.getBoundingClientRect();
      let gx = 0;
      let gy = 0;
      const down = document.body.classList.contains('cursor-down');
      if (inside && !down && distToRect(r, tx, ty) === 0) {
        const nx = (tx - (r.left + r.width / 2)) / (r.width / 2);
        const ny = (ty - (r.top + r.height / 2)) / (r.height / 2);
        gx = nx * TILT_MAX;
        gy = -ny * TILT_MAX;
      }
      targets.push([el, t, gx, gy]);
    }
    for (const [el, t, gx, gy] of targets) {
      t.x += (gx - t.x) * 0.12;
      t.y += (gy - t.y) * 0.12;
      if (Math.abs(gx - t.x) < 0.01 && Math.abs(gy - t.y) < 0.01) {
        t.x = gx;
        t.y = gy;
      } else {
        moving = true;
      }
      const angle = Math.hypot(t.x, t.y);
      // One rotation about the axis (y-tilt, x-tilt, 0) combines both leans.
      el.style.rotate = angle === 0 ? '' : `${(t.y / angle).toFixed(4)} ${(t.x / angle).toFixed(4)} 0 ${angle.toFixed(3)}deg`;
      el.classList.toggle('is-tilting', angle !== 0);
    }
    return moving;
  };

  const frame = (): void => {
    rx += (tx - rx) * 0.22;
    ry += (ty - ry) * 0.22;
    place(dot, tx, ty);
    place(ring, rx, ry);
    updateSpotlight();
    const magnetsMoving = updateMagnets();
    const tiltsMoving = updateTilts();
    const settled = Math.abs(tx - rx) < 0.2 && Math.abs(ty - ry) < 0.2 && !magnetsMoving && !tiltsMoving;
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
      inside = true;
      document.body.classList.remove('cursor-hidden');
      wake();
    },
    { passive: true },
  );
  // Content moves under a still pointer while scrolling: keep the light and magnets in place.
  window.addEventListener('scroll', wake, { passive: true });

  document.addEventListener('pointerover', (e) => {
    const target = e.target instanceof Element ? e.target : null;
    document.body.classList.toggle('cursor-native', !!target?.closest(NATIVE_SELECTOR));
    document.body.classList.toggle('cursor-active', !!target?.closest(INTERACTIVE_SELECTOR));
  });
  document.addEventListener('pointerdown', () => document.body.classList.add('cursor-down'));
  document.addEventListener('pointerup', () => document.body.classList.remove('cursor-down'));
  document.documentElement.addEventListener('pointerleave', () => {
    inside = false;
    document.body.classList.add('cursor-hidden');
    wake();
  });
}

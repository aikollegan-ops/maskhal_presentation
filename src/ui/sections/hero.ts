/**
 * Section 1: Hero (brief §2.2.1). Full-screen exact ray-traced view of the current wormhole,
 * slow automatic camera orbit, and a scroll-driven approach towards the throat.
 */
import { sv } from '../../content/sv';
import { RayTableChannel, type GpuRayTable } from '../../render/rayTableClient';
import { RayTracerView, webgl2Supported } from '../../render/rayTracer';
import { formatFixed } from '../format';
import type { Store } from '../state';
import { fallbackImage } from './rayShared';

const FOV = (62 * Math.PI) / 180;
/** Camera distance (r0) at the top of the page and when the hero has scrolled away. */
const LC_START = 5.5;
const LC_END = 1.7;
const LC_STEP = 0.05;
/** Look slightly down so the throat sits above the title. */
const PITCH = -0.25;
const PITCH_PORTRAIT = -0.5;
/** One full orbit takes this long. */
const ORBIT_MS = 240_000;

export function createHero(store: Store): HTMLElement {
  const h = sv.hero;
  const section = document.createElement('section');
  section.className = 'hero';
  section.id = 'top';
  section.setAttribute('aria-labelledby', 'hero-title');
  section.innerHTML = `
    <div class="hero__stage">
      <canvas class="hero__canvas" role="img" aria-label="${h.canvasAria}"></canvas>
      <div class="hero__shade" aria-hidden="true"></div>
      <p class="hero__loading" data-role="loading"><span class="spinner" aria-hidden="true"></span>${h.loading}</p>
    </div>
    <div class="hero__inner">
      <p class="kicker">${h.kicker}</p>
      <h1 class="hero__title" id="hero-title">${sv.site.title}</h1>
      <p class="hero__sub">${sv.site.subtitle}</p>
      <p class="hero__question">${h.question}</p>
      <div class="hero__ctas"><a class="button" href="#intro">${h.cta}</a><a class="button button--ghost" href="#bygg">${h.ctaTools}</a></div>
    </div>
    <a class="hero__scroll" href="#intro" aria-label="${h.scroll}"><span>${h.scroll}</span><i aria-hidden="true"></i></a>
    <p class="hero__note" data-role="note"></p>`;
  requestAnimationFrame(() => startHero(section, store));
  return section;
}

function startHero(section: HTMLElement, store: Store): void {
  const stage = section.querySelector<HTMLElement>('.hero__stage');
  const canvas = section.querySelector<HTMLCanvasElement>('.hero__canvas');
  const loading = section.querySelector<HTMLElement>('[data-role="loading"]');
  const note = section.querySelector<HTMLElement>('[data-role="note"]');
  if (!stage || !canvas || !loading || !note) return;
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const showFallback = (): void => {
    canvas.remove();
    loading.remove();
    stage.prepend(fallbackImage('hero__fallback'));
    note.textContent = sv.hero.noWebgl;
  };
  if (!webgl2Supported()) {
    showFallback();
    return;
  }

  let fade = 0;
  let ready = false;
  let shown: GpuRayTable | null = null;
  let view: RayTracerView;
  try {
    view = new RayTracerView(canvas, {
      fov: FOV,
      maxPixelRatio: 1.5,
      onFrame: (t, dt) => {
        if (!reduced) {
          const theta = (2 * Math.PI * t) / ORBIT_MS;
          view.setSky(theta, 0.09 * Math.sin(theta * 2.7));
        }
        if (ready && fade < 1) {
          fade = reduced ? 1 : Math.min(1, fade + dt / 1400);
          view.setFade(fade * fade * (3 - 2 * fade));
        }
      },
      onQuality: (q) => {
        note.dataset.quality = sv.hero.quality(String(Math.round(q * 100)));
        if (shown) note.textContent = `${sv.hero.view(formatFixed(shown.plan.lc, 1))} · ${note.dataset.quality}`;
      },
      onReady: () => {
        ready = true;
        performance.mark('hero-ready');
        loading.hidden = true;
        section.classList.add('is-live');
      },
    });
  } catch {
    showFallback();
    return;
  }
  view.setFade(0);
  view.setView(0, window.innerHeight > window.innerWidth ? PITCH_PORTRAIT : PITCH);
  if (window.innerWidth < 700) view.setBaseScale(0.75);

  const channel = new RayTableChannel((t) => {
    shown = t;
    view.setTable(t);
    section.dataset.tableMs = t.ms.toFixed(0);
    if (import.meta.env.DEV) console.info(`[ray] hero table l=${t.plan.lc} in ${t.ms.toFixed(0)} ms, mismatches ${t.mismatches}`);
    const q = note.dataset.quality;
    note.textContent = sv.hero.view(formatFixed(t.plan.lc, 1)) + (q ? ` · ${q}` : '');
  });

  let lc = LC_START;
  const request = (): void => channel.request(store.effective.params, store.radialMap(), lc);
  request();
  store.subscribe(() => {
    if (!shown || shown.params !== store.effective.params) request();
  });

  // Scroll towards the throat as the hero leaves the screen.
  if (!reduced) {
    const onScroll = (): void => {
      const p = Math.min(1, Math.max(0, window.scrollY / Math.max(1, section.offsetHeight)));
      const eased = p * p * (3 - 2 * p);
      const next = Math.round((LC_START + (LC_END - LC_START) * eased) / LC_STEP) * LC_STEP;
      if (Math.abs(next - lc) > 1e-9) {
        lc = next;
        request();
      }
    };
    window.addEventListener('scroll', onScroll, { passive: true });
  }

  // Only animate while the hero is on screen.
  new IntersectionObserver((entries) => {
    if (entries.some((e) => e.isIntersecting)) view.start();
    else view.stop();
  }).observe(section);
}

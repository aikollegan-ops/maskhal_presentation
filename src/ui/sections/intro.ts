/**
 * Introduction (follows Edvin's report): a scroll story with animated figures on a sticky stage,
 * then a scroll-driven journey through the throat with the exact ray tracer (static observers).
 */
import { sv } from '../../content/sv';
import { FlightTables } from '../../render/flightTables';
import { RayTracerView, webgl2Supported } from '../../render/rayTracer';
import { drawScene, type SceneId } from '../intro/scenes';
import { formatFixed } from '../format';
import { mathText, tex } from '../math';
import { CHAPTER_ORDER } from './shared';
import type { Store } from '../state';

const YEARS = ['1905', '1915', '1916', '1935', '1988', '2014'] as const;
/** AI-generated mood pictures (Edvin allowed them for the parts that are not simulations). */
const IMAGES: Record<string, string> = {
  edvin: new URL('../../assets/intro/edvin.webp', import.meta.url).href,
  portal: new URL('../../assets/intro/portal.webp', import.meta.url).href,
};
const JOURNEY_L = 6;
const JOURNEY_STATIONS = 72;
const JOURNEY_FOV = (70 * Math.PI) / 180;

interface Step {
  readonly scene: string;
  readonly year: string;
  readonly kicker: string;
  readonly title: string;
  readonly text: readonly string[];
  readonly note?: string;
  readonly math?: string;
  readonly mathTex?: readonly string[];
  /** Simulation-level math that is not in Edvin's report: hidden unless "avancerad matematik" is on. */
  readonly adv?: string;
  readonly showTex?: string;
  readonly after?: readonly string[];
  readonly problems?: readonly string[];
  readonly image?: string;
}

const clamp01 = (x: number): number => Math.min(1, Math.max(0, x));
const smooth = (x: number): number => { const y = clamp01(x); return y * y * (3 - 2 * y); };

function stepHtml(s: Step, i: number): string {
  const math = s.math || s.mathTex
    ? `<div class="story__math">${(s.mathTex ?? []).map((m) => `<div class="eq">${tex(m, true)}</div>`).join('')}${s.math ? `<p>${mathText(s.math)}</p>` : ''}</div>`
    : '';
  const adv = s.adv ? `<div class="math-only story__math story__math--adv"><p>${mathText(s.adv)}</p></div>` : '';
  const isQuestion = s.scene === 'fraga';
  return `
    <article class="story__step${isQuestion ? ' story__step--question' : ''}" data-step="${i}">
      <p class="story__kicker">${s.year ? `<span class="story__year">${s.year}</span>` : ''}${s.kicker}</p>
      ${isQuestion ? `<blockquote class="story__question">${s.title}</blockquote>` : `<h3 class="story__title">${s.title}</h3>`}
      ${s.text.map((p) => `<p>${p}</p>`).join('')}
      ${s.problems ? `<ol class="story__problems">${s.problems.map((p) => `<li>${p}</li>`).join('')}</ol>` : ''}
      ${s.showTex ? `<div class="eq story__eq">${tex(s.showTex, true)}</div>` : ''}
      ${(s.after ?? []).map((p) => `<p>${p}</p>`).join('')}
      ${s.note ? `<p class="story__note">${s.note}</p>` : ''}
      ${math}
      ${adv}
    </article>`;
}

export function createIntroSection(store: Store): HTMLElement {
  const t = sv.intro;
  const c = sv.chapters.intro;
  const steps = t.steps as readonly Step[];
  const n = String(CHAPTER_ORDER.indexOf('intro') + 1).padStart(2, '0');
  const section = document.createElement('section');
  section.className = 'band band--intro';
  section.id = 'intro';
  section.setAttribute('aria-labelledby', 'intro-title');
  section.innerHTML = `
    <div class="band__inner">
      <header class="chapter reveal">
        <span class="chapter__num" aria-hidden="true">${n}</span>
        <h2 class="chapter__title" id="intro-title">${c.title}</h2>
        <p class="chapter__lead">${c.lead}</p>
      </header>
    </div>
    <div class="story">
      <div class="story__stage" aria-hidden="true">
        ${steps.map((s, i) => (s.image && IMAGES[s.image] ? `<figure class="story__img" data-img="${i}"><img src="${IMAGES[s.image]}" alt="" style="object-position: ${s.image === 'edvin' ? '66% 50%' : '50% 50%'}" loading="lazy" decoding="async"><figcaption>${t.aiImage}</figcaption></figure>` : '')).join('')}
        <canvas class="story__canvas"></canvas>
        <ol class="story__timeline">${YEARS.map((y) => `<li data-year="${y}">${y}</li>`).join('')}</ol>
      </div>
      <div class="story__steps">${steps.map(stepHtml).join('')}</div>
    </div>
    <div class="journey" data-role="journey">
      <div class="journey__stage">
        <canvas class="journey__canvas" role="img" aria-label="${t.journey.lead}"></canvas>
        <div class="journey__shade" aria-hidden="true"></div>
        <header class="journey__head">
          <h3 class="journey__title">${t.journey.title}</h3>
          <p class="journey__lead">${t.journey.lead}</p>
        </header>
        <div class="journey__captions" aria-live="polite">
          ${t.journey.captions.map((k, i) => `<div class="journey__caption" data-cap="${i}"><h4>${k.title}</h4><p>${k.text}</p></div>`).join('')}
        </div>
        <p class="journey__where" data-role="where"></p>
        <div class="journey__bar" aria-hidden="true"><i data-role="bar"></i></div>
        <p class="journey__loading" data-role="loading"><span class="spinner" aria-hidden="true"></span><span data-role="loadtext">${t.journey.loading('0')}</span></p>
        <a class="button journey__cta" href="#bygg" data-role="cta">${t.journey.cta}</a>
      </div>
    </div>`;
  requestAnimationFrame(() => {
    startStory(section, steps);
    startJourney(section, store);
  });
  return section;
}

// ---------------------------------------------------------------------------------------------

function startStory(section: HTMLElement, steps: readonly Step[]): void {
  const canvas = section.querySelector<HTMLCanvasElement>('.story__canvas');
  const stage = section.querySelector<HTMLElement>('.story__stage');
  const stepEls = Array.from(section.querySelectorAll<HTMLElement>('.story__step'));
  const yearEls = Array.from(section.querySelectorAll<HTMLElement>('[data-year]'));
  const imgEls = Array.from(section.querySelectorAll<HTMLElement>('.story__img'));
  const ctx = canvas?.getContext('2d');
  if (!canvas || !stage || !ctx) return;
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  let active = 0;
  let prev = -1;
  let fadeStart = 0;
  let sceneStart = performance.now();
  let last = performance.now();
  let running = false;
  let raf = 0;

  const setActive = (i: number): void => {
    if (i === active) return;
    prev = active;
    active = i;
    fadeStart = performance.now();
    sceneStart = performance.now();
    stepEls.forEach((el, k) => el.classList.toggle('is-active', k === i));
    imgEls.forEach((el) => el.classList.toggle('is-on', el.dataset.img === String(i)));
    const y = steps[i]?.year ?? '';
    yearEls.forEach((el) => el.classList.toggle('is-active', el.dataset.year === y));
  };
  stepEls[0]?.classList.add('is-active');
  imgEls.find((el) => el.dataset.img === '0')?.classList.add('is-on');

  const progressOf = (i: number): number => {
    const el = stepEls[i];
    if (!el) return 0;
    const r = el.getBoundingClientRect();
    const mid = window.innerHeight * 0.55;
    return clamp01((mid - r.top) / Math.max(1, r.height));
  };

  const resize = (): { w: number; h: number } => {
    const w = stage.clientWidth;
    const h = stage.clientHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { w, h };
  };

  const frame = (now: number): void => {
    raf = 0;
    if (!running) return;
    const dt = reduced ? 0 : Math.min(0.05, (now - last) / 1000);
    last = now;
    // The active step is the one whose box covers the line at 55 % of the viewport.
    const mid = window.innerHeight * 0.55;
    let idx = active;
    stepEls.forEach((el, k) => {
      const r = el.getBoundingClientRect();
      if (r.top <= mid && r.bottom > mid) idx = k;
    });
    setActive(idx);
    const { w, h } = resize();
    ctx.clearRect(0, 0, w, h);
    const time = reduced ? 1.6 : Math.max(0, (now - sceneStart) / 1000);
    const fade = reduced ? 1 : smooth((now - fadeStart) / 450);
    if (prev >= 0 && fade < 1) {
      ctx.globalAlpha = 1 - fade;
      drawScene((steps[prev]?.scene ?? 'stars') as SceneId, { ctx, w, h, p: progressOf(prev), t: time + 10, dt });
    }
    ctx.globalAlpha = fade;
    drawScene((steps[active]?.scene ?? 'stars') as SceneId, { ctx, w, h, p: progressOf(active), t: time, dt });
    ctx.globalAlpha = 1;
    raf = requestAnimationFrame(frame);
  };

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
  }).observe(section.querySelector('.story') ?? section);
}

// ---------------------------------------------------------------------------------------------

function startJourney(section: HTMLElement, store: Store): void {
  const t = sv.intro.journey;
  const wrap = section.querySelector<HTMLElement>('[data-role="journey"]');
  const canvas = section.querySelector<HTMLCanvasElement>('.journey__canvas');
  const q = <T extends HTMLElement>(role: string): T | null => section.querySelector<T>(`[data-role="${role}"]`);
  const loading = q<HTMLElement>('loading');
  const loadText = q<HTMLElement>('loadtext');
  const where = q<HTMLElement>('where');
  const bar = q<HTMLElement>('bar');
  const caps = Array.from(section.querySelectorAll<HTMLElement>('.journey__caption'));
  const cta = q<HTMLElement>('cta');
  if (!wrap || !canvas || !loading || !loadText || !where || !bar || !cta) return;

  // Scroll progress p → camera position and look direction.
  const lOf = (p: number): number => JOURNEY_L * (1 - 2 * smooth((p - 0.04) / 0.68));
  const yawOf = (p: number): number => Math.PI * smooth((p - 0.78) / 0.16);
  const capRanges: [number, number][] = [[0, 0.2], [0.2, 0.36], [0.36, 0.48], [0.48, 0.76], [0.76, 1.01]];

  const progress = (): number => {
    const r = wrap.getBoundingClientRect();
    return clamp01(-r.top / Math.max(1, r.height - window.innerHeight));
  };

  const updateOverlay = (p: number): void => {
    caps.forEach((el, i) => {
      const [a, b] = capRanges[i] ?? [0, 0];
      el.classList.toggle('is-on', p >= a && p < b);
    });
    const l = lOf(p);
    where.textContent = t.where((l > 0 ? '+' : l < 0 ? '−' : '') + formatFixed(Math.abs(l), 2));
    bar.style.transform = `scaleX(${p})`;
    cta.classList.toggle('is-on', p > 0.9);
  };

  if (!webgl2Supported()) {
    loading.textContent = t.noWebgl;
    window.addEventListener('scroll', () => updateOverlay(progress()), { passive: true });
    return;
  }

  let view: RayTracerView | null = null;
  const tables = new FlightTables((done, total) => {
    loadText.textContent = t.loading(String(Math.round((100 * done) / total)));
    loading.hidden = done === total;
  });
  const ensure = (): void => tables.ensure(store.effective.params, store.radialMap(), JOURNEY_L, JOURNEY_STATIONS);

  const render = (): void => {
    const p = progress();
    updateOverlay(p);
    if (!view) return;
    const pair = tables.pairAt(lOf(p));
    if (!pair) return;
    view.setFlight(pair.t1, pair.t2, pair.w, { v: 0, doppler: false });
    view.setView(yawOf(p), 0);
  };

  const init = (): void => {
    try {
      view = new RayTracerView(canvas, { fov: JOURNEY_FOV, maxPixelRatio: 1.5, onFrame: () => render() });
    } catch {
      loading.textContent = t.noWebgl;
      view = null;
      return;
    }
    if (window.innerWidth < 700) view.setBaseScale(0.7);
    ensure();
    render();
    new IntersectionObserver((entries) => {
      if (!view) return;
      if (entries.some((e) => e.isIntersecting)) view.start();
      else view.stop();
    }).observe(wrap);
  };
  store.subscribe(() => { if (view) ensure(); });
  updateOverlay(0);
  new IntersectionObserver((entries, obs) => {
    if (entries.some((e) => e.isIntersecting)) { obs.disconnect(); init(); }
  }, { rootMargin: '1500px 0px' }).observe(wrap);
}

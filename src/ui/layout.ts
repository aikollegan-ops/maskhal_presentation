import Lenis from 'lenis';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { sv } from '../content/sv';
import { createControls } from './controls';
import { fitEquations } from './math';
import { formatFixed, formatNumber } from './format';
import { createBuildSection } from './sections/build';
import { createPathsSection } from './sections/banor';
import { createExoticSection } from './sections/exotic';
import { createFormSection } from './sections/form';
import { createHero } from './sections/hero';
import { createIntroSection } from './sections/intro';
import { createSeeSection } from './sections/see';
import { createSurviveSection } from './sections/overlever';
import { createFlightSection } from './sections/flyg';
import { createTripSection } from './sections/resan';
import { createAboutSection } from './sections/om';
import { CHAPTER_ORDER, type SectionId } from './sections/shared';
import type { Store } from './state';

function invalidMessage(store: Store): { title: string; text: string } | null {
  const { report } = store.current;
  switch (report.failed) {
    case 'flareOut':
      return { title: sv.invalid.flareOut.title, text: sv.invalid.flareOut.text(formatFixed(report.flareOut.dbAtThroat, 3)) };
    case 'bBelowR':
      return { title: sv.invalid.bBelowR.title, text: sv.invalid.bBelowR.text(formatNumber(report.bBelowR.firstFailureR ?? NaN, 3)) };
    case 'asymptoticFlatness':
      return { title: sv.invalid.asymptoticFlatness.title, text: sv.invalid.asymptoticFlatness.text(formatNumber(Math.abs(report.asymptoticFlatness.ratioAtFar), 2)) };
    case null:
      return null;
  }
}

/** Dim a section and explain why when the current wormhole is invalid. */
function attachInvalidOverlay(section: HTMLElement, store: Store): void {
  const body = section.querySelector<HTMLElement>('.band__body');
  const inner = section.querySelector<HTMLElement>('.band__inner');
  if (!body || !inner) return;
  const banner = document.createElement('div');
  banner.className = 'invalid';
  banner.setAttribute('role', 'status');
  banner.hidden = true;
  inner.insertBefore(banner, body);
  const update = (): void => {
    const msg = invalidMessage(store);
    banner.hidden = msg === null;
    body.classList.toggle('is-dimmed', msg !== null);
    if (msg) {
      banner.innerHTML = `<strong>${sv.invalid.banner}: ${msg.title}.</strong> ${msg.text} <span>${sv.invalid.showing}</span>`;
    }
  };
  update();
  store.subscribe(update);
}

function createNav(): HTMLElement {
  const nav = document.createElement('header');
  nav.className = 'nav';
  const items = CHAPTER_ORDER.map((id) => `<li><a href="#${id}" data-nav="${id}">${sv.nav.sections[id]}</a></li>`).join('');
  nav.innerHTML = `
    <div class="nav__inner">
      <a class="nav__brand" href="#top">${sv.site.title}</a>
      <button class="nav__toggle" type="button" aria-expanded="false" aria-controls="nav-list">${sv.nav.menu}</button>
      <nav aria-label="${sv.nav.label}"><ul class="nav__list" id="nav-list">${items}</ul></nav>
    </div>`;
  const toggle = nav.querySelector<HTMLButtonElement>('.nav__toggle');
  toggle?.addEventListener('click', () => {
    const open = nav.classList.toggle('is-open');
    toggle.setAttribute('aria-expanded', String(open));
  });
  nav.addEventListener('click', (e) => {
    if (e.target instanceof HTMLAnchorElement) {
      nav.classList.remove('is-open');
      toggle?.setAttribute('aria-expanded', 'false');
    }
  });
  return nav;
}

function createPanel(store: Store): HTMLElement {
  const wrap = document.createElement('div');
  wrap.className = 'panel';
  wrap.innerHTML = `
    <button class="panel__open" type="button" aria-expanded="false" aria-controls="panel-body">
      <span class="panel__dot" aria-hidden="true"></span><span class="panel__name">${sv.panel.open}</span><span class="panel__status"></span>
    </button>
    <aside class="panel__body" id="panel-body" aria-label="${sv.panel.open}" hidden>
      <div class="panel__head"><h2>${sv.panel.open}</h2><button class="panel__close" type="button">${sv.panel.close}</button></div>
      <div class="panel__controls"></div>
    </aside>`;
  const open = wrap.querySelector<HTMLButtonElement>('.panel__open');
  const bodyEl = wrap.querySelector<HTMLElement>('.panel__body');
  const closeBtn = wrap.querySelector<HTMLButtonElement>('.panel__close');
  const controls = wrap.querySelector<HTMLElement>('.panel__controls');
  const status = wrap.querySelector<HTMLElement>('.panel__status');
  if (!open || !bodyEl || !closeBtn || !controls || !status) throw new Error('panel');
  createControls(store, controls, 'panel');
  const setOpen = (v: boolean): void => {
    bodyEl.hidden = !v;
    open.setAttribute('aria-expanded', String(v));
    if (!v) open.focus();
  };
  open.addEventListener('click', () => setOpen(Boolean(bodyEl.hidden)));
  closeBtn.addEventListener('click', () => setOpen(false));
  wrap.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !bodyEl.hidden) setOpen(false);
  });
  const update = (): void => {
    wrap.classList.toggle('is-invalid', !store.valid);
    status.textContent = store.valid ? sv.panel.valid : sv.panel.invalid;
  };
  update();
  store.subscribe(update);
  return wrap;
}

function setupMotion(root: HTMLElement): Lenis | null {
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  gsap.registerPlugin(ScrollTrigger);
  let lenis: Lenis | null = null;

  if (!reduced) {
    lenis = new Lenis({ anchors: { offset: -64 } });
    lenis.on('scroll', ScrollTrigger.update);
    const l = lenis;
    gsap.ticker.add((t) => l.raf(t * 1000));
    gsap.ticker.lagSmoothing(0);

    gsap.utils.toArray<HTMLElement>('.reveal', root).forEach((el) => {
      gsap.fromTo(el, { opacity: 0, y: 36 }, {
        opacity: 1, y: 0, duration: 1, ease: 'power3.out',
        scrollTrigger: { trigger: el, start: 'top 88%', once: true },
      });
    });
    gsap.utils.toArray<HTMLElement>('.chapter__num', root).forEach((el) => {
      gsap.fromTo(el, { yPercent: 25 }, {
        yPercent: -25, ease: 'none',
        scrollTrigger: { trigger: el.closest('.band'), start: 'top bottom', end: 'bottom top', scrub: true },
      });
    });
    gsap.to('.hero__inner', {
      yPercent: -18, opacity: 0.0, ease: 'none',
      scrollTrigger: { trigger: '.hero', start: 'top top', end: 'bottom 20%', scrub: true },
    });
  }

  // Highlight the current section in the navigation.
  const links = new Map<string, HTMLElement>();
  document.querySelectorAll<HTMLElement>('[data-nav]').forEach((a) => links.set(a.dataset.nav ?? '', a));
  const io = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        for (const [id, a] of links) {
          if (id === e.target.id) a.setAttribute('aria-current', 'true');
          else a.removeAttribute('aria-current');
        }
      }
    },
    { rootMargin: '-45% 0px -50% 0px' },
  );
  CHAPTER_ORDER.forEach((id) => {
    const el = document.getElementById(id);
    if (el) io.observe(el);
  });  return lenis;
}

/**
 * Presenter mode: PageDown / PageUp (what a presentation clicker sends) step through the page's
 * stops: the hero, each step of the introduction, five places in the journey, then each chapter.
 */
function setupPresenterKeys(root: HTMLElement, lenis: Lenis | null): void {
  const stops = (): number[] => {
    const y = window.scrollY;
    const out: number[] = [0];
    const nav = 64;
    root.querySelectorAll<HTMLElement>('.story__step').forEach((el) => {
      const r = el.getBoundingClientRect();
      out.push(y + r.top + r.height / 2 - window.innerHeight * 0.55 + 1);
    });
    const j = root.querySelector<HTMLElement>('.journey');
    if (j) {
      const r = j.getBoundingClientRect();
      const span = r.height - window.innerHeight;
      for (const f of [0, 0.27, 0.43, 0.62, 0.96]) out.push(y + r.top + f * span);
    }
    CHAPTER_ORDER.forEach((id) => {
      if (id === 'intro') return;
      const el = document.getElementById(id);
      if (el) out.push(y + el.getBoundingClientRect().top - nav);
    });
    return out.sort((a, b) => a - b);
  };
  window.addEventListener('keydown', (e) => {
    if (e.key !== 'PageDown' && e.key !== 'PageUp') return;
    const tgt = e.target as HTMLElement | null;
    if (tgt && (tgt.tagName === 'INPUT' || tgt.tagName === 'TEXTAREA' || tgt.isContentEditable)) return;
    e.preventDefault();
    const y = window.scrollY;
    const list = stops();
    const next = e.key === 'PageDown' ? list.find((v) => v > y + 8) : [...list].reverse().find((v) => v < y - 8);
    if (next === undefined) return;
    if (lenis) lenis.scrollTo(next, { duration: 1.4 });
    else window.scrollTo({ top: next });
  });
}

export function buildApp(root: HTMLElement, store: Store): void {
  const nav = createNav();
  const hero = createHero(store);
  const sections: Record<SectionId, HTMLElement> = {
    intro: createIntroSection(store),
    bygg: createBuildSection(store),
    exotisk: createExoticSection(store),
    form: createFormSection(store),
    banor: createPathsSection(store),
    se: createSeeSection(store),
    resan: createTripSection(store),
    overlever: createSurviveSection(store),
    flyg: createFlightSection(store),
    om: createAboutSection(),
  };
  for (const id of CHAPTER_ORDER) {
    if (id !== 'bygg' && id !== 'intro' && id !== 'om') attachInvalidOverlay(sections[id], store);
  }
  const panel = createPanel(store);
  document.body.prepend(nav);
  root.replaceChildren(hero, ...CHAPTER_ORDER.map((id) => sections[id]));
  document.body.append(panel);

  // The floating panel is redundant while the builder is on screen, and out of place in the
  // introduction's story (which is about the background, not the visitor's wormhole).
  const hideFor = new Set<Element>();
  new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        if (e.isIntersecting) hideFor.add(e.target); else hideFor.delete(e.target);
      }
      panel.classList.toggle('is-hidden', hideFor.size > 0);
    },
    { threshold: 0.12 },
  ).observe(sections.bygg);
  for (const story of sections.intro.querySelectorAll('.story, .journey')) {
    new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.isIntersecting) hideFor.add(e.target); else hideFor.delete(e.target);
        }
        panel.classList.toggle('is-hidden', hideFor.size > 0);
      },
      { threshold: 0 },
    ).observe(story);
  }

  const refit = fitEquations(root);
  setupMath(root, nav, refit);
  const lenis = setupMotion(root);
  setupPresenterKeys(root, lenis);
}

/**
 * The math in Edvin's report (intro, metric, b and Φ, the stress–energy at the throat) is always
 * shown. The simulation's advanced math (geodesics, ray tracing, embedding integrals, traveler,
 * aberration) is hidden by default; one switch in the navigation shows it everywhere, and each
 * hidden block also gets a small button.
 */
function setupMath(root: HTMLElement, nav: HTMLElement, refit: () => void): void {
  root.querySelectorAll<HTMLElement>('.card--eq').forEach((el) => {
    if (!el.closest('#bygg, #exotisk')) el.classList.add('math-only');
  });
  const buttons: HTMLButtonElement[] = [];
  const make = (cls: string): HTMLButtonElement => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = cls;
    b.textContent = sv.intro.showMath;
    b.setAttribute('aria-pressed', 'false');
    b.addEventListener('click', () => set(!document.body.classList.contains('math-on')));
    buttons.push(b);
    return b;
  };
  const set = (on: boolean): void => {
    document.body.classList.toggle('math-on', on);
    for (const b of buttons) {
      b.setAttribute('aria-pressed', String(on));
      b.textContent = on ? sv.mathToggle.hide : sv.mathToggle.show;
    }
    ScrollTrigger.refresh();
    refit();
  };
  nav.querySelector('.nav__inner')?.append(make('nav__math'));
  root.querySelectorAll<HTMLElement>('.math-only').forEach((el) => el.before(make('math-peek')));
  set(false);
}

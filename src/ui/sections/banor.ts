/** Section 05: Banor genom maskhålet. Geodesics on the embedding surface and in a 2D diagram (brief §2.2.5). */
import { sv } from '../../content/sv';
import {
  FAN_COUNT, fanAngles, minRadius, traceRay, zOfR,
  type GeodesicResult, type Outcome, type Particle, type Side,
} from '../../physics';
import type { EmbeddingView } from '../../render/embeddingView';
import { loadEmbeddingView } from '../../render/loadView';
import { buildSurfaceData } from '../../render/surfaceData';
import type { Polyline } from '../../render/thickLines';
import { makeSlider } from '../controls';
import { formatFixed, formatLengthMeters, formatNumber, formatWithUnit } from '../format';
import { tex } from '../math';
import { OUTCOME_COLOR, hexToRgb } from '../outcomeColors';
import { drawDiagram, type DiagramRay } from '../pathDiagram';
import type { Store } from '../state';
import { makeButton, makeSeg } from '../widgets';
import { createBand, readMoreLink } from './shared';

const DEG = Math.PI / 180;
const MAX_POINTS = 700;
const EQS = [
  String.raw`\frac{dl}{d\lambda}=p,\qquad \frac{d\varphi}{d\lambda}=\frac{L}{r^{2}}`,
  String.raw`\frac{dp}{d\lambda}=-E^{2}e^{-2\Phi}\,\Phi'(r)\,\frac{dr}{dl}+\frac{L^{2}}{r^{3}}\,\frac{dr}{dl}`,
  String.raw`p^{2}=E^{2}e^{-2\Phi}-\frac{L^{2}}{r^{2}}-\kappa`,
];

type Kind = 'light' | 'massive';
type Mode = 'single' | 'fan';

interface Traced {
  readonly angle: number;
  readonly result: GeodesicResult;
  /** Decimated path: indices into the original path arrays. */
  readonly l: number[];
  readonly r: number[];
  readonly phi: number[];
}

/** Keep at most `max` samples (always first and last), spread evenly over the sample index. */
export function decimate<T>(a: readonly T[], max: number): T[] {
  if (a.length <= max) return [...a];
  const out: T[] = [];
  for (let k = 0; k < max; k++) out.push(a[Math.round((k * (a.length - 1)) / (max - 1))] as T);
  return out;
}

function pick(idx: number[], a: readonly number[]): number[] {
  return idx.map((i) => a[i] as number);
}

export function createPathsSection(store: Store): HTMLElement {
  const { section, body } = createBand('banor');
  body.innerHTML = `
    <p class="lede reveal">${sv.paths.intro}</p>
    <div class="paths">
      <div class="card paths__controls reveal">
        <h3 class="card__title">${sv.paths.controls}</h3>
        <div class="paths__fields" data-role="fields"></div>
        <div class="paths__buttons" data-role="buttons"></div>
      </div>
      <div class="paths__views">
        <figure class="figure reveal">
          <figcaption>${sv.paths.view3d}</figcaption>
          <div class="view__host view__host--paths" data-role="view"></div>
          <p class="view__loading" data-role="loading">${sv.form.loading}</p>
          <p class="note" data-role="cap3d"></p>
        </figure>
        <figure class="figure reveal">
          <figcaption>${sv.paths.view2d}</figcaption>
          <canvas class="diagram" data-role="diagram" role="img" aria-label="${sv.paths.diagramAria}"></canvas>
          <p class="note">${sv.paths.diagramCaption}</p>
        </figure>
      </div>
    </div>
    <div class="paths__after">
      <div class="card reveal" aria-live="polite">
        <h3 class="card__title">${sv.paths.results}</h3>
        <div data-role="results"></div>
      </div>
      <div class="card card--eq reveal">
        <h3 class="card__title">${sv.paths.eqTitle}</h3>
        <div class="eqs">${EQS.map((e) => `<div class="eq">${tex(e)}</div>`).join('')}</div>
        <p class="note">${sv.paths.eqNote}</p>
        <p>${readMoreLink()}</p>
      </div>
    </div>`;
  const q = <T extends HTMLElement>(role: string): T => {
    const el = body.querySelector<T>(`[data-role="${role}"]`);
    if (!el) throw new Error(`missing ${role}`);
    return el;
  };
  const fields = q('fields');
  const buttons = q('buttons');
  const host = q('view');
  const loading = q('loading');
  const cap3d = q('cap3d');
  const diagram = q<HTMLCanvasElement>('diagram');
  const results = q('results');

  const local = { kind: 'light' as Kind, v: 0.5, side: 1 as Side, distance: 6, angle: 0, spread: 20, mode: 'fan' as Mode };
  let traced: Traced[] = [];
  let progress = 1;
  let anim: { start: number; dur: number } | null = null;
  let view: EmbeddingView | null = null;
  let rafId = 0;
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---------- Controls ----------
  const kindSeg = makeSeg<Kind>(sv.paths.kind, [
    { value: 'light', label: sv.paths.light }, { value: 'massive', label: sv.paths.particle },
  ], (v) => { local.kind = v; refresh(); });
  const speedCtl = makeSlider({
    label: sv.paths.speed, min: 0.05, max: 0.99, step: 0.01, decimals: 2,
    get: () => local.v, set: (v) => { local.v = v; refresh(); },
  });
  const sideSeg = makeSeg<'A' | 'B'>(sv.paths.side, [
    { value: 'A', label: sv.paths.sideA }, { value: 'B', label: sv.paths.sideB },
  ], (v) => { local.side = v === 'A' ? 1 : -1; refresh(); });
  const distCtl = makeSlider({
    label: sv.paths.distance, min: 0.5, max: 20, step: 0.5, decimals: 1,
    get: () => local.distance, set: (v) => { local.distance = v; refresh(); },
    show: (v) => (store.state.unit === 'si' ? `${formatFixed(v, 1)} r₀ = ${formatLengthMeters(v * store.state.r0SI)}` : `${formatFixed(v, 1)} r₀`),
  });
  const angleCtl = makeSlider({
    label: sv.paths.angle, min: 0, max: 90, step: 0.1, decimals: 1,
    get: () => local.angle, set: (v) => { local.angle = v; refresh(); },
    show: (v) => `${formatFixed(v, 1)}°`,
  });
  const spreadCtl = makeSlider({
    label: sv.paths.spread, min: 1, max: 45, step: 0.5, decimals: 1,
    get: () => local.spread, set: (v) => { local.spread = v; refresh(); },
    show: (v) => `${formatFixed(v, 1)}°`,
  });
  const hint = document.createElement('p');
  hint.className = 'ctl__hint';
  hint.textContent = sv.paths.angleHint;
  const speedBox = speedCtl.el;
  fields.append(kindSeg.el, speedBox, sideSeg.el, distCtl.el, angleCtl.el, hint, spreadCtl.el);
  const btnOne = makeButton(sv.paths.shootOne, () => { local.mode = 'single'; refresh(); play(); }, 'primary');
  const btnFan = makeButton(sv.paths.shootFan, () => { local.mode = 'fan'; refresh(); play(); }, 'primary');
  const btnReplay = makeButton(sv.paths.replay, () => play());
  buttons.append(btnOne, btnFan, btnReplay);

  // ---------- Computation ----------
  function particle(): Particle {
    return local.kind === 'light' ? { kind: 'light' } : { kind: 'massive', v: local.v };
  }

  function compute(): void {
    const w = store.effective.wormhole;
    const map = store.radialMap();
    const angles = local.mode === 'fan'
      ? fanAngles(local.angle * DEG, local.spread * DEG, FAN_COUNT)
      : [local.angle * DEG];
    traced = angles.map((angle) => {
      const result = traceRay(w, map, { side: local.side, distance: local.distance, angle, particle: particle() });
      const idx = decimate(result.path.l.map((_, i) => i), MAX_POINTS);
      return { angle, result, l: pick(idx, result.path.l), r: pick(idx, result.path.r), phi: pick(idx, result.path.phi) };
    });
  }

  function pathLines(extentR: number): Polyline[] {
    const map = store.radialMap();
    return traced.map((t) => {
      const pts: number[] = [];
      for (let i = 0; i < t.l.length; i++) {
        const r = t.r[i] as number;
        const side = (t.l[i] as number) < 0 ? -1 : 1;
        const z = r <= extentR ? side * zOfR(map, r) : NaN;
        const phi = t.phi[i] as number;
        if (Number.isFinite(z)) pts.push(r * Math.cos(phi), z, r * Math.sin(phi));
        else pts.push(NaN, NaN, NaN);
      }
      return { points: pts, color: hexToRgb(OUTCOME_COLOR[t.result.outcome]) };
    });
  }

  function surfaceExtent(): number {
    const start = traced[0]?.r[0] ?? Math.hypot(1, local.distance);
    return Math.min(40, Math.max(4, 1.25 * start));
  }

  function refreshViews(): void {
    const ext = surfaceExtent();
    const limit = store.effective.report.embeddingLimitR;
    if (view) {
      const data = buildSurfaceData(store.effective.wormhole, store.radialMap(), ext, limit, 110);
      view.setSurface(data, { palette: 'sides', scale: 'log', decades: 4 }, { opacity: 0.5 });
      view.setPaths(pathLines(data.rEnd));
      view.setPathProgress(progress);
      cap3d.textContent = sv.paths.view3dCaption(formatNumber(data.rEnd, 3));
    }
    drawAll();
  }

  function drawAll(): void {
    const rays: DiagramRay[] = traced.map((t, i) => ({
      l: t.l, phi: t.phi, color: OUTCOME_COLOR[t.result.outcome],
      emphasis: local.mode === 'single' || i === (traced.length - 1) / 2,
    }));
    drawDiagram(diagram, { rays, progress, startL: local.side * local.distance });
  }

  // ---------- Readouts ----------
  const sideName = (s: number): string => (s > 0 ? sv.paths.sideA : sv.paths.sideB);
  const outcomeLabel = (o: Outcome): string => sv.paths[o];

  function renderResults(): void {
    const { unit, r0SI } = store.state;
    const len = (x: number): string => (unit === 'geo' ? formatWithUnit(x, 'r₀', 3) : formatLengthMeters(x * r0SI));
    const item = (dt: string, dd: string, cls = ''): string => `<div class="readout ${cls}"><dt>${dt}</dt><dd>${dd}</dd></div>`;
    const first = traced[0];
    if (!first) return;
    let html = '';
    if (local.mode === 'single') {
      const r = first.result;
      const sub = r.outcome === 'through' ? sv.paths.throughTo(sideName(r.endSide))
        : r.outcome === 'back' ? sv.paths.backTo(sideName(r.endSide)) : sv.paths.orbitingNote;
      html += `<div class="outcome outcome--${r.outcome}"><span class="outcome__dot"></span><div><strong>${outcomeLabel(r.outcome)}</strong><span>${sub}</span></div></div>`;
      html += `<dl class="readouts readouts--grid">${item(sv.paths.minRadius, len(minRadius(r)))}${item(sv.paths.drift, formatNumber(r.maxDrift, 2))}</dl>`;
    } else {
      const count: Record<Outcome, number> = { through: 0, back: 0, orbiting: 0 };
      for (const t of traced) count[t.result.outcome]++;
      html += `<p class="outcome-line">${sv.paths.fanSummary(count.through, count.back, count.orbiting, traced.length)}</p>`;
      html += `<ul class="raychips" aria-label="${sv.paths.modeFan}">${traced.map((t) => {
        const deg = formatFixed(t.angle / DEG, 1);
        return `<li style="--c:${OUTCOME_COLOR[t.result.outcome]}" title="θ = ${deg}°: ${outcomeLabel(t.result.outcome)}"><span class="visually-hidden">θ = ${deg}°: ${outcomeLabel(t.result.outcome)}</span></li>`;
      }).join('')}</ul>`;
      const edges: [number, number][] = [];
      for (let i = 0; i + 1 < traced.length; i++) {
        const a = traced[i] as Traced;
        const b = traced[i + 1] as Traced;
        const oa = a.result.outcome;
        const ob = b.result.outcome;
        if (oa !== ob && oa !== 'orbiting' && ob !== 'orbiting') edges.push([a.angle / DEG, b.angle / DEG]);
      }
      const e = edges.find(([a, b]) => a >= 0 && b >= 0) ?? edges[0];
      if (e) html += `<p class="note">${sv.paths.fanBracket(`${formatFixed(e[0], 1)}°`, `${formatFixed(e[1], 1)}°`)}</p>`;
      const minR = Math.min(...traced.map((t) => minRadius(t.result)));
      html += `<dl class="readouts readouts--grid">${item(sv.paths.minRadius, len(minR))}${item(sv.paths.drift, formatNumber(Math.max(...traced.map((t) => t.result.maxDrift)), 2))}</dl>`;
    }
    if (local.kind === 'massive' && store.effective.params.redshift.A === 0) html += `<p class="note">${sv.paths.staticNote}</p>`;
    html += `<ul class="legend-inline">${(['through', 'back', 'orbiting'] as const).map((o) => `<li><i style="background:${OUTCOME_COLOR[o]}"></i>${o === 'through' ? sv.paths.legendThrough : o === 'back' ? sv.paths.legendBack : sv.paths.legendOrbit}</li>`).join('')}</ul>`;
    results.innerHTML = html;
  }

  function syncControls(): void {
    kindSeg.sync(local.kind);
    sideSeg.sync(local.side > 0 ? 'A' : 'B');
    speedBox.hidden = local.kind !== 'massive';
    spreadCtl.el.hidden = local.mode !== 'fan';
    for (const c of [speedCtl, distCtl, angleCtl, spreadCtl]) c.sync();
    btnOne.setAttribute('aria-pressed', String(local.mode === 'single'));
    btnFan.setAttribute('aria-pressed', String(local.mode === 'fan'));
  }

  function refresh(): void {
    compute();
    syncControls();
    renderResults();
    refreshViews();
  }

  // ---------- Animation ----------
  function setProgress(p: number): void {
    progress = p;
    view?.setPathProgress(p);
    drawAll();
  }

  function play(): void {
    cancelAnimationFrame(rafId);
    if (reduced) { setProgress(1); return; }
    anim = { start: performance.now(), dur: local.mode === 'fan' ? 2400 : 1800 };
    setProgress(0);
    const step = (now: number): void => {
      if (!anim) return;
      const t = Math.min(1, (now - anim.start) / anim.dur);
      setProgress(1 - Math.pow(1 - t, 2));
      if (t < 1) rafId = requestAnimationFrame(step);
      else anim = null;
    };
    rafId = requestAnimationFrame(step);
  }

  refresh();
  let lastEff = store.effective;
  store.subscribe(() => {
    if (store.effective !== lastEff) { lastEff = store.effective; refresh(); return; }
    // Unit or throat-size changes only affect how numbers are written.
    syncControls();
    renderResults();
  });
  new ResizeObserver(() => drawAll()).observe(diagram);

  // 3D view: created when the section is near the screen.
  const init = (): void => {
    void loadEmbeddingView()
      .then((m) => {
        try {
          view = new m.EmbeddingView(host, {
            sideA: sv.form.sideA, sideB: sv.form.sideB, throat: sv.form.throat,
            zoomIn: sv.form.zoomIn, zoomOut: sv.form.zoomOut, reset: sv.form.reset,
            aria: sv.form.viewAria, hint: sv.form.viewHint,
          }, { autoRotate: false });
        } catch {
          loading.textContent = sv.paths.noWebgl;
          return;
        }
        loading.hidden = true;
        refreshViews();
      })
      .catch(() => { loading.textContent = sv.paths.noWebgl; });
  };
  new IntersectionObserver((entries, obs) => {
    if (entries.some((e) => e.isIntersecting)) { obs.disconnect(); init(); }
  }, { rootMargin: '900px 0px' }).observe(section);
  // First time on screen: shoot the fan once.
  new IntersectionObserver((entries, obs) => {
    if (!entries.some((e) => e.isIntersecting)) return;
    obs.disconnect();
    play();
  }, { threshold: 0.35 }).observe(body.querySelector('.paths') as Element);
  return section;
}

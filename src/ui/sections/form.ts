/** Section 04: Maskhålets form. 3D embedding surface coloured by |ρ + p_r| (brief §2.2.4). */
import { sv } from '../../content/sv';
import { R0, necRadial, pressureToSI } from '../../physics';
import { DEFAULT_DECADES, rampCss, type ScaleMode } from '../../render/colorScale';
import type { EmbeddingView } from '../../render/embeddingView';
import { loadEmbeddingView } from '../../render/loadView';
import { buildSurfaceData, type SurfaceData } from '../../render/surfaceData';
import { formatFixed, formatLengthMeters, formatNumber, formatWithUnit } from '../format';
import { tex } from '../math';
import { makeSlider } from '../controls';
import type { Store } from '../state';
import { makeButton, makeSeg } from '../widgets';
import { createBand, readMoreLink } from './shared';

const EXTENT_MIN = 2;
const EXTENT_MAX = 20;
const RINGS = 160;

const EQS = [
  String.raw`ds^{2}\Big|_{t=\text{konst},\,\theta=\pi/2}=\frac{dr^{2}}{1-b(r)/r}+r^{2}\,d\varphi^{2}`,
  String.raw`ds^{2}=dz^{2}+dr^{2}+r^{2}\,d\varphi^{2}\quad\text{(med } z=z(r)\text{)}`,
  String.raw`\frac{dz}{dr}=\pm\left(\frac{r}{b(r)}-1\right)^{-1/2},\qquad z(r)=\pm\int_{r_0}^{r}\frac{dr'}{\sqrt{r'/b(r')-1}}`,
  String.raw`\left.\frac{d^{2}r}{dz^{2}}\right|_{r_0}=\frac{1-b'(r_0)}{2\,r_0}>0`,
];

/** First r where ρ + p_r is non-negative after being negative at the throat, for the explanatory sentence. */
export function necSummary(nec: ArrayLike<number>, r: ArrayLike<number>): { kind: 'all' } | { kind: 'until'; r: number } | { kind: 'partial' } {
  const n = nec.length;
  let firstNonNeg = -1;
  for (let i = 0; i < n; i++) if ((nec[i] as number) >= 0) { firstNonNeg = i; break; }
  if (firstNonNeg === -1) return { kind: 'all' };
  for (let i = firstNonNeg; i < n; i++) if ((nec[i] as number) < 0) return { kind: 'partial' };
  if (firstNonNeg === 0) return { kind: 'partial' };
  return { kind: 'until', r: ((r[firstNonNeg - 1] as number) + (r[firstNonNeg] as number)) / 2 };
}

export function createFormSection(store: Store): HTMLElement {
  const { section, body } = createBand('form');
  body.innerHTML = `
    <p class="lede reveal">${sv.form.intro}</p>
    <div class="formview reveal">
      <div class="view__host" data-role="view"></div>
      <p class="view__loading" data-role="loading">${sv.form.loading}</p>
      <div class="legend" data-role="legend"></div>
    </div>
    <div class="formbar reveal" data-role="bar"></div>
    <p class="note note--accent" data-role="limited" hidden></p>
    <div class="formgrid">
      <div class="card reveal">
        <h3 class="card__title">${sv.form.readouts}</h3>
        <dl class="readouts readouts--grid" data-role="readouts"></dl>
        <p class="note" data-role="nec"></p>
        <p class="note">${sv.form.colorNote}</p>
      </div>
      <div class="card card--eq reveal">
        <h3 class="card__title">${sv.form.equationsTitle}</h3>
        <div class="eqs" data-role="eqs"></div>
        <p class="note">${sv.form.eqNote}</p>
        <p>${readMoreLink()}</p>
      </div>
    </div>`;
  const q = <T extends HTMLElement>(role: string): T => {
    const el = body.querySelector<T>(`[data-role="${role}"]`);
    if (!el) throw new Error(`missing ${role}`);
    return el;
  };
  const host = q('view');
  const loading = q('loading');
  const legend = q('legend');
  const bar = q('bar');
  const limited = q('limited');
  const readouts = q('readouts');
  const necNote = q('nec');
  q('eqs').innerHTML = EQS.map((e, i) => `<p class="eqstep">${sv.form.eqSteps[i] ?? ''}</p><div class="eq">${tex(e)}</div>`).join('');

  const local = { extent: 6, scale: 'log' as ScaleMode };
  let view: EmbeddingView | null = null;
  let failed = false;
  let revealPending = false;
  let revealed = false;

  // Controls
  const extentCtl = makeSlider({
    label: sv.form.extentLabel, min: EXTENT_MIN, max: EXTENT_MAX, step: 0.5, decimals: 1,
    get: () => local.extent,
    set: (v) => { local.extent = v; update(); extentCtl.sync(); },
    show: (v) => (store.state.unit === 'si' ? `${formatFixed(v, 1)} r₀ = ${formatLengthMeters(v * store.state.r0SI)}` : `${formatFixed(v, 1)} r₀`),
  });
  const scaleSeg = makeSeg<ScaleMode>(sv.form.scaleLabel, [
    { value: 'log', label: sv.form.scaleLog }, { value: 'linear', label: sv.form.scaleLinear },
  ], (v) => { local.scale = v; update(); });
  const replay = makeButton(sv.form.replay, () => view?.playReveal());
  bar.append(extentCtl.el, scaleSeg.el, replay);

  const surface = (): SurfaceData =>
    buildSurfaceData(store.effective.wormhole, store.radialMap(), local.extent, store.effective.report.embeddingLimitR, RINGS);

  function renderLegend(data: SurfaceData): void {
    const { unit, r0SI } = store.state;
    const conv = (v: number): number => (unit === 'si' ? pressureToSI(v, r0SI) : v);
    const ticks: number[] = [];
    if (local.scale === 'log') for (let k = DEFAULT_DECADES; k >= 0; k--) ticks.push(data.maxValue * 10 ** -k);
    else for (let k = 0; k <= 4; k++) ticks.push((data.maxValue * k) / 4);
    const title = unit === 'si' ? `${sv.form.legendTitle}c² (Pa)` : `${sv.form.legendTitle} (r₀⁻², G = c = 1)`;
    legend.innerHTML = `
      <div class="legend__title">${title}</div>
      <div class="legend__bar" style="background:${rampCss('to right')}"></div>
      <div class="legend__ticks">${ticks.map((t) => `<span>${formatNumber(conv(t), 2)}</span>`).join('')}</div>
      <div class="legend__note">${local.scale === 'log' ? sv.form.legendLog(DEFAULT_DECADES) : sv.form.legendLinear}</div>`;
  }

  function renderReadouts(data: SurfaceData): void {
    const { unit, r0SI } = store.state;
    const w = store.effective.wormhole;
    const geo = unit === 'geo';
    const len = (x: number): string => (geo ? formatWithUnit(x, 'r₀', 3) : formatLengthMeters(x * r0SI));
    const kappa = (1 - w.db(R0)) / (2 * R0);
    const val = (x: number): string => (geo ? formatWithUnit(x, 'r₀⁻²', 3) : formatWithUnit(pressureToSI(x, r0SI), 'Pa', 3));
    const item = (dt: string, dd: string): string => `<div class="readout"><dt>${dt}</dt><dd>${dd}</dd></div>`;
    readouts.innerHTML = [
      item(sv.form.circumference, len(2 * Math.PI * R0)),
      item(sv.form.shown, len(data.rEnd)),
      item(sv.form.heightGap, len(2 * data.zEnd)),
      item(sv.form.curvature, geo ? formatWithUnit(kappa, 'r₀⁻¹', 3) : formatWithUnit(kappa / r0SI, 'm⁻¹', 3)),
      item(sv.form.necThroat, val(Math.abs(necRadial(w, R0)))),
    ].join('');
    const s = necSummary(data.nec, data.r);
    necNote.textContent = s.kind === 'all' ? sv.form.necAll : s.kind === 'until' ? sv.form.necUntil(formatNumber(s.r, 3)) : sv.form.necPartial;
    limited.hidden = !data.limited;
    if (data.limited) limited.textContent = sv.form.limited(formatNumber(data.rEnd, 3));
  }

  let lastKey: { eff: unknown; extent: number; scale: ScaleMode; view: unknown } | null = null;
  function update(): void {
    // Geometry only needs rebuilding when the wormhole, the extent, the colour scale or the view changes.
    const unchanged = lastKey !== null && lastKey.eff === store.effective && lastKey.extent === local.extent
      && lastKey.scale === local.scale && lastKey.view === view;
    const data = surface();
    renderLegend(data);
    renderReadouts(data);
    extentCtl.sync();
    scaleSeg.sync(local.scale);
    if (!unchanged) view?.setSurface(data, { palette: 'nec', scale: local.scale, decades: DEFAULT_DECADES });
    lastKey = { eff: store.effective, extent: local.extent, scale: local.scale, view };
  }

  update();
  store.subscribe(update);

  // Create the 3D view when the section is near the screen; play the grow-in once when it is visible.
  const init = (): void => {
    void loadEmbeddingView()
      .then((m) => {
        try {
          view = new m.EmbeddingView(host, {
            sideA: sv.form.sideA, sideB: sv.form.sideB, throat: sv.form.throat,
            zoomIn: sv.form.zoomIn, zoomOut: sv.form.zoomOut, reset: sv.form.reset,
            aria: sv.form.viewAria, hint: sv.form.viewHint,
          }, { autoRotate: true });
        } catch {
          failed = true;
          loading.textContent = sv.form.noWebgl;
          return;
        }
        loading.hidden = true;
        update();
        if (revealPending && !revealed) { revealed = true; view.playReveal(); }
      })
      .catch(() => { failed = true; loading.textContent = sv.form.noWebgl; });
  };
  new IntersectionObserver((entries, obs) => {
    if (entries.some((e) => e.isIntersecting)) { obs.disconnect(); init(); }
  }, { rootMargin: '900px 0px' }).observe(section);
  new IntersectionObserver((entries, obs) => {
    if (!entries.some((e) => e.isIntersecting)) return;
    obs.disconnect();
    revealPending = true;
    if (view && !revealed) { revealed = true; view.playReveal(); }
    else if (failed) revealed = true;
  }, { threshold: 0.3 }).observe(host);
  return section;
}

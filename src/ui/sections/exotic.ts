import { sv } from '../../content/sv';
import {
  PARAM_RANGES, R0, densityToSI, exoticMatterIntegral, lateralPressure, massToSI, necAtThroat,
  necRadial, pressureToSI, radialPressure, rAtL, rho, tension, type Wormhole,
} from '../../physics';
import { formatFixed, formatNumber, formatLengthMeters, formatWithUnit } from '../format';
import { tex } from '../math';
import { Plot, type PlotShade } from '../plot';
import type { ExoticAxis, Store, UnitMode } from '../state';
import { createExoticBalance } from '../exoticBalance';
import { createBand } from './shared';

const PLOT_EXTENT = 6;
const POINTS = 361;

const EQ_GEO = [
  String.raw`\rho=\frac{b'}{8\pi r^{2}}`,
  String.raw`p_r=-\tau=\frac{1}{8\pi}\left[-\frac{b}{r^{3}}+\frac{2\,(1-b/r)\,\Phi'}{r}\right]`,
  String.raw`p_t=\frac{1}{8\pi}\left[(1-\tfrac{b}{r})\left(\Phi''+\Phi'^{2}+\tfrac{\Phi'}{r}\right)-\frac{b'r-b}{2r^{2}}\left(\Phi'+\tfrac1r\right)\right]`,
  String.raw`\rho+p_r=\frac{1}{8\pi}\left[\frac{b'r-b}{r^{3}}+\frac{2\,(1-b/r)\,\Phi'}{r}\right]`,
];
const EQ_SI = [
  String.raw`\rho=\frac{c^{2}}{8\pi G}\,\frac{b'}{r^{2}}`,
  String.raw`p_r=-\tau=\frac{c^{4}}{8\pi G}\left[-\frac{b}{r^{3}}+\frac{2\,(1-b/r)\,\Phi'}{r}\right]`,
  String.raw`p_t=\frac{c^{4}}{8\pi G}\left[(1-\tfrac{b}{r})\left(\Phi''+\Phi'^{2}+\tfrac{\Phi'}{r}\right)-\frac{b'r-b}{2r^{2}}\left(\Phi'+\tfrac1r\right)\right]`,
  String.raw`(\rho+p_r)\,c^{2}=\frac{c^{4}}{8\pi G}\left[\frac{b'r-b}{r^{3}}+\frac{2\,(1-b/r)\,\Phi'}{r}\right]`,
];

/** Intervals of x where y < 0, for shading the region where the NEC is violated. */
export function negativeIntervals(x: ArrayLike<number>, y: ArrayLike<number>): [number, number][] {
  const out: [number, number][] = [];
  let start: number | null = null;
  for (let i = 0; i < x.length; i++) {
    const neg = (y[i] ?? 0) < 0;
    if (neg && start === null) start = i === 0 ? (x[0] ?? 0) : ((x[i - 1] ?? 0) + (x[i] ?? 0)) / 2;
    if (!neg && start !== null) {
      out.push([start, ((x[i - 1] ?? 0) + (x[i] ?? 0)) / 2]);
      start = null;
    }
  }
  if (start !== null) out.push([start, x[x.length - 1] ?? start]);
  return out;
}

function throatValues(w: Wormhole, unit: UnitMode, r0: number): { tau: string; rho: string; pt: string; nec: string } {
  const f = (v: number): string =>
    unit === 'si' ? formatWithUnit(pressureToSI(v, r0), 'Pa', 3) : formatWithUnit(v, 'r₀⁻²', 3);
  return { tau: f(tension(w, R0)), rho: f(rho(w, R0)), pt: f(lateralPressure(w, R0)), nec: f(necAtThroat(w)) };
}

export function createExoticSection(store: Store): HTMLElement {
  const { section, body } = createBand('exotisk');
  body.innerHTML = `
    <div class="exotic">
      <div class="exotic__main reveal">
        <div class="seg seg--inline" role="radiogroup" aria-label="${sv.exotic.axisLabel}">
          <span class="seg__label">${sv.exotic.axisLabel}</span>
          <label class="seg__item"><input type="radio" name="exotic-axis" value="r"><span>${sv.exotic.axisR}</span></label>
          <label class="seg__item"><input type="radio" name="exotic-axis" value="l"><span>${sv.exotic.axisL}</span></label>
        </div>
        <div data-role="plot"></div>
        <p class="note" data-role="sides"></p>
      </div>
      <aside class="exotic__side">
        <div class="card reveal">
          <h3 class="card__title">${sv.exotic.readouts}</h3>
          <dl class="readouts" data-role="readouts"></dl>
          <div class="slider" data-role="rslider"></div>
          <p class="note">${sv.exotic.visserNote}</p>
        </div>
      </aside>
    </div>
    <div class="exotic__after">
      <div data-role="balance"></div>
      <div class="card reveal" data-role="perspective"></div>
      <div class="card card--eq reveal">
        <div class="eqs" data-role="eqs"></div>
        <p class="note" data-role="eqnote"></p>
        <p class="note">${sv.exotic.explain}</p>
        <p class="note note--accent" data-role="b3" hidden><strong>${sv.exotic.b3NoteTitle}.</strong> ${sv.checks.b3Positive}</p>
      </div>
    </div>`;
  const q = <T extends HTMLElement>(role: string): T => {
    const el = body.querySelector<T>(`[data-role="${role}"]`);
    if (!el) throw new Error(`missing ${role}`);
    return el;
  };
  q('balance').replaceWith(createExoticBalance(store));
  const plot = new Plot(q('plot'), sv.exotic.plotAria, 360);
  const readouts = q('readouts');
  const perspective = q('perspective');
  const sides = q('sides');
  const eqs = q('eqs');
  const eqnote = q('eqnote');
  const b3 = q('b3');

  // R slider
  const rid = 'exotic-r';
  const rr = PARAM_RANGES.exoticR;
  const rbox = q('rslider');
  rbox.innerHTML = `<div class="slider__head"><label for="${rid}">${sv.exotic.radiusLabel}</label><output for="${rid}"></output></div><input type="range" id="${rid}" min="${rr.min}" max="${rr.max}" step="1">`;
  const rin = rbox.querySelector<HTMLInputElement>('input');
  const rout = rbox.querySelector<HTMLOutputElement>('output');
  if (!rin || !rout) throw new Error('slider');
  rin.addEventListener('input', () => store.set({ exoticR: Number(rin.value) }));

  const axisInputs = body.querySelectorAll<HTMLInputElement>('input[name="exotic-axis"]');
  for (const a of axisInputs) a.addEventListener('change', () => store.set({ exoticAxis: a.value as ExoticAxis }));

  let eqUnit: UnitMode | null = null;
  const update = (): void => {
    const { unit, r0SI, exoticR, exoticAxis } = store.state;
    const w = store.effective.wormhole;
    const toDisp = (v: number): number => (unit === 'si' ? pressureToSI(v, r0SI) : v);

    // Sample points
    const xs = new Float64Array(POINTS);
    const rsAt = new Float64Array(POINTS);
    if (exoticAxis === 'r') {
      for (let i = 0; i < POINTS; i++) {
        xs[i] = R0 + ((PLOT_EXTENT - R0) * i) / (POINTS - 1);
        rsAt[i] = xs[i] ?? R0;
      }
    } else {
      const table = store.geometryTable();
      for (let i = 0; i < POINTS; i++) {
        const l = -PLOT_EXTENT + (2 * PLOT_EXTENT * i) / (POINTS - 1);
        xs[i] = l;
        rsAt[i] = rAtL(table, l);
      }
    }
    const rhoY = Float64Array.from(rsAt, (r) => toDisp(rho(w, r)));
    const prY = Float64Array.from(rsAt, (r) => toDisp(radialPressure(w, r)));
    const ptY = Float64Array.from(rsAt, (r) => toDisp(lateralPressure(w, r)));
    const necY = Float64Array.from(rsAt, (r) => toDisp(necRadial(w, r)));
    const shades: PlotShade[] = negativeIntervals(xs, necY).map(([from, to]) => ({
      from, to, color: 'rgba(200, 90, 70, 0.11)', label: sv.exotic.necBreaks,
    }));
    const si = unit === 'si';
    plot.update({
      series: [
        { label: si ? sv.exotic.legendRhoSi : sv.exotic.legendRho, color: '#e3c48f', x: xs, y: rhoY },
        { label: sv.exotic.legendPr, color: '#7fa8d6', x: xs, y: prY },
        { label: sv.exotic.legendPt, color: '#8fc7b0', x: xs, y: ptY },
        { label: si ? sv.exotic.legendNecSi : sv.exotic.legendNec, color: '#f2f0ea', x: xs, y: necY, width: 2.2, dash: [6, 4] },
      ],
      xLabel: exoticAxis === 'r' ? 'r (i enheter av r₀)' : 'l (i enheter av r₀)',
      yLabel: si ? sv.exotic.ySi : sv.exotic.yGeo,
      xRange: exoticAxis === 'r' ? [R0, PLOT_EXTENT] : [-PLOT_EXTENT, PLOT_EXTENT],
      shades,
      markers: exoticAxis === 'r' ? [{ x: R0, label: 'hals' }] : [{ x: 0, label: 'hals' }],
    });
    sides.textContent = exoticAxis === 'r' ? sv.exotic.bothSidesR : sv.exotic.bothSidesL;
    for (const a of axisInputs) a.checked = a.value === exoticAxis;

    // Readouts
    const t = throatValues(w, unit, r0SI);
    const iGeo = exoticMatterIntegral(w, exoticR);
    const rho0 = rho(w, R0);
    const tauGeo = tension(w, R0);
    const tauSI = pressureToSI(tauGeo, r0SI);
    const extra = (label: string, value: string): string => `<div class="readout__sub">${label}: ${value}</div>`;
    readouts.innerHTML = `
      <div class="readout"><dt>${sv.exotic.throatTension}</dt><dd>${t.tau}</dd></div>
      <div class="readout"><dt>${sv.exotic.throatDensity}</dt><dd>${t.rho}${si ? extra(sv.exotic.massDensity, formatWithUnit(densityToSI(rho0, r0SI), 'kg/m³', 3)) : ''}</dd></div>
      <div class="readout"><dt>${sv.exotic.throatPt}</dt><dd>${t.pt}</dd></div>
      <div class="readout"><dt>${sv.exotic.throatNec}</dt><dd>${t.nec}</dd></div>
      <div class="readout readout--big"><dt>${sv.exotic.exoticAmount} (R = ${formatFixed(exoticR, 0)} r₀)</dt><dd>${si ? formatWithUnit(massToSI(iGeo, r0SI), 'kg', 3) : formatWithUnit(iGeo, sv.exotic.geoUnitLength, 3)}${si ? extra(sv.exotic.exoticAsMass, `I = ${formatWithUnit(iGeo, 'r₀', 3)}`) : ''}</dd></div>`;
    rin.value = String(exoticR);
    rout.textContent = `${formatFixed(exoticR, 0)} r₀`;
    rbox.style.setProperty('--fill', `${((exoticR - rr.min) / (rr.max - rr.min)) * 100}%`);
    rin.style.setProperty('--fill', `${((exoticR - rr.min) / (rr.max - rr.min)) * 100}%`);

    // Perspective (Morris & Thorne 1988, p. 404: ~10^37 dyn/cm^2 = 10^36 Pa at b0 ~ 3 km)
    perspective.innerHTML = `<h3 class="card__title">${sv.exotic.perspectiveTitle}</h3><p>${sv.exotic.perspective(
      formatWithUnit(tauSI, 'Pa', 2), formatNumber(tauSI / 1e36, 2), formatLengthMeters(r0SI))}</p>`;

    if (eqUnit !== unit) {
      eqUnit = unit;
      eqs.innerHTML = (si ? EQ_SI : EQ_GEO).map((e) => `<div class="eq">${tex(e)}</div>`).join('');
      eqnote.textContent = si ? sv.exotic.equationsNoteSi : sv.exotic.equationsNoteGeo;
    }
    const shape = store.effective.params.shape;
    b3.hidden = !(shape.family === 'B3' && shape.a > 0 && shape.a < 1);
  };
  update();
  store.subscribe(update);
  return section;
}

import { sv } from '../../content/sv';
import { R0 } from '../../physics';
import { createBuildVisuals, createSchwarzschildCard } from '../buildVisuals';
import { createControls } from '../controls';
import { formatFixed, formatNumber } from '../format';
import { tex } from '../math';
import { Plot } from '../plot';
import type { Store } from '../state';
import { createBand } from './shared';

const METRIC_TEX = String.raw`ds^2=-e^{2\Phi(r)}\,dt^2+\frac{dr^2}{1-b(r)/r}+r^2\left(d\theta^2+\sin^2\theta\,d\varphi^2\right)`;
const FLARE_TEX = String.raw`b(r_0)=r_0,\qquad b'(r_0)<1,\qquad b(r)<r\ \ (r>r_0)`;

type RowState = 'ok' | 'fail' | 'info';

function row(state: RowState, text: string, note = ''): string {
  const mark = state === 'ok' ? '✓' : state === 'fail' ? '✕' : '!';
  const noteHtml = note ? `<span class="check__note">${note}</span>` : '';
  return `<li class="check check--${state}"><span class="check__mark" aria-hidden="true">${mark}</span><span class="check__text">${text}${noteHtml}</span><span class="visually-hidden">${state === 'ok' ? 'uppfylls' : state === 'fail' ? 'uppfylls inte' : 'obs'}</span></li>`;
}

function checklistHtml(store: Store): string {
  const r = store.current.report;
  const c = sv.checks;
  const rows = [
    row('ok', c.throat, c.throatNote),
    row(r.flareOut.ok ? 'ok' : 'fail', c.flareOut, `b′(r₀) = ${formatFixed(r.flareOut.dbAtThroat, 3)}`),
    row(r.bBelowR.ok ? 'ok' : 'fail', c.bBelowR, r.bBelowR.firstFailureR === null ? '' : `r ≈ ${formatNumber(r.bBelowR.firstFailureR, 3)} r₀`),
    row(r.asymptoticFlatness.ok ? 'ok' : 'fail', c.flat, `|b/r| = ${formatNumber(Math.abs(r.asymptoticFlatness.ratioAtFar), 2)}`),
    row('ok', c.horizon, c.horizonNote),
    row(r.nec.violated ? 'info' : 'ok', c.nec, `${r.nec.violated ? c.necViolated : c.necHeld} · ρ + p_r = ${formatNumber(r.nec.valueAtThroat, 3)} / r₀²`),
  ];
  return rows.join('');
}

export function createBuildSection(store: Store): HTMLElement {
  const { section, body } = createBand('bygg');
  body.innerHTML = `
    <div class="build">
      <div class="build__controls reveal" data-role="controls"></div>
      <div class="build__output">
        <div data-role="schw"></div>
        <div data-role="visuals"></div>
        <div class="card reveal" data-role="checkcard">
          <h3 class="card__title">${sv.checks.title}</h3>
          <ul class="checks" data-role="checks"></ul>
          <p class="warn" data-role="near" hidden>${sv.checks.nearFlare}</p>
          <p class="note" data-role="b3note" hidden>${sv.checks.b3Positive}</p>
        </div>
        <details class="build__more" data-role="more">
        <summary>${sv.build.moreTitle}</summary>
        <div class="plots">
          <figure class="figure"><figcaption>${sv.build.plotBTitle}</figcaption><div data-role="plot-b"></div></figure>
          <figure class="figure"><figcaption>${sv.build.plotPhiTitle}</figcaption><div data-role="plot-phi"></div></figure>
        </div>
        <div class="card card--eq">
          <div class="eq">${tex(METRIC_TEX, true)}</div>
          <p class="note">${sv.build.metricNote}</p>
          <div class="eq">${tex(FLARE_TEX, true)}</div>
          <p class="note">${sv.build.explain} ${sv.build.flare}</p>
        </div>
        </details>
      </div>
    </div>`;
  const q = <T extends HTMLElement>(role: string): T => {
    const el = body.querySelector<T>(`[data-role="${role}"]`);
    if (!el) throw new Error(`missing ${role}`);
    return el;
  };
  createControls(store, q('controls'), 'bygg');
  const visuals = createBuildVisuals(store);
  q('visuals').replaceWith(visuals);
  q('schw').replaceWith(createSchwarzschildCard(store));
  const checkCard = q('checkcard');
  const more = q('more');
  const showSchw = (): void => {
    const on = store.state.schwarzschild;
    visuals.hidden = on;
    checkCard.hidden = on;
    more.hidden = on;
  };
  showSchw();
  store.subscribe(showSchw);
  const checks = q('checks');
  const near = q('near');
  const b3 = q('b3note');
  const plotB = new Plot(q('plot-b'), sv.build.plotBAria, 280);
  const plotPhi = new Plot(q('plot-phi'), sv.build.plotPhiAria, 240);

  const N = 300;
  const X_MAX = 8;
  const rs = new Float64Array(N);
  for (let i = 0; i < N; i++) rs[i] = R0 + ((X_MAX - R0) * i) / (N - 1);

  const update = (): void => {
    const w = store.current.wormhole;
    const report = store.current.report;
    checks.innerHTML = checklistHtml(store);
    near.hidden = !report.nearFlareOutLimit;
    const shape = store.state.params.shape;
    b3.hidden = !(shape.family === 'B3' && shape.a > 0 && shape.a < 1);
    const b = Float64Array.from(rs, (r) => w.b(r));
    const phi = Float64Array.from(rs, (r) => w.phi(r));
    plotB.update({
      series: [
        { label: 'b(r)', color: '#e3c48f', x: rs, y: b, width: 2 },
        { label: sv.build.lineBeqR, color: '#9a958c', x: rs, y: rs, dash: [5, 4], width: 1.2 },
      ],
      xLabel: 'r (i enheter av r₀)',
      yLabel: 'b (r₀)',
      xRange: [R0, X_MAX],
      markers: [{ x: R0, label: sv.build.throat }],
    });
    plotPhi.update({
      series: [{ label: 'Φ(r)', color: '#7fa8d6', x: rs, y: phi, width: 2 }],
      xLabel: 'r (i enheter av r₀)',
      yLabel: 'Φ',
      xRange: [R0, X_MAX],
      markers: [{ x: R0, label: sv.build.throat }],
    });
  };
  update();
  store.subscribe(update);
  return section;
}

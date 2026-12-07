/** Section 08: Överlever du? Verdict from the largest acceleration of the trip (brief §2.2.8). */
import { sv } from '../../content/sv';
import {
  EFFECTS, lorentzGamma, suggestChange, timeToSI, verdictFor, type Effect, type Suggestion,
} from '../../physics';
import { formatDuration, formatFixed, formatLengthMeters, formatNumber, formatWithUnit } from '../format';
import { R0_SI_MAX, type Store } from '../state';
import { makeButton } from '../widgets';
import { tripState } from './resan';
import { createBand, readMoreLink } from './shared';

/** Gauge scale: decades of g⊕ from LOG_MIN to LOG_MAX. */
const LOG_MIN = -3;
const LOG_MAX = 12;
const SWEEP = 240; // degrees of arc
const CX = 160;
const CY = 160;
const RAD = 128;

function angleFor(g: number): number {
  const x = g > 0 ? Math.log10(g) : LOG_MIN;
  const f = Math.min(1, Math.max(0, (x - LOG_MIN) / (LOG_MAX - LOG_MIN)));
  return -SWEEP / 2 + f * SWEEP;
}

function polar(deg: number, r: number): [number, number] {
  const a = ((deg - 90) * Math.PI) / 180;
  return [CX + r * Math.cos(a), CY + r * Math.sin(a)];
}

function arc(from: number, to: number, r: number): string {
  const [x0, y0] = polar(from, r);
  const [x1, y1] = polar(to, r);
  const large = to - from > 180 ? 1 : 0;
  return `M${x0.toFixed(2)} ${y0.toFixed(2)} A${r} ${r} 0 ${large} 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`;
}

function gaugeSvg(): string {
  const a0 = -SWEEP / 2;
  const a1 = angleFor(1);
  const a10 = angleFor(10);
  const aEnd = SWEEP / 2;
  const ticks: string[] = [];
  for (let k = LOG_MIN; k <= LOG_MAX; k++) {
    const a = angleFor(Math.pow(10, k));
    const major = k % 3 === 0 || k === 1;
    const [x0, y0] = polar(a, RAD - (major ? 16 : 9));
    const [x1, y1] = polar(a, RAD - 3);
    ticks.push(`<line x1="${x0.toFixed(2)}" y1="${y0.toFixed(2)}" x2="${x1.toFixed(2)}" y2="${y1.toFixed(2)}" class="gauge__tick${major ? ' is-major' : ''}"/>`);
    if (major) {
      const [tx, ty] = polar(a, RAD - 30);
      const label = k >= -2 && k <= 3 ? formatNumber(Math.pow(10, k)) : `10<tspan dy="-5" font-size="8">${k}</tspan>`;
      ticks.push(`<text x="${tx.toFixed(2)}" y="${ty.toFixed(2)}" class="gauge__label">${label}</text>`);
    }
  }
  return `
    <svg viewBox="0 0 320 236" class="gauge__svg" aria-hidden="true">
      <defs>
        <filter id="gauge-glow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="3.5"/></filter>
      </defs>
      <path d="${arc(a0, aEnd, RAD)}" class="gauge__track"/>
      <path d="${arc(a0, a1, RAD)}" class="gauge__zone gauge__zone--ok"/>
      <path d="${arc(a1, a10, RAD)}" class="gauge__zone gauge__zone--warn"/>
      <path d="${arc(a10, aEnd, RAD)}" class="gauge__zone gauge__zone--bad"/>
      <path d="" class="gauge__fill" data-role="fill"/>
      <path d="" class="gauge__fill gauge__fill--glow" data-role="fillglow" filter="url(#gauge-glow)"/>
      ${ticks.join('')}
      <g data-role="needle" class="gauge__needle">
        <line x1="${CX}" y1="${CY + 14}" x2="${CX}" y2="${CY - RAD + 22}"/>
        <circle cx="${CX}" cy="${CY}" r="5"/>
      </g>
    </svg>`;
}

export function createSurviveSection(store: Store): HTMLElement {
  const t = sv.survive;
  const { section, body } = createBand('overlever');
  body.innerHTML = `
    <div class="survive">
      <div class="survive__gauge reveal" role="img" data-role="gauge">
        ${gaugeSvg()}
        <div class="gauge__readout">
          <span class="gauge__value" data-role="value">–</span>
          <span class="gauge__unit">${t.gaugeUnit}</span>
        </div>
      </div>
      <div class="survive__text reveal">
        <p class="verdict" data-role="verdict" aria-live="polite"></p>
        <p class="survive__lead" data-role="lead"></p>
        <p class="survive__worst" data-role="worst"></p>
        <h3 class="card__title survive__bars-title">${t.breakdown}</h3>
        <ul class="bars" data-role="bars"></ul>
      </div>
    </div>
    <div class="survive__after">
      <div class="card card--suggest reveal" aria-live="polite">
        <h3 class="card__title">${t.suggestTitle}</h3>
        <p class="suggest" data-role="suggest"></p>
        <div data-role="apply"></div>
        <p class="note">${t.method}</p>
      </div>
      <div class="card reveal">
        <p class="note note--accent">${t.criteria}</p>
        <p>${readMoreLink()}</p>
      </div>
    </div>`;
  const q = <T extends Element>(role: string): T => {
    const el = body.querySelector<T>(`[data-role="${role}"]`);
    if (!el) throw new Error(`missing ${role}`);
    return el;
  };
  const gauge = q<HTMLElement>('gauge');
  const valueEl = q<HTMLElement>('value');
  const needle = q<SVGGElement>('needle');
  const fill = q<SVGPathElement>('fill');
  const fillGlow = q<SVGPathElement>('fillglow');
  const verdictEl = q<HTMLElement>('verdict');
  const leadEl = q<HTMLElement>('lead');
  const worstEl = q<HTMLElement>('worst');
  const bars = q<HTMLElement>('bars');
  const suggestEl = q<HTMLElement>('suggest');
  const applyBox = q<HTMLElement>('apply');
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Animated needle: tween the logarithm of the value.
  let shownLog = LOG_MIN;
  let targetLog = LOG_MIN;
  let tweenRaf = 0;
  let visible = false;
  const setNeedle = (lg: number): void => {
    const g = Math.pow(10, lg);
    const a = angleFor(g);
    needle.setAttribute('transform', `rotate(${a.toFixed(3)} ${CX} ${CY})`);
    const d = a > -SWEEP / 2 + 0.01 ? arc(-SWEEP / 2, a, RAD) : '';
    fill.setAttribute('d', d);
    fillGlow.setAttribute('d', d);
    const cls = lg <= 0 ? 'ok' : lg <= 1 ? 'warn' : 'bad';
    gauge.dataset.level = cls;
  };
  const animate = (): void => {
    cancelAnimationFrame(tweenRaf);
    if (reduced || !visible) {
      shownLog = targetLog;
      setNeedle(shownLog);
      return;
    }
    const from = shownLog;
    const start = performance.now();
    const dur = 1100;
    const step = (now: number): void => {
      const f = Math.min(1, (now - start) / dur);
      const e = 1 - Math.pow(1 - f, 3);
      shownLog = from + (targetLog - from) * e;
      setNeedle(shownLog);
      if (f < 1) tweenRaf = requestAnimationFrame(step);
    };
    tweenRaf = requestAnimationFrame(step);
  };
  new IntersectionObserver((entries) => {
    const was = visible;
    visible = entries.some((e) => e.isIntersecting);
    if (visible && !was) {
      shownLog = LOG_MIN;
      setNeedle(shownLog);
      animate();
    }
  }, { threshold: 0.35 }).observe(gauge);

  const showL = (absL: number): string =>
    store.state.unit === 'si' ? formatLengthMeters(absL * store.state.r0SI) : `${formatFixed(absL, absL < 10 ? 2 : 1)} r₀`;
  const showTime = (geo: number): string =>
    store.state.unit === 'si' ? formatDuration(timeToSI(geo, store.state.r0SI)) : formatWithUnit(geo, 'r₀/c', 3);

  // ---------- Suggestion (debounced; the search builds many wormholes) ----------
  let searchTimer = 0;
  let searchKey = '';
  const renderSuggestion = (s: Suggestion): void => {
    applyBox.replaceChildren();
    const { tripL: L } = store.state;
    let apply: (() => void) | null = null;
    switch (s.kind) {
      case 'none':
        suggestEl.textContent = t.suggestNone;
        break;
      case 'v': {
        const tau = (2 * L) / (s.v * lorentzGamma(s.v));
        suggestEl.textContent = t.suggestV(formatNumber(s.v, 3), formatNumber(s.maxG, 2), showTime(tau));
        apply = () => store.set({ tripV: s.v });
        break;
      }
      case 'param':
        suggestEl.textContent = t.suggestParam(t.paramNames[s.param], formatFixed(s.value, 3), formatNumber(s.maxG, 2));
        apply = () => store.set({ params: s.params });
        break;
      case 'r0':
        suggestEl.textContent = t.suggestR0(formatLengthMeters(s.r0Meters), formatNumber(s.maxG, 2));
        apply = () => store.set({ r0SI: s.r0Meters });
        break;
      case 'impossible':
        suggestEl.textContent = t.suggestImpossible;
        break;
    }
    if (apply) applyBox.append(makeButton(t.apply, apply, 'primary'));
  };
  const scheduleSearch = (): void => {
    const { tripL, tripV, r0SI } = store.state;
    const params = store.effective.params;
    const key = JSON.stringify([params, tripL, tripV, r0SI]);
    if (key === searchKey) return;
    searchKey = key;
    window.clearTimeout(searchTimer);
    suggestEl.textContent = t.searching;
    applyBox.replaceChildren();
    searchTimer = window.setTimeout(() => {
      renderSuggestion(suggestChange({ params, L: tripL, v: tripV, r0Meters: r0SI, r0MaxMeters: R0_SI_MAX }));
    }, 180);
  };

  const update = (): void => {
    const st = tripState(store);
    const m = st.max;
    const verdict = verdictFor(m.worstG);
    targetLog = m.worstG > 0 ? Math.log10(m.worstG) : LOG_MIN;
    animate();
    valueEl.textContent = m.worstG > 0 ? formatNumber(m.worstG, 3) : '0';
    verdictEl.textContent = t.verdicts[verdict];
    verdictEl.dataset.level = verdict;
    leadEl.textContent = t.verdictLead[verdict];
    const worst = m[m.worst];
    worstEl.textContent = m.worstG > 0
      ? t.worst(t.effects[m.worst], formatNumber(m.worstG, 3), worst.absL < 1e-6 ? t.atThroat : t.atL(showL(worst.absL)))
      : '';
    gauge.setAttribute('aria-label', t.gaugeAria(formatNumber(m.worstG, 3), t.verdicts[verdict]));
    bars.innerHTML = EFFECTS.map((e: Effect) => {
      const g = m[e].g;
      const f = g > 0 ? Math.min(1, Math.max(0.01, (Math.log10(g) - LOG_MIN) / (LOG_MAX - LOG_MIN))) : 0;
      const level = g <= 1 ? 'ok' : g <= 10 ? 'warn' : 'bad';
      return `<li class="bar bar--${level}${e === m.worst && g > 0 ? ' is-worst' : ''}">
        <span class="bar__name">${t.effectsShort[e]}</span>
        <span class="bar__track"><span class="bar__fill" style="width:${(f * 100).toFixed(1)}%"></span></span>
        <span class="bar__value">${g > 0 ? `${formatNumber(g, 2)} g⊕` : t.zero}</span>
      </li>`;
    }).join('');
    scheduleSearch();
  };
  update();
  store.subscribe(update);
  return section;
}

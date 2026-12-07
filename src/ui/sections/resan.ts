/** Section 07: Resan. Morris & Thorne's traveler (brief §1.9, §2.2.7). */
import { sv } from '../../content/sv';
import {
  C, R0, TRIP_RANGES, effectToG, effectsAt, lorentzGamma, timeToSI, tripMaxima,
  tripProfile, tripTimes, uOfL, zOfR, type RadialMap, type TripMaxima, type Wormhole,
} from '../../physics';
import { makeSlider } from '../controls';
import { YEAR, formatDuration, formatFixed, formatLengthMeters, formatNumber, formatWithUnit } from '../format';
import { tex } from '../math';
import { Plot } from '../plot';
import type { Store } from '../state';
import { makeButton } from '../widgets';
import { createBand, readMoreLink } from './shared';

const EQ_GEO = [
  String.raw`a=\gamma\left|\sqrt{1-\tfrac{b}{r}}\;\Phi'\right|`,
  String.raw`|\Delta a_r|=\left|\left(1-\tfrac{b}{r}\right)\left[-\Phi''-\Phi'^{2}+\frac{b'r-b}{2r(r-b)}\,\Phi'\right]\right|\,\xi`,
  String.raw`|\Delta a_t|=\left|\frac{\gamma^{2}}{2r^{2}}\left[v^{2}\left(b'-\tfrac{b}{r}\right)+2\,(r-b)\,\Phi'\right]\right|\,\xi`,
  String.raw`\Delta\tau=\int_{-L}^{L}\frac{dl}{v\gamma}=\frac{2L}{v\gamma},\qquad \Delta t=\int_{-L}^{L}\frac{dl}{v\,e^{\Phi}}`,
];
const EQ_SI = [
  String.raw`a=\gamma\,c^{2}\left|\sqrt{1-\tfrac{b}{r}}\;\Phi'\right|`,
  String.raw`|\Delta a_r|=c^{2}\left|\left(1-\tfrac{b}{r}\right)\left[-\Phi''-\Phi'^{2}+\frac{b'r-b}{2r(r-b)}\,\Phi'\right]\right|\,\xi`,
  String.raw`|\Delta a_t|=c^{2}\left|\frac{\gamma^{2}}{2r^{2}}\left[\frac{v^{2}}{c^{2}}\left(b'-\tfrac{b}{r}\right)+2\,(r-b)\,\Phi'\right]\right|\,\xi`,
  String.raw`\Delta\tau=\int_{-L}^{L}\frac{dl}{v\gamma}=\frac{2L}{v\gamma},\qquad \Delta t=\int_{-L}^{L}\frac{dl}{v\,e^{\Phi}}`,
];

/** Seconds of animation for the whole trip (a display choice; the model's speed is constant). */
const ANIM_SECONDS = 9;
const ANIM_PAUSE = 1.4;
const RING_COUNT = 30;
const TILT = 0.3;
/** The funnel figure is drawn out to at most this radius. */
const FIG_R_MAX = 12;

export interface TripState {
  readonly w: Wormhole;
  readonly map: RadialMap;
  readonly L: number;
  readonly v: number;
  readonly r0SI: number;
  readonly max: TripMaxima;
}

/** Trip state for the effective wormhole, cached per (wormhole, L, v, r0). Shared by sections 07–09. */
export function tripState(store: Store): TripState {
  const { tripL: L, tripV: v, r0SI } = store.state;
  const w = store.effective.wormhole;
  if (!cache || cache.w !== w || cache.L !== L || cache.v !== v || cache.r0SI !== r0SI) {
    const map = store.radialMap();
    cache = { w, map, L, v, r0SI, max: tripMaxima(w, map, L, v, r0SI) };
  }
  return cache;
}
let cache: TripState | null = null;

/** Embedding profile of the trip in perspective, with the traveler at l = lNow. */
function drawFunnel(canvas: HTMLCanvasElement, map: RadialMap, L: number, lNow: number): number {
  const ctx = canvas.getContext('2d');
  const W = canvas.clientWidth || 480;
  const H = canvas.clientHeight || 320;
  if (!ctx) return L;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(W * dpr);
  canvas.height = Math.round(H * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, W, H);

  const rOf = (l: number): number => { const u = uOfL(map, l); return R0 + u * u; };
  const zOf = (l: number): number => Math.sign(l) * zOfR(map, rOf(l));
  // Displayed extent: the whole trip, but at most r = FIG_R_MAX and only where the surface exists.
  let lShow = L;
  if (rOf(lShow) > FIG_R_MAX) {
    let lo = 0;
    let hi = L;
    for (let i = 0; i < 50; i++) {
      const mid = 0.5 * (lo + hi);
      if (rOf(mid) > FIG_R_MAX) hi = mid; else lo = mid;
    }
    lShow = lo;
  }
  const rings: { l: number; r: number; z: number }[] = [];
  for (let k = 0; k < RING_COUNT; k++) {
    const s = -1 + (2 * k) / (RING_COUNT - 1);
    const l = lShow * Math.sign(s) * Math.pow(Math.abs(s), 1.6);
    const z = zOf(l);
    if (Number.isFinite(z)) rings.push({ l, r: rOf(l), z });
  }
  const meridian: { l: number; r: number; z: number }[] = [];
  for (let k = 0; k <= 240; k++) {
    const s = -1 + (2 * k) / 240;
    const l = lShow * Math.sign(s) * Math.pow(Math.abs(s), 1.6);
    meridian.push({ l, r: rOf(l), z: zOf(l) });
  }
  const fin = meridian.filter((p) => Number.isFinite(p.z));
  if (fin.length < 2) return lShow;
  const rMax = Math.max(...fin.map((p) => p.r));
  const zMax = Math.max(1e-6, ...fin.map((p) => Math.abs(p.z)));
  const sc = Math.min((W - 24) / (2 * rMax), (H - 36) / (2 * zMax + 2 * rMax * TILT));
  const cx = W / 2;
  const cy = H / 2;
  const colorAt = (l: number, a: number): string => {
    const t = Math.min(1, Math.max(0, 0.5 - l / (2 * lShow)));
    const r = Math.round(150 + (227 - 150) * t);
    const g = Math.round(170 + (196 - 170) * t);
    const b = Math.round(205 + (143 - 205) * t);
    return `rgba(${r},${g},${b},${a})`;
  };

  // Back halves of the rings first, then the front halves.
  ctx.lineWidth = 1;
  for (const half of [0, 1]) {
    for (const ring of rings) {
      ctx.strokeStyle = colorAt(ring.l, half === 0 ? 0.18 : 0.55);
      ctx.beginPath();
      ctx.ellipse(cx, cy - ring.z * sc, ring.r * sc, ring.r * sc * TILT, 0, half === 0 ? Math.PI : 0, half === 0 ? 2 * Math.PI : Math.PI);
      ctx.stroke();
    }
  }
  // Silhouette.
  for (const side of [-1, 1]) {
    ctx.beginPath();
    let pen = false;
    for (const p of meridian) {
      if (!Number.isFinite(p.z)) { pen = false; continue; }
      const x = cx + side * p.r * sc;
      const y = cy - p.z * sc;
      if (pen) ctx.lineTo(x, y); else ctx.moveTo(x, y);
      pen = true;
    }
    ctx.strokeStyle = 'rgba(236,231,223,0.5)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }
  // Path along the right-hand silhouette (a meridian of the surface); the travelled part in the accent colour.
  const front = (p: { r: number; z: number }): [number, number] => [cx + p.r * sc, cy - p.z * sc];
  const lClamped = Math.max(-lShow, Math.min(lShow, lNow));
  ctx.lineWidth = 2;
  for (const travelled of [false, true]) {
    ctx.beginPath();
    let pen = false;
    for (let k = meridian.length - 1; k >= 0; k--) {
      const p = meridian[k];
      if (!p || !Number.isFinite(p.z)) { pen = false; continue; }
      if (travelled && p.l < lClamped) break;
      const [x, y] = front(p);
      if (pen) ctx.lineTo(x, y); else ctx.moveTo(x, y);
      pen = true;
    }
    ctx.strokeStyle = travelled ? 'rgba(227,196,143,0.95)' : 'rgba(227,196,143,0.22)';
    ctx.stroke();
  }
  // Labels.
  ctx.font = '11px Manrope, system-ui, sans-serif';
  ctx.fillStyle = 'rgba(236,231,223,0.6)';
  ctx.textBaseline = 'top';
  ctx.fillText(sv.trip.sideA, 8, 8);
  ctx.textBaseline = 'bottom';
  ctx.fillText(sv.trip.sideB, 8, H - 8);
  // Traveler.
  const zNow = zOf(lClamped);
  if (Number.isFinite(zNow)) {
    const [x, y] = front({ r: rOf(lClamped), z: zNow });
    const glow = ctx.createRadialGradient(x, y, 0, x, y, 16);
    glow.addColorStop(0, 'rgba(255,236,200,0.9)');
    glow.addColorStop(1, 'rgba(227,196,143,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(x, y, 16, 0, 2 * Math.PI);
    ctx.fill();
    ctx.fillStyle = '#fff4dc';
    ctx.beginPath();
    ctx.arc(x, y, 3.6, 0, 2 * Math.PI);
    ctx.fill();
    if (Math.abs(lNow) > lShow + 1e-9) {
      ctx.fillStyle = 'rgba(236,231,223,0.75)';
      ctx.textBaseline = 'middle';
      ctx.fillText(`(${sv.trip.figOutside})`, x + 12, y);
    }
  }
  return lShow;
}

export function createTripSection(store: Store): HTMLElement {
  const t = sv.trip;
  const { section, body } = createBand('resan');
  body.innerHTML = `
    <p class="lede reveal">${t.intro}</p>
    <div class="trip">
      <div class="card trip__controls reveal">
        <h3 class="card__title">${t.controls}</h3>
        <div class="sliders" data-role="fields"></div>
      </div>
      <figure class="figure trip__fig reveal">
        <figcaption>${t.figTitle}</figcaption>
        <div class="trip__stage">
          <canvas class="trip__canvas" data-role="fig" role="img" aria-label="${t.figAria}"></canvas>
          <p class="trip__hud" data-role="hud" aria-live="off"></p>
        </div>
        <div class="trip__play" data-role="play"></div>
        <p class="note" data-role="fignote"></p>
      </figure>
    </div>
    <figure class="figure reveal trip__plot">
      <figcaption>${t.plotTitle}</figcaption>
      <div data-role="plot"></div>
      <p class="note" data-role="zero" hidden>${t.zeroNote}</p>
      <p class="note" data-role="plotnote"></p>
    </figure>
    <div class="trip__after">
      <div class="card reveal">
        <h3 class="card__title">${t.readouts}</h3>
        <dl class="readouts readouts--grid" data-role="readouts"></dl>
        <p class="note">${t.coordNote}</p>
        <p class="note" data-role="geonote">${t.geoUnitsNote}</p>
      </div>
      <div class="card card--eq reveal">
        <h3 class="card__title">${t.eqTitle}</h3>
        <div class="eqs" data-role="eqs"></div>
        <p class="note" data-role="eqnote"></p>
        <p>${readMoreLink()}</p>
      </div>
    </div>`;
  const q = <T extends HTMLElement>(role: string): T => {
    const el = body.querySelector<T>(`[data-role="${role}"]`);
    if (!el) throw new Error(`missing ${role}`);
    return el;
  };
  const fields = q('fields');
  const fig = q<HTMLCanvasElement>('fig');
  const hud = q('hud');
  const playBox = q('play');
  const figNote = q('fignote');
  const zeroNote = q('zero');
  const plotNote = q('plotnote');
  const readouts = q('readouts');
  const geoNote = q('geonote');
  const eqs = q('eqs');
  const eqNote = q('eqnote');
  const plot = new Plot(q('plot'), t.plotAria, 340);
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---------- Controls ----------
  const vr = TRIP_RANGES.v;
  const Lr = TRIP_RANGES.L;
  const speed = makeSlider({
    label: t.speed, min: Math.log10(vr.min), max: Math.log10(vr.max), step: 0.005, decimals: 3,
    get: () => Math.log10(store.state.tripV),
    set: (x) => store.set({ tripV: Math.min(vr.max, Math.pow(10, x)) }),
    show: (x) => {
      const v = Math.min(vr.max, Math.pow(10, x));
      return t.speedValue(formatNumber(v, 3), formatNumber((v * C) / 1000, 3));
    },
  });
  const dist = makeSlider({
    label: t.distance, min: Math.log10(Lr.min), max: Math.log10(Lr.max), step: 0.005, decimals: 2,
    get: () => Math.log10(store.state.tripL),
    set: (x) => store.set({ tripL: Number(Math.pow(10, x).toPrecision(3)) }),
    show: (x) => {
      const L = Number(Math.pow(10, x).toPrecision(3));
      return store.state.unit === 'si' ? `${formatNumber(L, 3)} r₀ = ${formatLengthMeters(L * store.state.r0SI)}` : `${formatNumber(L, 3)} r₀`;
    },
  });
  fields.append(speed.el, dist.el);

  // ---------- Animation ----------
  let frac = 0; // 0 at l = +L, 1 at l = −L
  let playing = !reduced;
  let visible = false;
  let last = 0;
  let pause = 0;
  let raf = 0;
  const playBtn = makeButton(t.pause, () => setPlaying(!playing), 'ghost');
  const pos = makeSlider({
    label: t.position, min: 0, max: 1, step: 0.001, decimals: 3,
    get: () => frac,
    set: (x) => { frac = x; setPlaying(false); drawFrame(); },
    show: () => '',
  });
  pos.el.classList.add('trip__scrub');
  playBox.append(playBtn, pos.el);
  function setPlaying(p: boolean): void {
    playing = p;
    playBtn.textContent = p ? t.pause : t.play;
    playBtn.setAttribute('aria-pressed', String(p));
    if (p) loop();
  }
  setPlaying(playing);

  const showL = (l: number): string => {
    const { unit, r0SI } = store.state;
    const sign = l > 1e-12 ? '+' : l < -1e-12 ? '−' : '';
    const v = unit === 'si' ? formatLengthMeters(Math.abs(l) * r0SI) : `${formatFixed(Math.abs(l), Math.abs(l) < 10 ? 2 : 1)} r₀`;
    return `${sign}${v}`;
  };
  const showTime = (geo: number): string =>
    store.state.unit === 'si' ? formatDuration(timeToSI(geo, store.state.r0SI)) : formatWithUnit(geo, 'r₀/c', 3);

  function drawFrame(): void {
    const st = tripState(store);
    const lNow = st.L * (1 - 2 * frac);
    drawFunnel(fig, st.map, st.L, lNow);
    plot.setCursor(lNow);
    pos.sync();
    const u = uOfL(st.map, lNow);
    const e = effectsAt(st.w, R0 + u * u, st.v);
    const tau = (st.L - lNow) / (st.v * lorentzGamma(st.v));
    const g = (k: 'accel' | 'radial' | 'lateral'): string => formatNumber(effectToG(k, e[k], st.r0SI), 2);
    hud.innerHTML = `<span>${t.hudL} = ${showL(lNow)}</span><span>${t.hudTau} ${showTime(tau)}</span>`
      + `<span>a ${g('accel')} g⊕</span><span>Δa<sub>r</sub> ${g('radial')} g⊕</span><span>Δa<sub>t</sub> ${g('lateral')} g⊕</span>`;
  }

  function loop(): void {
    cancelAnimationFrame(raf);
    last = performance.now();
    const step = (now: number): void => {
      if (!playing || !visible) return;
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      if (pause > 0) {
        pause -= dt;
        if (pause <= 0) frac = 0;
      } else {
        frac += dt / ANIM_SECONDS;
        if (frac >= 1) { frac = 1; pause = ANIM_PAUSE; }
      }
      drawFrame();
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
  }
  new IntersectionObserver((entries) => {
    visible = entries.some((en) => en.isIntersecting);
    if (visible && playing) loop();
  }).observe(fig);
  new ResizeObserver(() => drawFrame()).observe(fig);

  // ---------- Data ----------
  let eqUnit: string | null = null;
  const update = (): void => {
    speed.sync();
    dist.sync();
    const st = tripState(store);
    const { unit, r0SI } = store.state;
    const si = unit === 'si';
    const prof = tripProfile(st.w, st.map, st.L, st.v);
    const toG = (k: 'accel' | 'radial' | 'lateral', a: Float64Array): Float64Array => a.map((x) => effectToG(k, x, r0SI));
    const yAccel = toG('accel', prof.accel);
    const yRadial = toG('radial', prof.radial);
    const yLateral = toG('lateral', prof.lateral);
    let lo = Infinity;
    for (const arr of [yAccel, yRadial, yLateral]) for (const y of arr) if (y > 0 && y < lo) lo = y;
    plot.update({
      series: [
        { label: t.legendAccel, color: '#e3c48f', x: prof.l, y: yAccel, width: 2 },
        { label: t.legendRadial, color: '#7fa8d6', x: prof.l, y: yRadial },
        { label: t.legendLateral, color: '#e0806c', x: prof.l, y: yLateral },
      ],
      xLabel: t.xLabel,
      yLabel: t.yLabel,
      xRange: [-st.L, st.L],
      yLog: true,
      yLogFloor: Number.isFinite(lo) ? Math.max(lo, 1e-6 * Math.max(...yLateral, ...yAccel, ...yRadial)) : 1e-3,
      hlines: [{ y: 1, label: t.oneG }, { y: 10, label: t.tenG, color: 'rgba(224,128,108,0.85)' }],
      markers: [{ x: 0, label: sv.build.throat }],
    });
    zeroNote.hidden = st.max.accel.geo > 0 || st.max.radial.geo > 0;
    plotNote.textContent = t.plotNote(formatLengthMeters(r0SI));
    geoNote.hidden = si;

    const times = tripTimes(st.w, st.map, st.L, st.v);
    const tauS = timeToSI(times.properTime, r0SI);
    const tS = timeToSI(times.coordinateTime, r0SI);
    const item = (dt: string, dd: string, sub = ''): string =>
      `<div class="readout"><dt>${dt}</dt><dd>${dd}${sub ? `<div class="readout__sub">${sub}</div>` : ''}</dd></div>`;
    const where = (absL: number): string => t.where(absL < 1e-6 ? 'l = 0' : `l = ±${showL(absL).replace(/^[+−]/, '')}`);
    const maxItem = (label: string, k: 'accel' | 'radial' | 'lateral'): string => {
      const m = st.max[k];
      const geoUnit = k === 'accel' ? 'c²/r₀' : 'c²/r₀²';
      const sub = m.geo > 0 ? `${where(m.absL)}${si ? '' : ` · ${formatWithUnit(m.geo, geoUnit, 3)}`}` : '';
      return item(label, m.geo > 0 ? formatWithUnit(m.g, 'g⊕', 3) : sv.survive.zero, sub);
    };
    readouts.innerHTML = [
      item(t.properTime, showTime(times.properTime), si ? '' : formatDuration(tauS)),
      item(t.coordTime, showTime(times.coordinateTime), si ? '' : formatDuration(tS)),
      item(t.yearCheck, tauS <= YEAR && tS <= YEAR ? t.yes : t.no),
      item(t.gamma, formatNumber(lorentzGamma(st.v), 6)),
      maxItem(t.maxAccel, 'accel'),
      maxItem(t.maxRadial, 'radial'),
      maxItem(t.maxLateral, 'lateral'),
    ].join('');

    if (eqUnit !== unit) {
      eqUnit = unit;
      eqs.innerHTML = (si ? EQ_SI : EQ_GEO).map((e, i) => `<p class="eqstep">${t.eqSteps[i] ?? ''}</p><div class="eq">${tex(e, true)}</div>`).join('');
      eqNote.textContent = si ? t.eqNoteSi : t.eqNoteGeo;
    }
    const uL = uOfL(st.map, st.L);
    figNote.textContent = t.figNote(formatNumber(Math.min(FIG_R_MAX, R0 + uL * uL), 3));
    drawFrame();
  };
  update();
  store.subscribe(update);
  return section;
}

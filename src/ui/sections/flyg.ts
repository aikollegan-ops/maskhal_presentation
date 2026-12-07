/** Section 09: Flyg igenom. First-person flight with aberration and Doppler (brief §1.10 point 7, §2.2.9). */
import { sv } from '../../content/sv';
import {
  C, R0, TRIP_RANGES, dopplerFactor, effectToG, effectsAt, flightProperTime, timeToSI, uOfL,
} from '../../physics';
import { FlightTables } from '../../render/flightTables';
import { RayTracerView, webgl2Supported } from '../../render/rayTracer';
import { makeSlider } from '../controls';
import { formatDuration, formatFixed, formatLengthMeters, formatNumber, formatWithUnit } from '../format';
import { mathText, tex } from '../math';
import type { Store } from '../state';
import { makeButton, makeSeg } from '../widgets';
import { createBand, readMoreLink } from './shared';

const FOV = (75 * Math.PI) / 180;
const KEY_STEP = (3 * Math.PI) / 180;
/** Stations (static-observer tables) along the flight. */
export const FLIGHT_STATIONS = 160;
/** Wall-clock seconds for the whole flight at 1× playback (a display choice). */
const FLIGHT_SECONDS = 24;

const EQS = [
  String.raw`\cos\theta=\frac{\cos\theta'-v}{1-v\cos\theta'}`,
  String.raw`D=\frac{1}{\gamma\,(1-v\cos\theta')}`,
  String.raw`\frac{\nu_{\text{resenär}}}{\nu_{\infty}}=D\,e^{-\Phi(r)}`,
];

type Rate = '0.5' | '1' | '2' | '4';

export function createFlightSection(store: Store): HTMLElement {
  const t = sv.flight;
  const { section, body } = createBand('flyg');
  body.innerHTML = `
    <div class="fly reveal">
      <div class="fly__stage" data-role="stage" tabindex="0" aria-label="${t.viewAria}" aria-describedby="fly-hint">
        <canvas class="fly__canvas" data-role="canvas"></canvas>
        <div class="fly__hud" data-role="hud" aria-hidden="true"></div>
        <div class="fly__tools">
          <button type="button" class="fly__tool" data-role="look">${t.back}</button>
          <button type="button" class="fly__tool" data-role="fs">${t.fullscreen}</button>
        </div>
        <p class="fly__loading" data-role="loading"><span class="spinner" aria-hidden="true"></span><span data-role="loadtext">${t.preparing('0')}</span></p>
        <div class="fly__bar">
          <button type="button" class="fly__play" data-role="play" aria-label="${t.play}"><span aria-hidden="true">▶</span></button>
          <div class="fly__timeline">
            <input type="range" min="0" max="1" step="0.0005" value="0" data-role="timeline" aria-label="${t.timeline}">
            <div class="fly__ticks" aria-hidden="true"><span>${sv.trip.sideA}</span><span>${sv.build.throat}</span><span>${sv.trip.sideB}</span></div>
          </div>
          <div data-role="rate"></div>
        </div>
        <p class="fly__hint" id="fly-hint">${t.hint}</p>
      </div>
    </div>
    <div class="fly__after">
      <div class="card reveal">
        <h3 class="card__title">${t.controls}</h3>
        <div class="sliders" data-role="fields"></div>
        <div class="fly__toggles" data-role="toggles"></div>
        <p class="note" data-role="tables"></p>
      </div>
      <div class="card card--eq reveal">
        <h3 class="card__title">${t.explainTitle}</h3>
        <p class="note">${mathText(t.explain)}</p>
        ${EQS.map((e, i) => `<p class="eqstep">${mathText(t.eqSteps[i] ?? '')}</p><div class="eq">${tex(e, true)}</div>`).join('')}
        <p class="note">${mathText(t.eqNote)}</p>
        <p class="note">${mathText(t.colourNote)}</p>
        <p>${readMoreLink()}</p>
      </div>
    </div>`;
  const q = <T extends HTMLElement>(role: string): T => {
    const el = body.querySelector<T>(`[data-role="${role}"]`);
    if (!el) throw new Error(`missing ${role}`);
    return el;
  };
  const stage = q('stage');
  const canvas = q<HTMLCanvasElement>('canvas');
  const hud = q('hud');
  const loading = q('loading');
  const loadText = q('loadtext');
  const playBtn = q<HTMLButtonElement>('play');
  const timeline = q<HTMLInputElement>('timeline');
  const fsBtn = q<HTMLButtonElement>('fs');
  const lookBtn = q<HTMLButtonElement>('look');
  const tablesNote = q('tables');
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const local = { frac: 0, playing: false, rate: '1' as Rate, effects: true, grav: false, grid: false, yaw: 0, pitch: 0 };
  let view: RayTracerView | null = null;
  let visible = false;

  // ---------- Controls ----------
  const vr = TRIP_RANGES.v;
  const speed = makeSlider({
    label: t.speed, min: Math.log10(vr.min), max: Math.log10(vr.max), step: 0.005, decimals: 3,
    get: () => Math.log10(store.state.tripV),
    set: (x) => store.set({ tripV: Math.min(vr.max, Math.pow(10, x)) }),
    show: (x) => {
      const v = Math.min(vr.max, Math.pow(10, x));
      return sv.trip.speedValue(formatNumber(v, 3), formatNumber((v * C) / 1000, 3));
    },
  });
  q('fields').append(speed.el);
  const toggle = (label: string, get: () => boolean, set: (v: boolean) => void): HTMLButtonElement => {
    const b = makeButton(label, () => { set(!get()); b.setAttribute('aria-pressed', String(get())); render(); });
    b.setAttribute('aria-pressed', String(get()));
    b.classList.add('btn--toggle');
    return b;
  };
  q('toggles').append(
    toggle(t.effects, () => local.effects, (v) => { local.effects = v; }),
    toggle(t.gravShift, () => local.grav, (v) => { local.grav = v; }),
    toggle(t.grid, () => local.grid, (v) => { local.grid = v; }),
  );
  const rateSeg = makeSeg<Rate>(t.playback, [
    { value: '0.5', label: '½×' }, { value: '1', label: '1×' }, { value: '2', label: '2×' }, { value: '4', label: '4×' },
  ], (v) => { local.rate = v; });
  rateSeg.sync(local.rate);
  q('rate').append(rateSeg.el);

  // ---------- Tables ----------
  const tables = new FlightTables((done, total) => {
    const pct = Math.round((100 * done) / total);
    loadText.textContent = t.preparing(String(pct));
    loading.hidden = done === total;
    if (done === total && visible && !reduced && local.frac === 0 && !local.playing) setPlaying(true);
    render();
  });
  const ensureTables = (): void => {
    tables.ensure(store.effective.params, store.radialMap(), store.state.tripL, FLIGHT_STATIONS);
    const s = tables.stations;
    const mid = s.length / 2;
    const gap = Math.abs((s[mid - 1] ?? 0) - (s[mid] ?? 0));
    tablesNote.textContent = t.tables(String(s.length), formatNumber(gap, 2));
  };

  // ---------- Rendering ----------
  const lNow = (): number => store.state.tripL * (1 - 2 * local.frac);
  const showL = (l: number): string => {
    const { unit, r0SI } = store.state;
    const sign = l > 0 ? '+' : l < 0 ? '−' : '';
    return sign + (unit === 'si' ? formatLengthMeters(Math.abs(l) * r0SI) : `${formatFixed(Math.abs(l), Math.abs(l) < 10 ? 2 : 1)} r₀`);
  };
  function renderHud(): void {
    const { tripL: L, tripV: v, r0SI, unit } = store.state;
    const l = lNow();
    const w = store.effective.wormhole;
    const u = uOfL(store.radialMap(), l);
    const r = R0 + u * u;
    const e = effectsAt(w, r, v);
    const tau = flightProperTime(L, l, v);
    const tauText = unit === 'si' ? formatDuration(timeToSI(tau, r0SI)) : formatWithUnit(tau, 'r₀/c', 3);
    const g = (k: 'accel' | 'radial' | 'lateral'): string => `${formatNumber(effectToG(k, e[k], r0SI), 2)} g⊕`;
    const fwd = (local.effects ? dopplerFactor(1, v) : 1) * (local.grav ? Math.exp(-w.phi(r)) : 1);
    const item = (k: string, val: string, cls = ''): string => `<div class="fly__hud-item ${cls}"><span>${k}</span><b>${val}</b></div>`;
    hud.innerHTML = [
      item(t.hudTau, tauText, 'is-key'),
      item(t.hudL, showL(l)),
      item(t.hudSide, l >= 0 ? t.sideA : t.sideB),
      item(t.hudV, `${formatNumber(v, 3)} c`),
      item(t.hudAccel, g('accel')),
      item(t.hudRadial, g('radial')),
      item(t.hudLateral, g('lateral')),
      item(t.hudShift, `× ${formatNumber(fwd, 3)}`),
    ].join('');
  }

  function render(): void {
    renderHud();
    timeline.value = String(local.frac);
    timeline.style.setProperty('--fill', `${local.frac * 100}%`);
    if (!view) return;
    const pair = tables.pairAt(lNow());
    if (!pair) return;
    const v = store.state.tripV;
    view.setGrid(local.grid);
    view.setShift(local.grav ? Math.exp(-store.effective.wormhole.phi(R0 + uOfL(store.radialMap(), lNow()) ** 2)) : 1);
    view.setFlight(pair.t1, pair.t2, pair.w, { v: local.effects ? v : 0, doppler: local.effects });
    view.setView(local.yaw, local.pitch);
  }

  // ---------- Playback ----------
  let last = 0;
  const setPlaying = (p: boolean): void => {
    local.playing = p;
    playBtn.innerHTML = `<span aria-hidden="true">${p ? '❚❚' : '▶'}</span>`;
    playBtn.setAttribute('aria-label', p ? t.pause : t.play);
    last = performance.now();
  };
  playBtn.addEventListener('click', () => {
    if (!local.playing && local.frac >= 1) local.frac = 0;
    setPlaying(!local.playing);
  });
  timeline.addEventListener('input', () => {
    local.frac = Number(timeline.value);
    render();
  });
  const onFrame = (now: number): void => {
    if (!local.playing || !visible) { last = now; return; }
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    local.frac = Math.min(1, local.frac + (dt * Number(local.rate)) / FLIGHT_SECONDS);
    if (local.frac >= 1) setPlaying(false);
    render();
  };

  // ---------- Looking around ----------
  const setLook = (yaw: number, pitch: number): void => {
    local.yaw = yaw;
    local.pitch = Math.max(-1.4, Math.min(1.4, pitch));
    const back = Math.abs(Math.cos(local.yaw)) < 0.5 ? false : Math.cos(local.yaw) < 0;
    lookBtn.textContent = back ? t.forward : t.back;
    render();
  };
  lookBtn.addEventListener('click', () => setLook(Math.cos(local.yaw) < 0 ? 0 : Math.PI, 0));
  let drag: { id: number; x: number; y: number; touch: boolean } | null = null;
  stage.addEventListener('pointerdown', (e) => {
    if ((e.target as HTMLElement).closest('button, input, .fly__bar')) return;
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, touch: e.pointerType === 'touch' };
    stage.setPointerCapture(e.pointerId);
    stage.classList.add('is-dragging');
  });
  stage.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const k = FOV / Math.max(1, Math.min(stage.clientWidth, stage.clientHeight));
    setLook(local.yaw + (e.clientX - drag.x) * k, drag.touch ? local.pitch : local.pitch + (e.clientY - drag.y) * k);
    drag.x = e.clientX;
    drag.y = e.clientY;
  });
  const endDrag = (): void => { drag = null; stage.classList.remove('is-dragging'); };
  stage.addEventListener('pointerup', endDrag);
  stage.addEventListener('pointercancel', endDrag);
  stage.addEventListener('keydown', (e) => {
    const map: Record<string, [number, number]> = {
      ArrowLeft: [KEY_STEP, 0], ArrowRight: [-KEY_STEP, 0], ArrowUp: [0, KEY_STEP], ArrowDown: [0, -KEY_STEP],
    };
    const d = map[e.key];
    if (d) {
      e.preventDefault();
      setLook(local.yaw + d[0], local.pitch + d[1]);
    } else if (e.key === ' ') {
      e.preventDefault();
      playBtn.click();
    } else if (e.key === '0') {
      setLook(0, 0);
    }
  });

  // ---------- Fullscreen ----------
  fsBtn.addEventListener('click', () => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void stage.requestFullscreen?.();
  });
  document.addEventListener('fullscreenchange', () => {
    const on = document.fullscreenElement === stage;
    fsBtn.textContent = on ? t.exitFullscreen : t.fullscreen;
    stage.classList.toggle('is-fullscreen', on);
  });
  if (!document.fullscreenEnabled) fsBtn.hidden = true;

  // ---------- Store ----------
  store.subscribe(() => {
    speed.sync();
    if (view) ensureTables();
    render();
  });
  speed.sync();
  renderHud();

  const init = (): void => {
    if (!webgl2Supported()) {
      loading.textContent = t.noWebgl;
      return;
    }
    try {
      view = new RayTracerView(canvas, { fov: FOV, maxPixelRatio: 1.5, onFrame: (now) => onFrame(now) });
    } catch {
      loading.textContent = t.noWebgl;
      view = null;
      return;
    }
    if (window.innerWidth < 700) view.setBaseScale(0.7);
    ensureTables();
    render();
    new IntersectionObserver((entries) => {
      visible = entries.some((e) => e.isIntersecting);
      if (!view) return;
      if (visible) {
        view.start();
        if (!reduced && local.frac === 0 && tables.complete && !local.playing) setPlaying(true);
      } else {
        view.stop();
      }
    }, { threshold: 0.35 }).observe(stage);
  };
  new IntersectionObserver((entries, obs) => {
    if (entries.some((e) => e.isIntersecting)) { obs.disconnect(); init(); }
  }, { rootMargin: '1200px 0px' }).observe(section);
  return section;
}

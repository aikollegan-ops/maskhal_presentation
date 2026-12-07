/** Section 06: Vad ser man? The full ray tracer (brief §1.10, §2.2.6). */
import { sv } from '../../content/sv';
import { R0, uOfL, zOfR, type RadialMap } from '../../physics';
import { LC_MAX, lcFromSlider, sliderFromLc } from '../../render/cameraMath';
import { RayTableChannel, type GpuRayTable } from '../../render/rayTableClient';
import { RayTracerView, webgl2Supported } from '../../render/rayTracer';
import { makeSlider } from '../controls';
import { formatFixed, formatLengthMeters, formatNumber, formatWithUnit } from '../format';
import { mathText, tex } from '../math';
import type { Store } from '../state';
import { makeButton } from '../widgets';
import { fallbackImage } from './rayShared';
import { createBand, readMoreLink } from './shared';

const FOV = (70 * Math.PI) / 180;
const KEY_STEP = (3 * Math.PI) / 180;

const EQS = [
  String.raw`\left(\frac{dl}{d\lambda}\right)^{2}=e^{-2\Phi}-\frac{L^{2}}{r^{2}},\qquad \frac{d\varphi}{d\lambda}=\frac{L}{r^{2}}`,
  String.raw`\sin\alpha_c=\frac{r_p\,e^{-\Phi(r_p)}}{r_c\,e^{-\Phi(r_c)}}`,
  String.raw`\psi=\varphi_\infty=\varphi_{\text{slut}}+\int_{0}^{1/r_{\text{slut}}}\frac{L\,dx}{\sqrt{1-x\,b(1/x)}\,\sqrt{e^{-2\Phi(1/x)}-L^{2}x^{2}}}`,
];

/** Draw the embedding profile (both sheets) and the camera's position on it. */
function drawInset(canvas: HTMLCanvasElement, map: RadialMap, lc: number): boolean {
  const ctx = canvas.getContext('2d');
  if (!ctx) return true;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const W = canvas.clientWidth || 220;
  const H = canvas.clientHeight || 140;
  canvas.width = Math.round(W * dpr);
  canvas.height = Math.round(H * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, W, H);
  const span = Math.max(6, Math.abs(lc) * 1.25);
  const N = 160;
  const pts: { r: number; z: number }[] = [];
  for (let k = 0; k <= N; k++) {
    const l = -span + (2 * span * k) / N;
    const u = uOfL(map, l);
    const r = R0 + u * u;
    pts.push({ r, z: Math.sign(l) * zOfR(map, r) });
  }
  const finite = pts.filter((p) => Number.isFinite(p.z));
  const rMax = Math.max(...finite.map((p) => p.r));
  const zMax = Math.max(1e-6, ...finite.map((p) => Math.abs(p.z)));
  const s = Math.min((W - 16) / (2 * rMax), (H - 16) / (2 * zMax));
  const cx = W / 2;
  const cy = H / 2;
  ctx.lineWidth = 1.2;
  for (const sign of [1, -1]) {
    ctx.beginPath();
    let pen = false;
    for (const p of pts) {
      if (!Number.isFinite(p.z)) { pen = false; continue; }
      const x = cx + sign * p.r * s;
      const y = cy - p.z * s;
      if (pen) ctx.lineTo(x, y);
      else ctx.moveTo(x, y);
      pen = true;
    }
    const grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, 'rgba(120,160,220,0.85)');
    grad.addColorStop(1, 'rgba(220,160,90,0.85)');
    ctx.strokeStyle = grad;
    ctx.stroke();
  }
  // Throat.
  ctx.setLineDash([3, 3]);
  ctx.strokeStyle = 'rgba(236,231,223,0.35)';
  ctx.beginPath();
  ctx.moveTo(cx - R0 * s, cy);
  ctx.lineTo(cx + R0 * s, cy);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.font = '10px Manrope, system-ui, sans-serif';
  ctx.fillStyle = 'rgba(236,231,223,0.55)';
  ctx.fillText(sv.see.sideA, 4, 11);
  ctx.fillText(sv.see.sideB, 4, H - 4);
  // Camera.
  const u = uOfL(map, lc);
  const rc = R0 + u * u;
  const zc = Math.sign(lc) * zOfR(map, rc);
  if (!Number.isFinite(zc)) return false;
  const x = cx + rc * s;
  const y = cy - zc * s;
  ctx.fillStyle = '#e3c48f';
  ctx.beginPath();
  ctx.arc(x, y, 4, 0, 2 * Math.PI);
  ctx.fill();
  ctx.strokeStyle = 'rgba(227,196,143,0.4)';
  ctx.beginPath();
  ctx.arc(x, y, 8, 0, 2 * Math.PI);
  ctx.stroke();
  return true;
}

export function createSeeSection(store: Store): HTMLElement {
  const t = sv.see;
  const { section, body } = createBand('se');
  body.innerHTML = `
    <p class="lede reveal">${t.intro}</p>
    <div class="seeview reveal">
      <div class="seeview__stage" data-role="stage" tabindex="0" aria-label="${t.viewAria}" aria-describedby="see-hint">
        <canvas class="seeview__canvas" data-role="canvas"></canvas>
        <p class="seeview__hud" data-role="hud"></p>
        <p class="seeview__busy" data-role="busy" hidden><span class="spinner" aria-hidden="true"></span>${t.computing}</p>
        <p class="view__loading seeview__loading" data-role="loading"><span class="spinner" aria-hidden="true"></span>${t.loading}</p>
        <figure class="inset" aria-label="${t.insetAria}">
          <canvas data-role="inset"></canvas>
          <figcaption data-role="insetcap">${t.insetTitle}</figcaption>
        </figure>
        <p class="seeview__hint" id="see-hint">${t.hint}</p>
      </div>
    </div>
    <div class="formbar seebar reveal" data-role="bar"></div>
    <p class="note note--accent" data-role="trapped" hidden>${mathText(t.trapped)}</p>
    <div class="formgrid">
      <div class="card reveal">
        <h3 class="card__title">${t.readouts}</h3>
        <dl class="readouts readouts--grid" data-role="readouts"></dl>
        <p class="note">${t.gridNote}</p>
        <p class="note">${mathText(t.shiftNote)}</p>
      </div>
      <div class="card card--eq reveal">
        <h3 class="card__title">${t.equationsTitle}</h3>
        <div class="eqs" data-role="eqs"></div>
        <p class="note">${mathText(t.eqNote)}</p>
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
  const busy = q('busy');
  const loading = q('loading');
  const inset = q<HTMLCanvasElement>('inset');
  const insetCap = q('insetcap');
  const bar = q('bar');
  const trappedNote = q('trapped');
  const readouts = q('readouts');
  q('eqs').innerHTML = EQS.map((e, i) => `<p class="eqstep">${mathText(t.eqSteps[i] ?? '')}</p><div class="eq">${tex(e, true)}</div>`).join('');

  const local = { x: sliderFromLc(6), grid: false, shift: false };
  let view: RayTracerView | null = null;
  let shown: GpuRayTable | null = null;
  const lc = (): number => lcFromSlider(local.x);

  const showLength = (l: number): string => {
    const side = l > 0 ? t.sideA : t.sideB;
    const v = store.state.unit === 'si' ? formatLengthMeters(Math.abs(l) * store.state.r0SI) : `${formatFixed(Math.abs(l), Math.abs(l) < 10 ? 2 : 1)} r₀`;
    return `${l < 0 ? '−' : '+'}${v.replace(/^−/, '')} (${side})`;
  };

  const slider = makeSlider({
    label: t.lcLabel, min: -1, max: 1, step: 0.0005, decimals: 2,
    get: () => local.x,
    set: (v) => { local.x = v; slider.sync(); request(); },
    show: (v) => showLength(lcFromSlider(v)),
  });
  slider.el.classList.add('slider--wide');
  const hint = document.createElement('p');
  hint.className = 'slider__hint';
  hint.textContent = t.lcHint;
  slider.el.append(hint);

  const toggle = (label: string, get: () => boolean, set: (v: boolean) => void): HTMLButtonElement => {
    const b = makeButton(label, () => { set(!get()); b.setAttribute('aria-pressed', String(get())); applyLook(); });
    b.setAttribute('aria-pressed', 'false');
    b.classList.add('btn--toggle');
    return b;
  };
  const gridBtn = toggle(t.grid, () => local.grid, (v) => { local.grid = v; });
  const shiftBtn = toggle(t.shift, () => local.shift, (v) => { local.shift = v; });
  const resetBtn = makeButton(t.reset, () => { view?.setView(0, 0); });
  const toggles = document.createElement('div');
  toggles.className = 'seebar__buttons';
  toggles.append(gridBtn, shiftBtn, resetBtn);
  bar.append(slider.el, toggles);

  /** e^{−Φ(r_c)} for the wormhole and camera of the table on screen. */
  function shiftFactor(tb: GpuRayTable): number {
    return Math.exp(-tb.plan.phiC);
  }

  function applyLook(): void {
    if (!view) return;
    view.setGrid(local.grid);
    view.setShift(local.shift && shown ? shiftFactor(shown) : 1);
  }

  function renderReadouts(): void {
    const tb = shown;
    const item = (dt: string, dd: string): string => `<div class="readout"><dt>${mathText(dt)}</dt><dd>${dd}</dd></div>`;
    if (!tb) {
      readouts.innerHTML = '';
      return;
    }
    const { unit, r0SI } = store.state;
    const len = (x: number): string => (unit === 'si' ? formatLengthMeters(x * r0SI) : formatWithUnit(x, 'r₀', 3));
    const f = shiftFactor(tb);
    const kind = Math.abs(f - 1) < 1e-12 ? t.noShift : f > 1 ? t.blueshift : t.redshift;
    readouts.innerHTML = [
      item(t.lc, showLength(tb.plan.lc)),
      item(t.rc, len(tb.plan.rc)),
      item(t.alphaC, `${formatNumber((tb.plan.alphaC * 180) / Math.PI, 4)}°`),
      item(t.photonSphere, len(tb.plan.photonSphereR)),
      item(t.shiftFactor, `${formatNumber(f, 4)} (${kind})`),
      item(t.table, t.tableValue(String(tb.plan.n), formatNumber(tb.ms, 2))),
      item(t.quality, t.qualityValue(String(Math.round((view?.quality ?? 1) * 100)))),
    ].join('');
    trappedNote.hidden = !tb.plan.insidePhotonSphere;
  }

  function renderHud(): void {
    if (!shown) return;
    hud.textContent = t.hud(shown.plan.lc > 0 ? t.sideA : t.sideB, showLength(shown.plan.lc).replace(/ \(.*\)$/, ''));
    const ok = drawInset(inset, store.radialMap(), shown.plan.lc);
    insetCap.textContent = ok ? t.insetTitle : t.insetLimited;
  }

  const channel = new RayTableChannel((tb) => {
    shown = tb;
    view?.setTable(tb);
    applyLook();
    renderReadouts();
    renderHud();
    busy.hidden = Math.abs(tb.plan.lc - lc()) < 1e-12 && tb.params === store.effective.params;
  });

  function request(): void {
    if (!view) return;
    const want = lc();
    if (Math.abs(want) > LC_MAX) return;
    busy.hidden = shown !== null && Math.abs(shown.plan.lc - want) < 1e-12 && shown.params === store.effective.params;
    channel.request(store.effective.params, store.radialMap(), want);
  }

  store.subscribe(() => {
    slider.sync();
    renderReadouts();
    renderHud();
    request();
  });

  // Drag to look around (mouse: both axes; touch: horizontal only so the page still scrolls).
  let drag: { id: number; x: number; y: number; touch: boolean } | null = null;
  stage.addEventListener('pointerdown', (e) => {
    if ((e.target as HTMLElement).closest('.inset')) return;
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, touch: e.pointerType === 'touch' };
    stage.setPointerCapture(e.pointerId);
    stage.classList.add('is-dragging');
  });
  stage.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id || !view) return;
    const k = FOV / Math.max(1, Math.min(stage.clientWidth, stage.clientHeight));
    const { yaw, pitch } = view.view;
    view.setView(yaw + (e.clientX - drag.x) * k, drag.touch ? pitch : pitch + (e.clientY - drag.y) * k);
    drag.x = e.clientX;
    drag.y = e.clientY;
  });
  const endDrag = (): void => { drag = null; stage.classList.remove('is-dragging'); };
  stage.addEventListener('pointerup', endDrag);
  stage.addEventListener('pointercancel', endDrag);
  stage.addEventListener('keydown', (e) => {
    if (!view) return;
    const { yaw, pitch } = view.view;
    const map: Record<string, [number, number]> = {
      ArrowLeft: [KEY_STEP, 0], ArrowRight: [-KEY_STEP, 0], ArrowUp: [0, KEY_STEP], ArrowDown: [0, -KEY_STEP],
    };
    const d = map[e.key];
    if (d) {
      e.preventDefault();
      view.setView(yaw + d[0], pitch + d[1]);
    } else if (e.key === '0') {
      view.setView(0, 0);
    }
  });

  const init = (): void => {
    if (!webgl2Supported()) {
      canvas.replaceWith(fallbackImage('seeview__canvas'));
      loading.textContent = t.noWebgl;
      loading.classList.add('is-static');
      return;
    }
    try {
      view = new RayTracerView(canvas, {
        fov: FOV,
        maxPixelRatio: 1.5,
        onReady: () => { loading.hidden = true; },
        onQuality: () => renderReadouts(),
      });
    } catch {
      canvas.replaceWith(fallbackImage('seeview__canvas'));
      loading.textContent = t.noWebgl;
      return;
    }
    if (window.innerWidth < 700) view.setBaseScale(0.7);
    request();
    new IntersectionObserver((entries) => {
      if (!view) return;
      if (entries.some((e) => e.isIntersecting)) view.start();
      else view.stop();
    }).observe(stage);
  };
  new IntersectionObserver((entries, obs) => {
    if (entries.some((e) => e.isIntersecting)) { obs.disconnect(); init(); }
  }, { rootMargin: '800px 0px' }).observe(section);
  return section;
}

/**
 * Parameter controls for "Ditt maskhål": presets, family selector, sliders and unit
 * switch. The same component is used in the builder section and in the floating panel.
 */
import { sv } from '../content/sv';
import { PARAM_RANGES, PRESETS, type PresetId, type ShapeParams, type WormholeParams } from '../physics';
import { formatFixed, formatLengthMeters } from './format';
import { tex } from './math';
import { R0_SI_MAX, R0_SI_MIN, defaultShape, sameParams, type Store } from './state';

export interface SliderDef {
  readonly label: string;
  readonly min: number;
  readonly max: number;
  readonly step: number;
  readonly decimals: number;
  readonly get: () => number;
  readonly set: (v: number) => void;
  readonly show?: (v: number) => string;
  /** Plain-language explanation shown under the slider. */
  readonly hint?: string;
}

let uid = 0;

export function makeSlider(def: SliderDef): { el: HTMLElement; sync: () => void } {
  const id = `sl${uid++}`;
  const el = document.createElement('div');
  el.className = 'slider';
  const label = document.createElement('label');
  label.htmlFor = id;
  label.textContent = def.label;
  const out = document.createElement('output');
  out.htmlFor = id;
  const input = document.createElement('input');
  input.type = 'range';
  input.id = id;
  input.min = String(def.min);
  input.max = String(def.max);
  input.step = String(def.step);
  const show = def.show ?? ((v: number) => formatFixed(v, def.decimals));
  const sync = (): void => {
    const v = def.get();
    input.value = String(v);
    out.textContent = show(v);
    const frac = (v - def.min) / (def.max - def.min);
    input.style.setProperty('--fill', `${Math.min(1, Math.max(0, frac)) * 100}%`);
  };
  input.addEventListener('input', () => def.set(Number(input.value)));
  const head = document.createElement('div');
  head.className = 'slider__head';
  head.append(label, out);
  el.append(head, input);
  if (def.hint) {
    const hint = document.createElement('p');
    hint.className = 'slider__hint';
    hint.textContent = def.hint;
    el.append(hint);
  }
  sync();
  return { el, sync };
}

function shapeSliders(store: Store, shape: ShapeParams): SliderDef[] {
  const p = (): ShapeParams => store.state.params.shape;
  const withShape = (s: ShapeParams): WormholeParams => ({ ...store.state.params, shape: s });
  switch (shape.family) {
    case 'B1': {
      const r = PARAM_RANGES.B1.gamma;
      return [
        {
          label: sv.controls.shapeParams.gamma, hint: sv.controls.hints.gamma, min: r.min, max: r.max, step: 0.01, decimals: 2,
          get: () => { const s = p(); return s.family === 'B1' ? s.gamma : r.default; },
          set: (v) => store.set({ params: withShape({ family: 'B1', gamma: v }) }),
        },
      ];
    }
    case 'B2': {
      const rm = PARAM_RANGES.B2.M;
      const rg = PARAM_RANGES.B2.gamma;
      return [
        {
          label: sv.controls.shapeParams.M, hint: sv.controls.hints.M, min: rm.min, max: rm.max, step: 0.005, decimals: 3,
          get: () => { const s = p(); return s.family === 'B2' ? s.M : rm.default; },
          set: (v) => { const s = p(); store.set({ params: withShape({ family: 'B2', M: v, gamma: s.family === 'B2' ? s.gamma : rg.default }) }); },
        },
        {
          label: sv.controls.shapeParams.gamma, hint: sv.controls.hints.gamma, min: rg.min, max: rg.max, step: 0.01, decimals: 2,
          get: () => { const s = p(); return s.family === 'B2' ? s.gamma : rg.default; },
          set: (v) => { const s = p(); store.set({ params: withShape({ family: 'B2', M: s.family === 'B2' ? s.M : rm.default, gamma: v }) }); },
        },
      ];
    }
    case 'B3': {
      const r = PARAM_RANGES.B3.a;
      return [
        {
          label: sv.controls.shapeParams.a, hint: sv.controls.hints.a, min: r.min, max: r.max, step: 0.01, decimals: 2,
          get: () => { const s = p(); return s.family === 'B3' ? s.a : r.default; },
          set: (v) => store.set({ params: withShape({ family: 'B3', a: v }) }),
        },
      ];
    }
  }
}

const FAMILY_TEX: Record<string, string> = {
  B1: String.raw`b(r)=r_0\left(\frac{r_0}{r}\right)^{\gamma}`,
  B2: String.raw`b(r)=2M+(r_0-2M)\left(\frac{r_0}{r}\right)^{\gamma}`,
  B3: String.raw`b(r)=r_0+a\,r_0\ln\frac{r}{r_0}`,
};
const PHI_TEX = String.raw`\Phi(r)=-A\left(\frac{r_0}{r}\right)^{n}`;

export function createControls(store: Store, host: HTMLElement, name: string): void {
  host.classList.add('ctl');
  host.innerHTML = '';

  // Presets
  const presetBox = document.createElement('div');
  presetBox.className = 'ctl__group';
  presetBox.innerHTML = `<p class="ctl__title">${sv.controls.presets}</p>`;
  const presetRow = document.createElement('div');
  presetRow.className = 'presets';
  const presetButtons = new Map<PresetId, HTMLButtonElement>();
  const ORDER: readonly PresetId[] = ['mtWithMass', 'ellis', 'positiveThroatDensity', 'invalidNoFlareOut'];
  const card = (title: string, desc: string, onClick: () => void): HTMLButtonElement => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'preset';
    b.innerHTML = `<span class="preset__name">${title}</span><span class="preset__desc">${desc}</span>`;
    b.addEventListener('click', onClick);
    presetRow.append(b);
    return b;
  };
  for (const id of ORDER) {
    presetButtons.set(id, card(sv.controls.presetNames[id], sv.controls.presetDesc[id], () => store.set({ params: PRESETS[id] })));
  }
  const schwButton = name === 'bygg'
    ? card(sv.controls.schwarzschild, sv.controls.schwarzschildDesc, () => store.set({ schwarzschild: true }))
    : null;
  schwButton?.classList.add('preset--no');
  presetBox.append(presetRow);

  // Family
  const familyBox = document.createElement('fieldset');
  familyBox.className = 'ctl__group';
  familyBox.innerHTML = `<legend class="ctl__title">${sv.controls.family}</legend><p class="ctl__hint">${sv.controls.hints.family}</p>`;
  const familyRow = document.createElement('div');
  familyRow.className = 'seg seg--stack';
  const radios = new Map<string, HTMLInputElement>();
  for (const f of ['B1', 'B2', 'B3'] as const) {
    const lab = document.createElement('label');
    lab.className = 'seg__item';
    const input = document.createElement('input');
    input.type = 'radio';
    input.name = `${name}-family`;
    input.value = f;
    input.addEventListener('change', () => {
      if (store.state.params.shape.family !== f) {
        store.set({ params: { ...store.state.params, shape: defaultShape(f) } });
      }
    });
    radios.set(f, input);
    lab.append(input, Object.assign(document.createElement('span'), { textContent: sv.controls.familyNames[f] }));
    familyRow.append(lab);
  }
  const familyEq = document.createElement('div');
  familyEq.className = 'ctl__eq';
  const shapeBox = document.createElement('div');
  shapeBox.className = 'sliders';
  familyBox.append(familyRow, familyEq, shapeBox);

  // Redshift
  const phiBox = document.createElement('fieldset');
  phiBox.className = 'ctl__group';
  phiBox.innerHTML = `<legend class="ctl__title">${sv.controls.redshift}</legend><p class="ctl__hint">${sv.controls.hints.redshift}</p><div class="ctl__eq">${tex(PHI_TEX)}</div>`;
  const phiSliders = document.createElement('div');
  phiSliders.className = 'sliders';
  phiBox.append(phiSliders);
  const rr = PARAM_RANGES.redshift;
  const setPhi = (A: number, n: number): void => store.set({ params: { ...store.state.params, redshift: { A, n } } });
  const phiDefs: SliderDef[] = [
    { label: sv.controls.redshiftParams.A, hint: sv.controls.hints.A, min: rr.A.min, max: rr.A.max, step: 0.01, decimals: 2,
      get: () => store.state.params.redshift.A, set: (v) => setPhi(v, store.state.params.redshift.n) },
    { label: sv.controls.redshiftParams.n, hint: sv.controls.hints.n, min: rr.n.min, max: rr.n.max, step: 0.01, decimals: 2,
      get: () => store.state.params.redshift.n, set: (v) => setPhi(store.state.params.redshift.A, v) },
  ];
  const phiCtl = phiDefs.map(makeSlider);
  phiSliders.append(...phiCtl.map((c) => c.el));

  // Throat radius and units
  const unitBox = document.createElement('fieldset');
  unitBox.className = 'ctl__group';
  unitBox.innerHTML = `<legend class="ctl__title">${sv.controls.units}</legend>`;
  const unitRow = document.createElement('div');
  unitRow.className = 'seg';
  const unitRadios = new Map<string, HTMLInputElement>();
  for (const [value, text] of [['geo', sv.controls.unitGeo], ['si', sv.controls.unitSi]] as const) {
    const lab = document.createElement('label');
    lab.className = 'seg__item';
    const input = document.createElement('input');
    input.type = 'radio';
    input.name = `${name}-unit`;
    input.value = value;
    input.addEventListener('change', () => store.set({ unit: value }));
    unitRadios.set(value, input);
    lab.append(input, Object.assign(document.createElement('span'), { textContent: text }));
    unitRow.append(lab);
  }
  const unitHint = document.createElement('p');
  unitHint.className = 'ctl__hint';
  const lo = Math.log10(R0_SI_MIN);
  const hi = Math.log10(R0_SI_MAX);
  const r0Ctl = makeSlider({
    label: sv.controls.r0, hint: sv.controls.hints.r0, min: lo, max: hi, step: 0.01, decimals: 2,
    get: () => Math.log10(store.state.r0SI),
    set: (v) => store.set({ r0SI: Math.pow(10, v) }),
    show: (v) => formatLengthMeters(Math.pow(10, v)),
  });
  unitBox.append(unitRow, unitHint, r0Ctl.el);

  const more = document.createElement('details');
  more.className = 'ctl__more';
  more.innerHTML = `<summary>${sv.controls.more}</summary><p class="ctl__hint">${sv.controls.moreHint}</p>`;
  more.append(familyBox, phiBox, unitBox);
  host.append(presetBox, more);

  let builtFamily = '';
  let shapeCtl: { el: HTMLElement; sync: () => void }[] = [];
  const sync = (): void => {
    const { params, unit } = store.state;
    const f = params.shape.family;
    if (f !== builtFamily) {
      builtFamily = f;
      shapeCtl = shapeSliders(store, params.shape).map(makeSlider);
      shapeBox.replaceChildren(...shapeCtl.map((c) => c.el));
      familyEq.innerHTML = tex(FAMILY_TEX[f] ?? '');
    }
    for (const c of shapeCtl) c.sync();
    for (const c of phiCtl) c.sync();
    r0Ctl.sync();
    for (const [k, r] of radios) r.checked = k === f;
    for (const [k, r] of unitRadios) r.checked = k === unit;
    const schw = store.state.schwarzschild;
    for (const [id, b] of presetButtons) b.setAttribute('aria-pressed', String(!schw && sameParams(params, PRESETS[id])));
    schwButton?.setAttribute('aria-pressed', String(schw));
    unitHint.textContent = unit === 'geo' ? sv.controls.unitHintGeo : sv.controls.unitHintSi;
  };
  sync();
  store.subscribe(sync);
}

/** Small shared form widgets (segmented radio group, button). */
let uid = 0;

export interface SegOption<T extends string> {
  readonly value: T;
  readonly label: string;
}

/** Segmented radio group. `sync` updates the checked state from outside. */
export function makeSeg<T extends string>(
  label: string,
  options: readonly SegOption<T>[],
  onChange: (v: T) => void,
): { el: HTMLElement; sync: (v: T) => void } {
  const name = `seg${uid++}`;
  const el = document.createElement('div');
  el.className = 'seg seg--inline';
  el.setAttribute('role', 'radiogroup');
  el.setAttribute('aria-label', label);
  const lab = document.createElement('span');
  lab.className = 'seg__label';
  lab.textContent = label;
  el.append(lab);
  const inputs = new Map<T, HTMLInputElement>();
  for (const o of options) {
    const item = document.createElement('label');
    item.className = 'seg__item';
    const input = document.createElement('input');
    input.type = 'radio';
    input.name = name;
    input.value = o.value;
    input.addEventListener('change', () => onChange(o.value));
    inputs.set(o.value, input);
    const span = document.createElement('span');
    span.textContent = o.label;
    item.append(input, span);
    el.append(item);
  }
  return { el, sync: (v) => { for (const [k, i] of inputs) i.checked = k === v; } };
}

export function makeButton(text: string, onClick: () => void, variant: 'primary' | 'ghost' = 'ghost'): HTMLButtonElement {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = `btn btn--${variant}`;
  b.textContent = text;
  b.addEventListener('click', onClick);
  return b;
}

/**
 * Small canvas plotting module: thin lines, exact axes, Swedish tick labels,
 * shaded regions, markers and a hover read-out. No dependencies.
 */
import { formatNumber, superscript } from './format';

export interface PlotSeries {
  readonly label: string;
  readonly color: string;
  readonly x: ArrayLike<number>;
  readonly y: ArrayLike<number>;
  readonly width?: number;
  readonly dash?: readonly number[];
}

export interface PlotShade {
  readonly from: number;
  readonly to: number;
  readonly color: string;
  readonly label?: string;
}

export interface PlotMarker {
  readonly x: number;
  readonly label: string;
}

export interface PlotHLine {
  readonly y: number;
  readonly label: string;
  readonly color?: string;
}

export interface PlotSpec {
  readonly series: readonly PlotSeries[];
  readonly xLabel: string;
  readonly yLabel: string;
  readonly xRange: readonly [number, number];
  /** Linear range, or for a log axis the range of the values themselves (not their logarithms). */
  readonly yRange?: readonly [number, number];
  /** Logarithmic y axis: values ≤ 0 are left out (gaps). */
  readonly yLog?: boolean;
  /** Lowest decade shown on a log axis, below the data (default: data minimum). */
  readonly yLogFloor?: number;
  readonly shades?: readonly PlotShade[];
  readonly markers?: readonly PlotMarker[];
  readonly hlines?: readonly PlotHLine[];
}

/** Tick label for a decade 10^k on a log axis: plain for small exponents, else "10ᵏ". */
export function decadeLabel(k: number): string {
  if (k >= -2 && k <= 3) return tickLabel(Math.pow(10, k), k < 0 ? Math.pow(10, k) : 1);
  return `10${superscript(k)}`;
}

/** "Nice" tick positions (steps of 1, 2 or 5 · 10^k) covering [min, max]. */
export function niceTicks(min: number, max: number, target = 6): number[] {
  if (!(max > min)) return [min];
  const raw = (max - min) / target;
  const mag = Math.pow(10, Math.floor(Math.log10(raw)));
  const norm = raw / mag;
  const step = (norm < 1.5 ? 1 : norm < 3.5 ? 2 : norm < 7.5 ? 5 : 10) * mag;
  const ticks: number[] = [];
  const first = Math.ceil(min / step - 1e-9);
  for (let k = first; k * step <= max + step * 1e-9; k++) ticks.push(Number((k * step).toPrecision(12)));
  return ticks;
}

/** Tick label with decimal comma and true minus sign; decimals follow the tick step. */
export function tickLabel(v: number, step: number): string {
  const decimals = step >= 1 ? 0 : Math.min(6, Math.ceil(-Math.log10(step) - 1e-9));
  const s = Math.abs(v).toFixed(decimals).replace('.', ',');
  return v < 0 && Number(s.replace(',', '.')) !== 0 ? `−${s}` : s;
}

/** Common decimal exponent for a y axis, or 0 when the numbers are readable as they are. */
export function axisExponent(maxAbs: number): number {
  if (!(maxAbs > 0) || !Number.isFinite(maxAbs)) return 0;
  const e = Math.floor(Math.log10(maxAbs));
  return e < -2 || e > 3 ? e : 0;
}

const GRID = 'rgba(236, 231, 223, 0.09)';
const AXIS = 'rgba(236, 231, 223, 0.45)';
const TEXT = '#9a958c';
const FONT = '12px Manrope, system-ui, sans-serif';

function dataRange(series: readonly PlotSeries[], x0: number, x1: number): [number, number] {
  let lo = Infinity;
  let hi = -Infinity;
  for (const s of series) {
    for (let i = 0; i < s.x.length; i++) {
      const x = s.x[i] ?? NaN;
      const y = s.y[i] ?? NaN;
      if (x < x0 || x > x1 || !Number.isFinite(y)) continue;
      if (y < lo) lo = y;
      if (y > hi) hi = y;
    }
  }
  if (!Number.isFinite(lo)) return [-1, 1];
  if (hi - lo < 1e-12 * Math.max(1, Math.abs(hi))) {
    const pad = Math.max(0.1, Math.abs(hi) * 0.1);
    return [lo - pad, hi + pad];
  }
  const pad = (hi - lo) * 0.08;
  return [lo - pad, hi + pad];
}

export class Plot {
  private readonly canvas = document.createElement('canvas');
  private readonly legend = document.createElement('ul');
  private readonly tip = document.createElement('div');
  private spec: PlotSpec | null = null;
  private hoverX: number | null = null;
  private cursorX: number | null = null;
  private layout = { left: 0, top: 0, width: 0, height: 0, x0: 0, x1: 1, y0: 0, y1: 1, scale: 1 };

  constructor(
    private readonly host: HTMLElement,
    ariaLabel: string,
    heightPx = 300,
  ) {
    host.classList.add('plot');
    this.canvas.setAttribute('role', 'img');
    this.canvas.setAttribute('aria-label', ariaLabel);
    this.canvas.style.height = `${heightPx}px`;
    this.legend.className = 'plot__legend';
    this.tip.className = 'plot__tip';
    this.tip.hidden = true;
    host.append(this.canvas, this.tip, this.legend);
    new ResizeObserver(() => this.draw()).observe(host);
    void document.fonts?.ready.then(() => this.draw());
    this.canvas.addEventListener('pointermove', (e) => this.onMove(e));
    this.canvas.addEventListener('pointerleave', () => {
      this.hoverX = null;
      this.tip.hidden = true;
      this.draw();
    });
  }

  update(spec: PlotSpec): void {
    this.spec = spec;
    this.legend.innerHTML = '';
    for (const s of spec.series) {
      const li = document.createElement('li');
      const sw = document.createElement('span');
      sw.className = 'plot__swatch';
      sw.style.background = s.color;
      li.append(sw, document.createTextNode(s.label));
      this.legend.append(li);
    }
    this.draw();
  }

  /** A vertical line that follows something moving (e.g. the traveler); null hides it. */
  setCursor(x: number | null): void {
    if (x === this.cursorX) return;
    this.cursorX = x;
    this.draw();
  }

  private onMove(e: PointerEvent): void {
    if (!this.spec) return;
    const rect = this.canvas.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const { left, width, x0, x1 } = this.layout;
    if (px < left || px > left + width) return;
    this.hoverX = x0 + ((px - left) / width) * (x1 - x0);
    this.draw();
    const lines = [`${this.spec.xLabel.split(' ')[0] ?? 'x'} = ${formatNumber(this.hoverX, 3)}`];
    for (const s of this.spec.series) {
      let best = 0;
      let bd = Infinity;
      for (let i = 0; i < s.x.length; i++) {
        const d = Math.abs((s.x[i] ?? 0) - this.hoverX);
        if (d < bd) {
          bd = d;
          best = i;
        }
      }
      lines.push(`${s.label}: ${formatNumber(s.y[best] ?? NaN, 3)}`);
    }
    this.tip.textContent = lines.join('\n');
    this.tip.hidden = false;
    const tipX = Math.min(px + 14, rect.width - 150);
    this.tip.style.left = `${Math.max(0, tipX)}px`;
    this.tip.style.top = `${Math.max(0, e.clientY - rect.top - 10)}px`;
  }

  private draw(): void {
    const spec = this.spec;
    if (!spec) return;
    const cssW = this.host.clientWidth;
    const cssH = this.canvas.clientHeight;
    if (cssW === 0 || cssH === 0) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.round(cssW * dpr);
    this.canvas.height = Math.round(cssH * dpr);
    const ctx = this.canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cssW, cssH);

    const [x0, x1] = spec.xRange;
    const log = spec.yLog === true;
    const ty = (y: number): number => (log ? (y > 0 ? Math.log10(y) : NaN) : y);
    const series: PlotSeries[] = log
      ? spec.series.map((s) => ({ ...s, y: Array.from(s.y as ArrayLike<number>, ty) }))
      : [...spec.series];
    let [yLo, yHi] = spec.yRange ? [ty(spec.yRange[0]), ty(spec.yRange[1])] : dataRange(series, x0, x1);
    if (log) {
      for (const hl of spec.hlines ?? []) {
        yLo = Math.min(yLo, ty(hl.y) - 0.5);
        yHi = Math.max(yHi, ty(hl.y) + 0.5);
      }
      if (spec.yLogFloor !== undefined) yLo = Math.min(yLo, Math.log10(spec.yLogFloor));
      yLo = Math.floor(yLo);
      yHi = Math.ceil(yHi);
      if (yHi - yLo < 2) yHi = yLo + 2;
    }
    const exp = log ? 0 : axisExponent(Math.max(Math.abs(yLo), Math.abs(yHi)));
    const scale = Math.pow(10, -exp);
    const sy0 = yLo * scale;
    const sy1 = yHi * scale;

    const left = 58;
    const right = 14;
    const top = 14;
    const bottom = 40;
    const w = cssW - left - right;
    const h = cssH - top - bottom;
    this.layout = { left, top, width: w, height: h, x0, x1, y0: yLo, y1: yHi, scale };
    const X = (x: number): number => left + ((x - x0) / (x1 - x0)) * w;
    const Y = (ys: number): number => top + (1 - (ys - sy0) / (sy1 - sy0)) * h;

    ctx.font = FONT;

    // Shaded regions
    for (const sh of spec.shades ?? []) {
      const a = X(Math.max(sh.from, x0));
      const b = X(Math.min(sh.to, x1));
      if (b <= a) continue;
      ctx.fillStyle = sh.color;
      ctx.fillRect(a, top, b - a, h);
      if (sh.label) {
        ctx.fillStyle = 'rgba(232, 150, 128, 0.95)';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        ctx.fillText(sh.label, Math.min(Math.max((a + b) / 2, left + 36), left + w - 36), top + 6);
      }
    }

    // Grid and ticks
    const xt = niceTicks(x0, x1, Math.max(3, Math.floor(w / 90)));
    let yt = niceTicks(sy0, sy1, Math.max(3, Math.floor(h / 55)));
    if (log) {
      const span = sy1 - sy0;
      const every = Math.max(1, Math.ceil(span / Math.max(3, Math.floor(h / 40))));
      yt = [];
      for (let k = Math.ceil(sy0); k <= sy1; k += every) yt.push(k);
    }
    const xStep = xt.length > 1 ? (xt[1] ?? 0) - (xt[0] ?? 0) : 1;
    const yStep = yt.length > 1 ? (yt[1] ?? 0) - (yt[0] ?? 0) : 1;
    ctx.lineWidth = 1;
    ctx.fillStyle = TEXT;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    for (const t of xt) {
      const px = Math.round(X(t)) + 0.5;
      ctx.strokeStyle = GRID;
      ctx.beginPath();
      ctx.moveTo(px, top);
      ctx.lineTo(px, top + h);
      ctx.stroke();
      ctx.fillText(tickLabel(t, xStep), px, top + h + 6);
    }
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    for (const t of yt) {
      const py = Math.round(Y(t)) + 0.5;
      ctx.strokeStyle = !log && Math.abs(t) < yStep * 1e-6 ? AXIS : GRID;
      ctx.beginPath();
      ctx.moveTo(left, py);
      ctx.lineTo(left + w, py);
      ctx.stroke();
      ctx.fillText(log ? decadeLabel(t) : tickLabel(t, yStep), left - 8, py);
    }

    // Horizontal reference lines
    for (const hl of spec.hlines ?? []) {
      const yv = ty(hl.y) * scale;
      if (!(yv >= sy0 && yv <= sy1)) continue;
      const py = Math.round(Y(yv)) + 0.5;
      ctx.strokeStyle = hl.color ?? 'rgba(227, 196, 143, 0.8)';
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.moveTo(left, py);
      ctx.lineTo(left + w, py);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = hl.color ?? '#e3c48f';
      ctx.textAlign = 'right';
      ctx.textBaseline = 'bottom';
      ctx.fillText(hl.label, left + w - 4, py - 3);
    }

    // Frame
    ctx.strokeStyle = AXIS;
    ctx.beginPath();
    ctx.moveTo(left + 0.5, top);
    ctx.lineTo(left + 0.5, top + h + 0.5);
    ctx.lineTo(left + w, top + h + 0.5);
    ctx.stroke();

    // Markers
    for (const m of spec.markers ?? []) {
      if (m.x < x0 || m.x > x1) continue;
      const px = Math.round(X(m.x)) + 0.5;
      ctx.strokeStyle = 'rgba(227, 196, 143, 0.75)';
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(px, top);
      ctx.lineTo(px, top + h);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#e3c48f';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'bottom';
      ctx.fillText(m.label, px + 6, top + h - 6);
    }

    // Series (clipped to the plot area)
    ctx.save();
    ctx.beginPath();
    ctx.rect(left, top, w, h);
    ctx.clip();
    for (const s of series) {
      ctx.strokeStyle = s.color;
      ctx.lineWidth = s.width ?? 1.6;
      ctx.setLineDash([...(s.dash ?? [])]);
      ctx.beginPath();
      let pen = false;
      for (let i = 0; i < s.x.length; i++) {
        const x = s.x[i] ?? NaN;
        const y = s.y[i] ?? NaN;
        if (!Number.isFinite(x) || !Number.isFinite(y)) {
          pen = false;
          continue;
        }
        const px = X(x);
        const py = Y(y * scale);
        if (pen) ctx.lineTo(px, py);
        else ctx.moveTo(px, py);
        pen = true;
      }
      ctx.stroke();
    }
    ctx.restore();
    ctx.setLineDash([]);

    // Cursor
    if (this.cursorX !== null && this.cursorX >= x0 && this.cursorX <= x1) {
      const px = Math.round(X(this.cursorX)) + 0.5;
      ctx.strokeStyle = 'rgba(227, 196, 143, 0.9)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(px, top);
      ctx.lineTo(px, top + h);
      ctx.stroke();
      ctx.lineWidth = 1;
    }

    // Hover line
    if (this.hoverX !== null) {
      const px = Math.round(X(this.hoverX)) + 0.5;
      ctx.strokeStyle = 'rgba(236, 231, 223, 0.35)';
      ctx.beginPath();
      ctx.moveTo(px, top);
      ctx.lineTo(px, top + h);
      ctx.stroke();
    }

    // Axis labels
    ctx.fillStyle = TEXT;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillText(spec.xLabel, left + w / 2, cssH - 2);
    ctx.save();
    ctx.translate(13, top + h / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText(exp === 0 ? spec.yLabel : `${spec.yLabel} (× 10${superscript(exp)})`, 0, -12);
    ctx.restore();
  }
}

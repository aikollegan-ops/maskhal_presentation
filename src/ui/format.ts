/**
 * Swedish number formatting (decimal comma, scientific notation with
 * superscript exponents, e.g. "4,8 · 10³⁶"). Pure functions, no DOM.
 */

const SUPERSCRIPT: Record<string, string> = {
  '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴',
  '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹', '-': '⁻',
};

export function superscript(n: number): string {
  return String(n)
    .split('')
    .map((ch) => SUPERSCRIPT[ch] ?? ch)
    .join('');
}

const MINUS = '−';

/**
 * Format x with `digits` significant digits. Values with |x| in [1e−3, 1e4) are
 * written plainly ("0,013", "2,5"); others in scientific notation ("4,8 · 10³⁶").
 */
export function formatNumber(x: number, digits = 2): string {
  if (!Number.isFinite(x)) return Number.isNaN(x) ? '–' : x > 0 ? '∞' : `${MINUS}∞`;
  if (x === 0) return '0';
  const sign = x < 0 ? MINUS : '';
  const ax = Math.abs(x);
  const rounded = Number(ax.toPrecision(digits));
  if (rounded >= 1e-3 && rounded < 1e4) {
    return sign + rounded.toString().replace('.', ',');
  }
  const [mant = '', exp = '0'] = ax.toExponential(digits - 1).split('e');
  return `${sign}${mant.replace('.', ',')} · 10${superscript(Number(exp))}`;
}

/** Number followed by a unit, separated by a non-breaking space. */
export function formatWithUnit(x: number, unit: string, digits = 2): string {
  return `${formatNumber(x, digits)}\u00a0${unit}`;
}

/** Fixed number of decimals with decimal comma and a true minus sign. */
export function formatFixed(x: number, decimals: number): string {
  const s = Math.abs(x).toFixed(decimals).replace('.', ',');
  return x < 0 && Number(s.replace(',', '.')) !== 0 ? `${MINUS}${s}` : s;
}

/** A length given in metres, written in m or km. */
export function formatLengthMeters(m: number): string {
  return m < 1000 ? formatWithUnit(m, 'm', 3) : formatWithUnit(m / 1000, 'km', 3);
}

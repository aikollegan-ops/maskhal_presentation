// CPU mirror of the black-body colour shift in skyShaders.ts (shiftColor). Keep the two in sync.
// A pixel is treated as black-body light; its colour temperature T comes from the blue/red ratio.
// Light shifted by a frequency factor D is black-body light at D·T (I_ν/ν³ is invariant), so each
// channel is multiplied by B(λ, D·T)/B(λ, T).

export const HCK = 1.4388e7; // hc/k in nm·K
export const CHANNEL_NM = [610, 550, 465] as const;
export const T_MIN = 1500;
export const T_MAX = 60000;

type Rgb = readonly [number, number, number];

/** B(λ, T·D)/B(λ, T) for x = hc/(λkT), written so that nothing overflows for small D. */
export function planckRatio(x: number, D: number): number {
  const xs = x / D;
  return (Math.exp(x - xs) * (1 - Math.exp(-x))) / Math.max(1 - Math.exp(-xs), 1e-30);
}

/** Planck B_λ up to a constant. */
export function planckLambda(lambdaNm: number, T: number): number {
  return 1 / (lambdaNm ** 5 * Math.expm1(HCK / (lambdaNm * T)));
}

/** Blue/red ratio B(465 nm, T)/B(610 nm, T). */
export function bbRatio(T: number): number {
  const xr = HCK / (610 * T);
  const xb = HCK / (465 * T);
  return (610 / 465) ** 5 * Math.exp(xr - xb) * (1 - Math.exp(-xr)) / (1 - Math.exp(-xb));
}

/** Colour temperature from the blue/red ratio, by bisection in log T (18 steps, as in the shader). */
export function colourTemperature(c: Rgb): number {
  const target = (c[2] + 1e-6) / (c[0] + 1e-6);
  if (target <= bbRatio(T_MIN)) return T_MIN;
  if (target >= bbRatio(T_MAX)) return T_MAX;
  let lo = Math.log(T_MIN);
  let hi = Math.log(T_MAX);
  for (let k = 0; k < 18; k++) {
    const mid = 0.5 * (lo + hi);
    if (bbRatio(Math.exp(mid)) < target) lo = mid;
    else hi = mid;
  }
  return Math.exp(0.5 * (lo + hi));
}

/** Shifted colour (before the display tone mapping). */
export function shiftColour(c: Rgb, D: number): [number, number, number] {
  if (Math.abs(D - 1) < 1e-5 || c[0] + c[1] + c[2] < 1e-6) return [c[0], c[1], c[2]];
  const T = colourTemperature(c);
  return [0, 1, 2].map((i) => c[i as 0 | 1 | 2] * planckRatio(HCK / ((CHANNEL_NM[i] as number) * T), D)) as [number, number, number];
}

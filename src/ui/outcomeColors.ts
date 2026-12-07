import type { Outcome } from '../physics';

export const OUTCOME_COLOR: Readonly<Record<Outcome, string>> = {
  through: '#e3c48f',
  back: '#7fa8d6',
  orbiting: '#e0806c',
};

export function hexToRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

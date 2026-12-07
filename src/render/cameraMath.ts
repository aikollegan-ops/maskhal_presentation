/**
 * Camera and sky orientation for the ray tracer, and the camera-distance slider mapping.
 * Pure functions (no WebGL), shared by the shader set-up, the CPU fallback renderer and tests.
 *
 * World frame: +Z points from the wormhole towards the camera's angular position, so the
 * direction towards the throat is −Z on both sides. Y is up. Matrices are 3×3, column-major.
 */
export type Mat3 = Float32Array;

export function rotY(a: number): Mat3 {
  const c = Math.cos(a), s = Math.sin(a);
  return Float32Array.of(c, 0, -s, 0, 1, 0, s, 0, c);
}

export function rotX(a: number): Mat3 {
  const c = Math.cos(a), s = Math.sin(a);
  return Float32Array.of(1, 0, 0, 0, c, s, 0, -s, c);
}

/** a · b for column-major 3×3 matrices. */
export function mul3(a: Mat3, b: Mat3): Mat3 {
  const o = new Float32Array(9);
  for (let col = 0; col < 3; col++) {
    for (let row = 0; row < 3; row++) {
      let s = 0;
      for (let k = 0; k < 3; k++) s += (a[k * 3 + row] as number) * (b[col * 3 + k] as number);
      o[col * 3 + row] = s;
    }
  }
  return o;
}

export function apply3(m: Mat3, v: readonly [number, number, number]): [number, number, number] {
  return [
    (m[0] as number) * v[0] + (m[3] as number) * v[1] + (m[6] as number) * v[2],
    (m[1] as number) * v[0] + (m[4] as number) * v[1] + (m[7] as number) * v[2],
    (m[2] as number) * v[0] + (m[5] as number) * v[1] + (m[8] as number) * v[2],
  ];
}

/** Camera orientation: yaw about Y, then pitch about the camera's x axis. yaw = pitch = 0 looks at the throat (−Z). */
export function viewMatrix(yaw: number, pitch: number): Mat3 {
  return mul3(rotY(yaw), rotX(pitch));
}

/**
 * Rotation from the world frame to the sky frame. Turning the sky about Y is the same as the
 * camera orbiting the wormhole while it keeps looking at the throat (spherical symmetry), so it
 * needs no new table.
 */
export function skyMatrix(theta: number, tilt: number): Mat3 {
  return mul3(rotX(tilt), rotY(theta));
}

/** Range of the camera-distance slider (proper distance l_c in r0, both sides). */
export const LC_MAX = 100;
export const LC_MIN = 0.05;
const LC_K = 5;

/** Slider position x ∈ [−1, 1] → l_c. Fine steps near the throat; x = 0 gives +LC_MIN (never exactly the throat). */
export function lcFromSlider(x: number): number {
  const ax = Math.min(1, Math.abs(x));
  const mag = LC_MIN + (LC_MAX - LC_MIN) * (Math.sinh(LC_K * ax) / Math.sinh(LC_K));
  return x < 0 ? -mag : mag;
}

export function sliderFromLc(l: number): number {
  const mag = Math.min(LC_MAX, Math.max(LC_MIN, Math.abs(l)));
  const ax = Math.asinh(((mag - LC_MIN) / (LC_MAX - LC_MIN)) * Math.sinh(LC_K)) / LC_K;
  return l < 0 ? -ax : ax;
}

/**
 * Direction in the sky frame for a world-frame viewing direction d and a table value ψ
 * (same formula as the fragment shader): the ray leaves in the plane of d and the radial axis,
 * at angle ψ from the camera's angular position (+Z).
 */
export function skyDirectionWorld(d: readonly [number, number, number], psi: number): [number, number, number] {
  const perp = Math.hypot(d[0], d[1]);
  const ex = perp > 1e-12 ? d[0] / perp : 1;
  const ey = perp > 1e-12 ? d[1] / perp : 0;
  return [Math.sin(psi) * ex, Math.sin(psi) * ey, Math.cos(psi)];
}

/** α: angle between d and the direction towards the throat (−Z). */
export function alphaOfDirection(d: readonly [number, number, number]): number {
  return Math.atan2(Math.hypot(d[0], d[1]), -d[2]);
}

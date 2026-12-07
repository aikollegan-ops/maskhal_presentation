/**
 * Screen-space thick polylines for Three.js (plain GL lines are 1 px wide).
 * Each segment becomes a quad that is widened in clip space; `progress` reveals
 * every polyline from its start (t = 0) to its end (t = 1) with a bright head.
 */
import {
  BufferAttribute, BufferGeometry, DoubleSide, Mesh, ShaderMaterial, Vector2,
} from 'three';

export interface Polyline {
  /** Flat xyz points. Non-finite points break the line. */
  readonly points: ArrayLike<number>;
  readonly color: readonly [number, number, number];
}

const VERT = /* glsl */ `
attribute vec3 aOther;
attribute vec3 aColor;
attribute float aSide;
attribute float aT;
uniform vec2 uRes;
uniform float uWidth;
varying vec3 vColor;
varying float vT;
void main() {
  vec4 a = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  vec4 b = projectionMatrix * modelViewMatrix * vec4(aOther, 1.0);
  vec2 na = a.xy / a.w;
  vec2 nb = b.xy / b.w;
  vec2 d = (nb - na) * uRes;
  float len = max(length(d), 1e-4);
  d /= len;
  vec2 n = vec2(-d.y, d.x);
  // Push the end outwards by half a width so consecutive segments overlap.
  vec2 off = (n * aSide - d) * (uWidth / uRes);
  gl_Position = vec4((na + off) * a.w, a.z, a.w);
  vColor = aColor;
  vT = aT;
}`;

const FRAG = /* glsl */ `
uniform float uProgress;
uniform float uAlpha;
uniform float uHead;
varying vec3 vColor;
varying float vT;
void main() {
  if (vT > uProgress) discard;
  float head = uHead > 0.0 ? smoothstep(uProgress - uHead, uProgress, vT) : 0.0;
  gl_FragColor = vec4(mix(vColor, vec3(1.0), 0.75 * head), uAlpha);
}`;

export class ThickLines {
  readonly mesh: Mesh;
  private readonly material: ShaderMaterial;

  constructor(opts: { width: number; alpha?: number; head?: number; depthTest?: boolean }) {
    this.material = new ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: FRAG,
      transparent: true,
      side: DoubleSide,
      depthTest: opts.depthTest ?? false,
      depthWrite: false,
      uniforms: {
        uRes: { value: new Vector2(1, 1) },
        uWidth: { value: opts.width },
        uProgress: { value: 1 },
        uAlpha: { value: opts.alpha ?? 1 },
        uHead: { value: opts.head ?? 0 },
      },
    });
    this.mesh = new Mesh(new BufferGeometry(), this.material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 10;
  }

  setResolution(w: number, h: number): void {
    (this.material.uniforms.uRes?.value as Vector2).set(w, h);
  }

  setWidth(px: number): void {
    (this.material.uniforms.uWidth as { value: number }).value = px;
  }

  setProgress(p: number): void {
    (this.material.uniforms.uProgress as { value: number }).value = p;
  }

  setPolylines(lines: readonly Polyline[]): void {
    let segs = 0;
    for (const l of lines) segs += Math.max(0, Math.floor(l.points.length / 3) - 1);
    const pos = new Float32Array(segs * 4 * 3);
    const other = new Float32Array(segs * 4 * 3);
    const col = new Float32Array(segs * 4 * 3);
    const side = new Float32Array(segs * 4);
    const tt = new Float32Array(segs * 4);
    const idx = new Uint32Array(segs * 6);
    let s = 0;
    for (const line of lines) {
      const p = line.points;
      const n = Math.floor(p.length / 3);
      for (let i = 0; i + 1 < n; i++) {
        const a = [p[3 * i] as number, p[3 * i + 1] as number, p[3 * i + 2] as number] as const;
        const b = [p[3 * i + 3] as number, p[3 * i + 4] as number, p[3 * i + 5] as number] as const;
        if (!a.every(Number.isFinite) || !b.every(Number.isFinite)) continue;
        const ta = i / (n - 1);
        const tb = (i + 1) / (n - 1);
        // v0, v1 at A (sides −1, +1); v2, v3 at B with reversed direction (sides +1, −1).
        const verts = [
          [a, b, -1, ta], [a, b, 1, ta], [b, a, 1, tb], [b, a, -1, tb],
        ] as const;
        for (let k = 0; k < 4; k++) {
          const [own, oth, sd, t] = verts[k] as readonly [readonly number[], readonly number[], number, number];
          const o = (s * 4 + k) * 3;
          pos.set(own, o);
          other.set(oth, o);
          col.set(line.color, o);
          side[s * 4 + k] = sd;
          tt[s * 4 + k] = t;
        }
        const v = s * 4;
        idx.set([v, v + 1, v + 2, v + 1, v + 3, v + 2], s * 6);
        s++;
      }
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(pos.subarray(0, s * 12), 3));
    g.setAttribute('aOther', new BufferAttribute(other.subarray(0, s * 12), 3));
    g.setAttribute('aColor', new BufferAttribute(col.subarray(0, s * 12), 3));
    g.setAttribute('aSide', new BufferAttribute(side.subarray(0, s * 4), 1));
    g.setAttribute('aT', new BufferAttribute(tt.subarray(0, s * 4), 1));
    g.setIndex(new BufferAttribute(idx.subarray(0, s * 6), 1));
    this.mesh.geometry.dispose();
    this.mesh.geometry = g;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.material.dispose();
  }
}

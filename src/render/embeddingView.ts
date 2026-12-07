/**
 * Three.js view of the embedding surface (brief §2.2.4) and, optionally, geodesics drawn on it (§2.2.5).
 *
 * Scene coordinates: x = r cos φ, y = z (height, Sida A up), z = r sin φ. Units are r0.
 * Orbit camera written here (drag to rotate, buttons or keys to zoom) so that wheel and
 * one-finger scrolling still move the page.
 */
import {
  AdditiveBlending, BufferAttribute, BufferGeometry, DoubleSide, LineBasicMaterial, LineSegments, Mesh,
  PerspectiveCamera, Points, PointsMaterial, Scene, ShaderMaterial, Vector3, WebGLRenderer,
} from 'three';
import { normalizeValue, rampColor, type Rgb, type ScaleMode } from './colorScale';
import type { SurfaceData } from './surfaceData';
import { ThickLines, type Polyline } from './thickLines';

export interface ViewLabels {
  readonly sideA: string;
  readonly sideB: string;
  readonly throat: string;
  readonly zoomIn: string;
  readonly zoomOut: string;
  readonly reset: string;
  readonly aria: string;
  readonly hint: string;
}

export interface SurfaceStyle {
  /** 'nec': colour by |ρ + p_r|; 'sides': one cool colour for Sida A, one warm for Sida B. */
  readonly palette: 'nec' | 'sides';
  readonly scale: ScaleMode;
  readonly decades: number;
}

const SIDE_A: Rgb = [0.2, 0.37, 0.55];
const SIDE_B: Rgb = [0.58, 0.4, 0.2];
const MERIDIANS = 24;
const RING_LINES = 16;
const SEGMENTS = 96;

const SURFACE_VERT = /* glsl */ `
attribute vec3 color;
varying vec3 vColor;
varying vec3 vN;
varying vec3 vView;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vColor = color;
  vN = normalize(normalMatrix * normal);
  vView = normalize(-mv.xyz);
  gl_Position = projectionMatrix * mv;
}`;

const SURFACE_FRAG = /* glsl */ `
uniform float uOpacity;
varying vec3 vColor;
varying vec3 vN;
varying vec3 vView;
void main() {
  float d = abs(dot(normalize(vN), normalize(vView)));
  vec3 c = vColor * (0.42 + 0.58 * pow(d, 0.7)) + vec3(0.9, 0.78, 0.55) * 0.10 * pow(1.0 - d, 3.0);
  gl_FragColor = vec4(c, uOpacity);
}`;

function mulberry32(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface Sheet {
  readonly mesh: Mesh;
  readonly meridians: LineSegments;
  readonly rings: LineSegments;
  /** Ring index of each drawn ring line, in order. */
  readonly ringIdx: number[];
}

function buildSheet(data: SurfaceData, sign: 1 | -1, style: SurfaceStyle, opacity: number): Sheet {
  const n = data.n;
  const M = SEGMENTS;
  const stride = M + 1;
  const pos = new Float32Array(n * stride * 3);
  const nor = new Float32Array(n * stride * 3);
  const col = new Float32Array(n * stride * 3);
  for (let i = 0; i < n; i++) {
    const r = data.r[i] as number;
    const y = sign * (data.z[i] as number);
    const a = data.drdu[i] as number;
    const c = sign * (data.dzdu[i] as number);
    let rgb: Rgb;
    if (style.palette === 'nec') rgb = rampColor(normalizeValue(data.value[i] as number, data.maxValue, style.scale, style.decades));
    else rgb = sign > 0 ? SIDE_A : SIDE_B;
    for (let j = 0; j <= M; j++) {
      const phi = (2 * Math.PI * j) / M;
      const cp = Math.cos(phi);
      const sp = Math.sin(phi);
      const o = (i * stride + j) * 3;
      pos[o] = r * cp; pos[o + 1] = y; pos[o + 2] = r * sp;
      // Normal ∝ (−c cos φ, a, −c sin φ) from T_φ × T_u, flipped on Sida B so it points outward.
      const len = Math.hypot(a, c) || 1;
      const s = sign;
      nor[o] = (-c * cp * s) / len; nor[o + 1] = (a * s) / len; nor[o + 2] = (-c * sp * s) / len;
      col[o] = rgb[0]; col[o + 1] = rgb[1]; col[o + 2] = rgb[2];
    }
  }
  const idx = new Uint32Array((n - 1) * M * 6);
  let k = 0;
  for (let i = 0; i < n - 1; i++) {
    for (let j = 0; j < M; j++) {
      const v00 = i * stride + j;
      const v01 = v00 + 1;
      const v10 = v00 + stride;
      const v11 = v10 + 1;
      idx[k++] = v00; idx[k++] = v10; idx[k++] = v01;
      idx[k++] = v01; idx[k++] = v10; idx[k++] = v11;
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(pos, 3));
  g.setAttribute('normal', new BufferAttribute(nor, 3));
  g.setAttribute('color', new BufferAttribute(col, 3));
  g.setIndex(new BufferAttribute(idx, 1));
  const mat = new ShaderMaterial({
    vertexShader: SURFACE_VERT,
    fragmentShader: SURFACE_FRAG,
    uniforms: { uOpacity: { value: opacity } },
    transparent: true,
    side: DoubleSide,
  });
  const mesh = new Mesh(g, mat);

  // Meridians (ordered by ring, so the draw range reveals from the throat outwards).
  const step = Math.floor(M / MERIDIANS);
  const mp = new Float32Array((n - 1) * MERIDIANS * 6);
  let m = 0;
  for (let i = 0; i < n - 1; i++) {
    for (let q = 0; q < MERIDIANS; q++) {
      const j = q * step;
      for (const ii of [i, i + 1]) {
        const o = (ii * stride + j) * 3;
        mp[m++] = pos[o] as number; mp[m++] = pos[o + 1] as number; mp[m++] = pos[o + 2] as number;
      }
    }
  }
  const mg = new BufferGeometry();
  mg.setAttribute('position', new BufferAttribute(mp, 3));

  const ringIdx: number[] = [];
  for (let q = 0; q < RING_LINES; q++) ringIdx.push(Math.round((q * (n - 1)) / (RING_LINES - 1)));
  const rp = new Float32Array(ringIdx.length * M * 6);
  let p = 0;
  for (const i of ringIdx) {
    for (let j = 0; j < M; j++) {
      for (const jj of [j, j + 1]) {
        const o = (i * stride + jj) * 3;
        rp[p++] = pos[o] as number; rp[p++] = pos[o + 1] as number; rp[p++] = pos[o + 2] as number;
      }
    }
  }
  const rg = new BufferGeometry();
  rg.setAttribute('position', new BufferAttribute(rp, 3));
  const lineMat = new LineBasicMaterial({ color: 0xf2f0ea, transparent: true, opacity: 0.2 });
  return { mesh, meridians: new LineSegments(mg, lineMat), rings: new LineSegments(rg, lineMat), ringIdx };
}

export class EmbeddingView {
  private readonly host: HTMLElement;
  private readonly canvas: HTMLCanvasElement;
  private readonly renderer: WebGLRenderer;
  private readonly scene = new Scene();
  private readonly camera = new PerspectiveCamera(38, 1, 0.05, 2000);
  private readonly labels: ViewLabels;
  private readonly labelEls: { a: HTMLElement; b: HTMLElement; t: HTMLElement };
  private readonly reduced: boolean;

  private sheets: Sheet[] = [];
  private data: SurfaceData | null = null;
  private readonly throatRing = new ThickLines({ width: 2.4, alpha: 1 });
  private readonly throatGlow = new ThickLines({ width: 9, alpha: 0.18 });
  private readonly paths = new ThickLines({ width: 2.6, alpha: 0.95, head: 0.05 });
  private readonly stars: Points;

  private az = 0.7;
  private el = 0.42;
  private dist = 10;
  private fitDist = 10;
  private userZoomed = false;
  private userMoved = false;
  private autoRotate: boolean;
  private reveal = 1;
  private revealAnim: { start: number; dur: number } | null = null;
  private visible = false;
  private onScreen = false;
  private raf = 0;
  private last = 0;
  private dirty = true;
  private ro: ResizeObserver;
  private io: IntersectionObserver;
  private drag: { id: number; x: number; y: number; touch: boolean } | null = null;
  private dpr = 1;
  private width = 1;
  private height = 1;

  constructor(host: HTMLElement, labels: ViewLabels, opts: { autoRotate: boolean }) {
    this.host = host;
    this.labels = labels;
    this.reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.autoRotate = opts.autoRotate && !this.reduced;
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'view__canvas';
    this.canvas.tabIndex = 0;
    this.canvas.setAttribute('role', 'img');
    this.canvas.setAttribute('aria-label', `${labels.aria} ${labels.hint}`);
    this.renderer = new WebGLRenderer({ canvas: this.canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
    this.renderer.setClearColor(0x000000, 0);

    host.classList.add('view');
    host.append(this.canvas);
    this.labelEls = {
      a: this.makeLabel(labels.sideA, 'a'),
      b: this.makeLabel(labels.sideB, 'b'),
      t: this.makeLabel(labels.throat, 't'),
    };
    host.append(this.makeToolbar());

    // Background stars, fixed seed so the picture is reproducible.
    const rng = mulberry32(7);
    const sp = new Float32Array(900 * 3);
    for (let i = 0; i < 900; i++) {
      const rad = 60 + 140 * rng();
      const th = Math.acos(2 * rng() - 1);
      const ph = 2 * Math.PI * rng();
      sp[3 * i] = rad * Math.sin(th) * Math.cos(ph);
      sp[3 * i + 1] = rad * Math.cos(th);
      sp[3 * i + 2] = rad * Math.sin(th) * Math.sin(ph);
    }
    const sg = new BufferGeometry();
    sg.setAttribute('position', new BufferAttribute(sp, 3));
    this.stars = new Points(sg, new PointsMaterial({ color: 0xcfd8e8, size: 0.9, sizeAttenuation: false, transparent: true, opacity: 0.55, blending: AdditiveBlending, depthWrite: false }));
    this.scene.add(this.stars, this.throatGlow.mesh, this.throatRing.mesh, this.paths.mesh);

    this.canvas.addEventListener('pointerdown', this.onPointerDown);
    this.canvas.addEventListener('pointermove', this.onPointerMove);
    this.canvas.addEventListener('pointerup', this.onPointerUp);
    this.canvas.addEventListener('pointercancel', this.onPointerUp);
    this.canvas.addEventListener('keydown', this.onKey);
    this.canvas.addEventListener('webglcontextlost', (e) => e.preventDefault());
    this.canvas.addEventListener('webglcontextrestored', () => { this.dirty = true; });
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(host);
    this.io = new IntersectionObserver(([entry]) => {
      this.onScreen = entry?.isIntersecting ?? false;
      this.updateRunning();
    }, { rootMargin: '80px' });
    this.io.observe(host);
    document.addEventListener('visibilitychange', this.updateRunning);
    this.resize();
  }

  private makeLabel(text: string, kind: string): HTMLElement {
    const el = document.createElement('span');
    el.className = `view__label view__label--${kind}`;
    el.textContent = text;
    el.setAttribute('aria-hidden', 'true');
    this.host.append(el);
    return el;
  }

  private makeToolbar(): HTMLElement {
    const bar = document.createElement('div');
    bar.className = 'view__tools';
    const mk = (text: string, label: string, fn: () => void): void => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = text;
      b.setAttribute('aria-label', label);
      b.title = label;
      b.addEventListener('click', fn);
      bar.append(b);
    };
    mk('+', this.labels.zoomIn, () => this.zoom(0.8));
    mk('−', this.labels.zoomOut, () => this.zoom(1.25));
    mk('⟲', this.labels.reset, () => this.resetCamera());
    return bar;
  }

  // ---------- Public API ----------

  setSurface(data: SurfaceData, style: SurfaceStyle, opts: { opacity?: number } = {}): void {
    this.data = data;
    for (const s of this.sheets) {
      this.scene.remove(s.mesh, s.meridians, s.rings);
      s.mesh.geometry.dispose();
      (s.mesh.material as ShaderMaterial).dispose();
      s.meridians.geometry.dispose();
      s.rings.geometry.dispose();
      (s.meridians.material as LineBasicMaterial).dispose();
    }
    const opacity = opts.opacity ?? 0.93;
    this.sheets = [buildSheet(data, 1, style, opacity), buildSheet(data, -1, style, opacity)];
    for (const s of this.sheets) this.scene.add(s.mesh, s.meridians, s.rings);

    // Throat ring: circle r = r0 at height 0.
    const pts: number[] = [];
    for (let j = 0; j <= 128; j++) {
      const phi = (2 * Math.PI * j) / 128;
      pts.push(Math.cos(phi), 0, Math.sin(phi));
    }
    const poly: Polyline = { points: pts, color: [0.89, 0.77, 0.56] };
    this.throatRing.setPolylines([poly]);
    this.throatGlow.setPolylines([poly]);

    const Rb = Math.hypot(data.rEnd, data.zEnd);
    this.fitDist = (1.12 * Rb) / Math.tan((this.camera.fov * Math.PI) / 360) / Math.min(1, this.camera.aspect);
    this.camera.near = Math.max(0.02, Rb * 0.01);
    this.camera.far = Rb * 80;
    this.camera.updateProjectionMatrix();
    if (!this.userZoomed) this.dist = this.fitDist;
    this.applyReveal();
    this.dirty = true;
  }

  setPaths(lines: readonly Polyline[]): void {
    this.paths.setPolylines(lines);
    this.dirty = true;
  }

  setPathProgress(p: number): void {
    this.paths.setProgress(p);
    this.dirty = true;
  }

  /** Grow the surface outwards from the throat (instant under reduced motion). */
  playReveal(duration = 2200): void {
    if (this.reduced) {
      this.reveal = 1;
    } else {
      this.reveal = 0;
      this.revealAnim = { start: performance.now(), dur: duration };
    }
    this.applyReveal();
    this.updateRunning();
  }

  resetCamera(): void {
    this.az = 0.7;
    this.el = 0.42;
    this.userZoomed = false;
    this.dist = this.fitDist;
    this.dirty = true;
  }

  zoom(factor: number): void {
    this.userZoomed = true;
    this.dist = Math.min(this.fitDist * 4, Math.max(this.fitDist * 0.15, this.dist * factor));
    this.dirty = true;
    this.userMoved = true;
  }

  dispose(): void {
    cancelAnimationFrame(this.raf);
    this.ro.disconnect();
    this.io.disconnect();
    document.removeEventListener('visibilitychange', this.updateRunning);
    this.renderer.dispose();
  }

  // ---------- Internals ----------

  private applyReveal(): void {
    if (!this.data) return;
    const n = this.data.n;
    const shown = Math.max(1, Math.ceil(this.reveal * (n - 1)));
    const M = SEGMENTS;
    for (const s of this.sheets) {
      s.mesh.geometry.setDrawRange(0, shown * M * 6);
      s.meridians.geometry.setDrawRange(0, shown * MERIDIANS * 2);
      const rings = s.ringIdx.filter((i) => i <= shown).length;
      s.rings.geometry.setDrawRange(0, rings * M * 2);
    }
    this.dirty = true;
  }

  private resize(): void {
    const w = Math.max(1, this.host.clientWidth);
    const h = Math.max(1, this.host.clientHeight);
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.width = w;
    this.height = h;
    this.renderer.setPixelRatio(this.dpr);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    for (const t of [this.throatRing, this.throatGlow, this.paths]) t.setResolution(w * this.dpr, h * this.dpr);
    this.throatRing.setWidth(2.4 * this.dpr);
    this.throatGlow.setWidth(9 * this.dpr);
    this.paths.setWidth(2.8 * this.dpr);
    if (this.data) {
      const Rb = Math.hypot(this.data.rEnd, this.data.zEnd);
      this.fitDist = (1.12 * Rb) / Math.tan((this.camera.fov * Math.PI) / 360) / Math.min(1, this.camera.aspect);
      if (!this.userZoomed) this.dist = this.fitDist;
    }
    this.dirty = true;
  }

  private readonly updateRunning = (): void => {
    const should = this.onScreen && !document.hidden;
    if (should && !this.visible) {
      this.visible = true;
      this.last = performance.now();
      this.raf = requestAnimationFrame(this.frame);
    } else if (!should && this.visible) {
      this.visible = false;
      cancelAnimationFrame(this.raf);
    }
  };

  private readonly frame = (now: number): void => {
    if (!this.visible) return;
    const dt = Math.min(0.1, (now - this.last) / 1000);
    this.last = now;
    if (this.revealAnim) {
      const t = Math.min(1, (now - this.revealAnim.start) / this.revealAnim.dur);
      this.reveal = 1 - Math.pow(1 - t, 3);
      this.applyReveal();
      if (t >= 1) this.revealAnim = null;
    }
    if (this.autoRotate && !this.userMoved && !this.drag) {
      this.az += 0.11 * dt;
      this.dirty = true;
    }
    if (!this.userZoomed && Math.abs(this.dist - this.fitDist) > 1e-3 * this.fitDist) {
      this.dist += (this.fitDist - this.dist) * Math.min(1, dt * 6);
      this.dirty = true;
    }
    if (this.dirty) {
      this.dirty = false;
      this.render();
    }
    this.raf = requestAnimationFrame(this.frame);
  };

  private render(): void {
    const ce = Math.cos(this.el);
    this.camera.position.set(this.dist * ce * Math.sin(this.az), this.dist * Math.sin(this.el), this.dist * ce * Math.cos(this.az));
    this.camera.lookAt(0, 0, 0);
    this.camera.updateMatrixWorld();
    this.renderer.render(this.scene, this.camera);
    this.placeLabels();
  }

  private placeLabels(): void {
    if (!this.data) return;
    const { rEnd, zEnd } = this.data;
    const put = (el: HTMLElement, v: Vector3, dx = 0, dy = 0): void => {
      const p = v.clone().project(this.camera);
      const x = (p.x * 0.5 + 0.5) * this.width + dx;
      const y = (-p.y * 0.5 + 0.5) * this.height + dy;
      el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -50%)`;
      el.style.opacity = p.z < 1 ? '1' : '0';
    };
    put(this.labelEls.a, new Vector3(0, zEnd * 1.0, rEnd), 0, -14);
    put(this.labelEls.b, new Vector3(0, -zEnd * 1.0, rEnd), 0, 14);
    put(this.labelEls.t, new Vector3(1, 0, 0), 34, 0);
  }

  private readonly onPointerDown = (e: PointerEvent): void => {
    this.canvas.setPointerCapture(e.pointerId);
    this.drag = { id: e.pointerId, x: e.clientX, y: e.clientY, touch: e.pointerType === 'touch' };
    this.userMoved = true;
  };

  private readonly onPointerMove = (e: PointerEvent): void => {
    if (!this.drag || e.pointerId !== this.drag.id) return;
    const dx = e.clientX - this.drag.x;
    const dy = e.clientY - this.drag.y;
    this.drag.x = e.clientX;
    this.drag.y = e.clientY;
    this.az -= dx * 0.007;
    if (!this.drag.touch) this.el = Math.min(1.5, Math.max(-1.5, this.el + dy * 0.007));
    this.dirty = true;
  };

  private readonly onPointerUp = (e: PointerEvent): void => {
    if (this.drag && e.pointerId === this.drag.id) this.drag = null;
  };

  private readonly onKey = (e: KeyboardEvent): void => {
    const step = 0.12;
    switch (e.key) {
      case 'ArrowLeft': this.az += step; break;
      case 'ArrowRight': this.az -= step; break;
      case 'ArrowUp': this.el = Math.min(1.5, this.el + step); break;
      case 'ArrowDown': this.el = Math.max(-1.5, this.el - step); break;
      case '+': case '=': this.zoom(0.85); break;
      case '-': case '_': this.zoom(1.18); break;
      case '0': this.resetCamera(); break;
      default: return;
    }
    e.preventDefault();
    this.userMoved = true;
    this.dirty = true;
  };
}

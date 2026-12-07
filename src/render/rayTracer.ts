/**
 * WebGL2 ray tracer (brief §1.10 points 3–6). Raw WebGL2 rather than Three.js: one full-screen
 * triangle and two programs need no scene graph, the hero then does not wait for the Three.js
 * chunk, and float textures and context loss are handled directly.
 *
 * Per pixel the fragment shader computes α (angle to the throat) and the azimuth around the
 * radial axis, looks up (side, ψ) in the table texture, rebuilds the sky direction and samples
 * sky A or sky B (or the coordinate grid). The table only changes with the wormhole or the
 * camera distance; looking around and orbiting only change uniforms.
 */
import type { GpuRayTable } from './rayTableClient';
import { FULLSCREEN_VERT, SKY_FRAG, TRACE_FRAG } from './skyShaders';
import { mul3, skyMatrix, viewMatrix, type Mat3 } from './cameraMath';

/** x → −x: a camera on Sida B facing the throat (see draw()). */
const MIRROR_X: Mat3 = Float32Array.of(-1, 0, 0, 0, 1, 0, 0, 0, 1);

/** Motion and table blending for the first-person flight (brief §1.10 point 7). */
export interface FlightLook {
  /** Speed v as a fraction of c (aberration); 0 switches it off. */
  readonly v: number;
  /** Apply the Doppler factor D to the colours. */
  readonly doppler: boolean;
}

export interface RayViewOptions {
  /** Field of view across the shorter side of the canvas (radians). */
  readonly fov: number;
  /** Upper bound for device pixel ratio × scale (keeps fill rate sane on high-DPI screens). */
  readonly maxPixelRatio?: number;
  /** Called once per animation frame before drawing (for camera animation). */
  readonly onFrame?: (timeMs: number, dtMs: number) => void;
  /** Called when the automatic quality level changes (1 = full resolution). */
  readonly onQuality?: (level: number) => void;
  /** Called the first time a frame with skies and a table has been drawn. */
  readonly onReady?: () => void;
}

/** Quality steps (render scale relative to the base); the brief allows down to 0.5. */
export const QUALITY_STEPS = [1, 0.85, 0.7, 0.6, 0.5] as const;
const SLOW_FRAME_MS = 25;
const SLOW_FOR_MS = 2000;

export function webgl2Supported(): boolean {
  try {
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2');
    if (!gl) return false;
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return true;
  } catch {
    return false;
  }
}

function compile(gl: WebGL2RenderingContext, type: number, src: string): WebGLShader {
  const sh = gl.createShader(type);
  if (!sh) throw new Error('createShader failed');
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS) && !gl.isContextLost()) {
    throw new Error(`shader compile: ${gl.getShaderInfoLog(sh) ?? ''}`);
  }
  return sh;
}

function link(gl: WebGL2RenderingContext, vs: string, fs: string): WebGLProgram {
  const p = gl.createProgram();
  gl.attachShader(p, compile(gl, gl.VERTEX_SHADER, vs));
  gl.attachShader(p, compile(gl, gl.FRAGMENT_SHADER, fs));
  gl.bindAttribLocation(p, 0, 'aPos');
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) {
    throw new Error(`program link: ${gl.getProgramInfoLog(p) ?? ''}`);
  }
  return p;
}

interface GlState {
  readonly gl: WebGL2RenderingContext;
  readonly trace: WebGLProgram;
  readonly vao: WebGLVertexArrayObject;
  readonly skyA: WebGLTexture;
  readonly skyB: WebGLTexture;
  readonly table: WebGLTexture;
  readonly table2: WebGLTexture;
  readonly u: Record<string, WebGLUniformLocation | null>;
}

const TABLE_WIDTH = 1024;

export class RayTracerView {
  private st: GlState | null = null;
  private table: GpuRayTable | null = null;
  private tableUploaded = false;
  private table2: GpuRayTable | null = null;
  private uploaded: [GpuRayTable | null, GpuRayTable | null] = [null, null];
  private mix = 0;
  private flight: FlightLook | null = null;
  private yaw = 0;
  private pitch = 0;
  private skyTheta = 0;
  private skyTilt = 0;
  private grid = false;
  private shift = 1;
  private fade = 1;
  private dirty = true;
  private running = false;
  private raf = 0;
  private lastT = 0;
  private slowSince = -1;
  private qualityIdx = 0;
  private baseScale = 1;
  private readyFired = false;
  private lost = false;
  private readonly ro: ResizeObserver;

  constructor(
    readonly canvas: HTMLCanvasElement,
    private readonly opts: RayViewOptions,
  ) {
    this.init();
    canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      this.lost = true;
      this.st = null;
      this.tableUploaded = false;
      this.uploaded = [null, null];
    });
    canvas.addEventListener('webglcontextrestored', () => {
      this.lost = false;
      this.init();
      this.dirty = true;
    });
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(canvas);
    this.resize();
  }

  /** Throws if WebGL2 is unavailable (caller shows the fallback). */
  private init(): void {
    const gl = this.canvas.getContext('webgl2', { antialias: false, alpha: false, depth: false, preserveDrawingBuffer: false });
    if (!gl) throw new Error('WebGL2 unavailable');
    const trace = link(gl, FULLSCREEN_VERT, TRACE_FRAG);
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    // One triangle covering the screen.
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

    const small = Math.min(window.innerWidth, window.innerHeight) < 700;
    const size = Math.min(small ? 512 : 1024, gl.getParameter(gl.MAX_CUBE_MAP_TEXTURE_SIZE) as number);
    const t0 = performance.now();
    const skyA = this.makeSky(gl, vao, 0, size);
    const skyB = this.makeSky(gl, vao, 1, size);
    if (import.meta.env.DEV) {
      gl.finish();
      console.info(`[ray] skies ${size}² generated in ${(performance.now() - t0).toFixed(0)} ms`);
    }

    const makeTableTex = (): WebGLTexture => {
      const tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      return tex;
    };
    const table = makeTableTex();
    const table2 = makeTableTex();

    const names = [
      'uTable', 'uTable2', 'uSkyA', 'uSkyB', 'uSegA', 'uSegB', 'uSegCount', 'uSegA2', 'uSegB2', 'uSegCount2',
      'uMix', 'uFlip1', 'uFlip2', 'uView', 'uSkyRot', 'uTanHalf', 'uGrid', 'uShift', 'uFade', 'uVel', 'uMove', 'uDoppler',
    ];
    const u: Record<string, WebGLUniformLocation | null> = {};
    for (const n of names) u[n] = gl.getUniformLocation(trace, n);
    gl.useProgram(trace);
    gl.uniform1i(u.uTable ?? null, 0);
    gl.uniform1i(u.uSkyA ?? null, 1);
    gl.uniform1i(u.uSkyB ?? null, 2);
    gl.uniform1i(u.uTable2 ?? null, 3);
    this.st = { gl, trace, vao, skyA, skyB, table, table2, u };
    this.uploaded = [null, null];
    if (this.table) this.uploadTable();
  }

  private makeSky(gl: WebGL2RenderingContext, vao: WebGLVertexArrayObject, which: 0 | 1, size: number): WebGLTexture {
    const half = gl.getExtension('EXT_color_buffer_float') !== null;
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_CUBE_MAP, tex);
    const levels = Math.floor(Math.log2(size)) + 1;
    gl.texStorage2D(gl.TEXTURE_CUBE_MAP, levels, half ? gl.RGBA16F : gl.RGBA8, size, size);
    gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const prog = link(gl, FULLSCREEN_VERT, SKY_FRAG);
    gl.useProgram(prog);
    gl.uniform1f(gl.getUniformLocation(prog, 'uSize'), size);
    gl.uniform1i(gl.getUniformLocation(prog, 'uSky'), which);
    const uFace = gl.getUniformLocation(prog, 'uFace');
    const fb = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.viewport(0, 0, size, size);
    gl.bindVertexArray(vao);
    for (let f = 0; f < 6; f++) {
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_CUBE_MAP_POSITIVE_X + f, tex, 0);
      gl.uniform1i(uFace, f);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.deleteFramebuffer(fb);
    gl.deleteProgram(prog);
    gl.bindTexture(gl.TEXTURE_CUBE_MAP, tex);
    gl.generateMipmap(gl.TEXTURE_CUBE_MAP);
    return tex;
  }

  private uploadSlot(slot: 0 | 1, t: GpuRayTable): void {
    const st = this.st;
    if (!st || this.uploaded[slot] === t) return;
    const { gl } = st;
    const rows = Math.ceil(t.plan.n / TABLE_WIDTH);
    const data = new Float32Array(rows * TABLE_WIDTH * 2);
    for (let i = 0; i < t.plan.n; i++) {
      const s = t.side[i] as number;
      data[2 * i] = s === 0 ? 0 : (t.psi[i] as number);
      data[2 * i + 1] = s;
    }
    gl.activeTexture(slot === 0 ? gl.TEXTURE0 : gl.TEXTURE3);
    gl.bindTexture(gl.TEXTURE_2D, slot === 0 ? st.table : st.table2);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG32F, TABLE_WIDTH, rows, 0, gl.RG, gl.FLOAT, data);
    const segA = new Float32Array(12);
    const segB = new Float32Array(12);
    t.plan.segments.forEach((sg, k) => {
      segA.set([sg.a0, sg.a1, sg.i0, sg.count], 4 * k);
      segB.set([sg.mode === 'none' ? 0 : sg.mode === 'left' ? 1 : 2, sg.trapped ? 1 : 0, sg.dMin, sg.d1], 4 * k);
    });
    gl.useProgram(st.trace);
    const sfx = slot === 0 ? '' : '2';
    gl.uniform4fv(st.u[`uSegA${sfx}`] ?? null, segA);
    gl.uniform4fv(st.u[`uSegB${sfx}`] ?? null, segB);
    gl.uniform1i(st.u[`uSegCount${sfx}`] ?? null, t.plan.segments.length);
    this.uploaded[slot] = t;
  }

  private uploadTable(): void {
    if (!this.st || !this.table) return;
    this.uploadSlot(0, this.table);
    if (this.table2 && this.mix > 0) this.uploadSlot(1, this.table2);
    this.tableUploaded = true;
  }

  setTable(t: GpuRayTable): void {
    this.table = t;
    this.table2 = null;
    this.mix = 0;
    this.flight = null;
    this.uploadTable();
    this.dirty = true;
  }

  /**
   * First-person flight: show the blend of two static-observer tables (weight `mix` on the second)
   * with aberration and Doppler for a traveler moving towards decreasing l. In this mode yaw = pitch = 0
   * looks along the direction of motion, and the view frame is the traveler's own (continuous through
   * the throat); each table's world frame (+Z = outward on its own side) is reached by flipping z on Sida B.
   */
  setFlight(t1: GpuRayTable, t2: GpuRayTable, mix: number, look: FlightLook): void {
    this.table = t1;
    this.table2 = t2;
    this.mix = Math.min(1, Math.max(0, mix));
    this.flight = look;
    this.uploadTable();
    this.dirty = true;
  }

  get currentTable(): GpuRayTable | null {
    return this.table;
  }

  setView(yaw: number, pitch: number): void {
    this.yaw = yaw;
    this.pitch = Math.max(-1.5, Math.min(1.5, pitch));
    this.dirty = true;
  }

  get view(): { yaw: number; pitch: number } {
    return { yaw: this.yaw, pitch: this.pitch };
  }

  setSky(theta: number, tilt: number): void {
    this.skyTheta = theta;
    this.skyTilt = tilt;
    this.dirty = true;
  }

  setGrid(on: boolean): void {
    this.grid = on;
    this.dirty = true;
  }

  /** Frequency factor applied to all incoming light (1 = no shift). */
  setShift(factor: number): void {
    this.shift = factor;
    this.dirty = true;
  }

  setFade(f: number): void {
    this.fade = f;
    this.dirty = true;
  }

  get quality(): number {
    return QUALITY_STEPS[this.qualityIdx] ?? 1;
  }

  /** Base render scale (e.g. lower on phones); the automatic quality multiplies it. */
  setBaseScale(s: number): void {
    this.baseScale = s;
    this.resize();
  }

  private resize(): void {
    const dpr = Math.min(window.devicePixelRatio || 1, this.opts.maxPixelRatio ?? 1.5);
    const scale = dpr * this.baseScale * this.quality;
    const w = Math.max(1, Math.round(this.canvas.clientWidth * scale));
    const h = Math.max(1, Math.round(this.canvas.clientHeight * scale));
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
    this.dirty = true;
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    this.lastT = performance.now();
    this.slowSince = -1;
    const loop = (t: number): void => {
      if (!this.running) return;
      const dt = t - this.lastT;
      this.lastT = t;
      this.opts.onFrame?.(t, dt);
      if (this.dirty) {
        this.draw();
        this.trackSpeed(t, dt);
      } else {
        this.slowSince = -1;
      }
      this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
  }

  stop(): void {
    this.running = false;
    cancelAnimationFrame(this.raf);
  }

  /** Lower the render scale step by step while frames take longer than 25 ms for 2 s (brief §7). */
  private trackSpeed(t: number, dt: number): void {
    if (dt > 250 || dt <= 0) return; // tab switch or first frame
    if (dt > SLOW_FRAME_MS) {
      if (this.slowSince < 0) this.slowSince = t;
      else if (t - this.slowSince > SLOW_FOR_MS && this.qualityIdx < QUALITY_STEPS.length - 1) {
        this.qualityIdx++;
        this.slowSince = -1;
        this.resize();
        this.opts.onQuality?.(this.quality);
      }
    } else {
      this.slowSince = -1;
    }
  }

  /** Draw now (also used for single frames when not animating). */
  draw(): void {
    const st = this.st;
    if (!st || this.lost || !this.table || !this.tableUploaded) return;
    const { gl, u } = st;
    this.dirty = false;
    const w = this.canvas.width;
    const h = this.canvas.height;
    gl.viewport(0, 0, w, h);
    gl.useProgram(st.trace);
    gl.bindVertexArray(st.vao);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, st.table);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_CUBE_MAP, st.skyA);
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_CUBE_MAP, st.skyB);
    gl.activeTexture(gl.TEXTURE3);
    gl.bindTexture(gl.TEXTURE_2D, st.table2);
    const t = Math.tan(this.opts.fov / 2);
    const tx = w >= h ? (t * w) / h : t;
    const ty = w >= h ? t : (t * h) / w;
    gl.uniform2f(u.uTanHalf ?? null, tx, ty);
    const fl = this.flight;
    const t2 = this.table2;
    // A static camera on Sida B facing the throat: the frame (x, y, z) with z outward on Sida B has
    // the opposite handedness to the traveler's frame carried through the throat, so mirror x
    // to show the view a real camera there would see (not its mirror image).
    let view = viewMatrix(this.yaw, this.pitch);
    if (!fl && this.table.plan.cameraSide < 0) view = mul3(MIRROR_X, view);
    gl.uniformMatrix3fv(u.uView ?? null, false, view);
    gl.uniform1f(u.uMix ?? null, fl && t2 ? this.mix : 0);
    gl.uniform3f(u.uFlip1 ?? null, 1, 1, fl ? this.table.plan.cameraSide : 1);
    gl.uniform3f(u.uFlip2 ?? null, 1, 1, fl && t2 ? t2.plan.cameraSide : 1);
    gl.uniform1f(u.uVel ?? null, fl ? fl.v : 0);
    gl.uniform3f(u.uMove ?? null, 0, 0, -1);
    gl.uniform1i(u.uDoppler ?? null, fl?.doppler ? 1 : 0);
    gl.uniformMatrix3fv(u.uSkyRot ?? null, false, skyMatrix(this.skyTheta, this.skyTilt) as Mat3);
    gl.uniform1i(u.uGrid ?? null, this.grid ? 1 : 0);
    gl.uniform1f(u.uShift ?? null, this.shift);
    gl.uniform1f(u.uFade ?? null, this.fade);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (!this.readyFired) {
      this.readyFired = true;
      this.opts.onReady?.();
    }
  }

  dispose(): void {
    this.stop();
    this.ro.disconnect();
    this.st?.gl.getExtension('WEBGL_lose_context')?.loseContext();
    this.st = null;
  }
}

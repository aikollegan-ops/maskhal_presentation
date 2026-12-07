/**
 * Vite plugin: renders the static fallback image (brief §7) at build time with the CPU ray tracer,
 * for the Ellis wormhole seen from the hero's starting position, and serves it in dev mode.
 */
import type { Plugin } from 'vite';
import { PRESETS, buildRadialMap, buildRayTable, makeWormhole } from '../src/physics';
import { renderGridImage } from '../src/render/cpuRender';
import { FALLBACK_FILE } from '../src/ui/sections/rayShared';

interface Zlib {
  deflateSync(data: Uint8Array, opts?: { level: number }): Uint8Array;
}

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (const b of bytes) c = (CRC_TABLE[(c ^ b) & 0xff] as number) ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length);
  const dv = new DataView(out.buffer);
  dv.setUint32(0, data.length);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(data, 8);
  dv.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)));
  return out;
}

/** Minimal PNG encoder (8-bit RGB, filter 0). */
export function encodePng(zlib: Zlib, rgba: Uint8ClampedArray, width: number, height: number): Uint8Array {
  const raw = new Uint8Array(height * (1 + 3 * width));
  for (let y = 0; y < height; y++) {
    raw[y * (1 + 3 * width)] = 0;
    for (let x = 0; x < width; x++) {
      const s = 4 * (y * width + x);
      const d = y * (1 + 3 * width) + 1 + 3 * x;
      raw[d] = rgba[s] as number;
      raw[d + 1] = rgba[s + 1] as number;
      raw[d + 2] = rgba[s + 2] as number;
    }
  }
  const ihdr = new Uint8Array(13);
  const dv = new DataView(ihdr.buffer);
  dv.setUint32(0, width);
  dv.setUint32(4, height);
  ihdr.set([8, 2, 0, 0, 0], 8);
  const parts = [
    Uint8Array.of(137, 80, 78, 71, 13, 10, 26, 10),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    chunk('IEND', new Uint8Array(0)),
  ];
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
}

async function renderFallback(): Promise<Uint8Array> {
  const zlibName = 'node:zlib';
  const zlib = (await import(/* @vite-ignore */ zlibName)) as Zlib;
  const w = makeWormhole(PRESETS.ellis);
  const map = buildRadialMap(w, 400);
  const table = buildRayTable(w, map, 5, 4096);
  const width = 1280;
  const height = 720;
  const rgba = renderGridImage(table, { width, height, fov: (62 * Math.PI) / 180, yaw: 0, pitch: 0, skyTheta: 0.5, skyTilt: 0.12 });
  return encodePng(zlib, rgba, width, height);
}

export function fallbackImagePlugin(): Plugin {
  let cached: Promise<Uint8Array> | null = null;
  const get = (): Promise<Uint8Array> => (cached ??= renderFallback());
  return {
    name: 'maskhal-ray-fallback',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const url = (req as { url?: string }).url ?? '';
        if (!url.endsWith(`/${FALLBACK_FILE}`)) {
          next();
          return;
        }
        void get().then((png) => {
          res.setHeader('Content-Type', 'image/png');
          res.end(png);
        });
      });
    },
    async generateBundle() {
      this.emitFile({ type: 'asset', fileName: FALLBACK_FILE, source: await get() });
    },
  };
}

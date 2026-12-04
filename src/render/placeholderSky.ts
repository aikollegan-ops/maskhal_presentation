/**
 * Decorative placeholder background for the M0 "Under uppbyggnad" page:
 * a slowly turning star field with a soft ring of light.
 * It is NOT a physical rendering; the exact ray-traced hero replaces it in M4.
 */

interface Star {
  angle: number;
  radius: number; // fraction of the screen diagonal
  size: number;
  brightness: number;
  twinklePhase: number;
  warm: boolean;
}

/** Small deterministic PRNG (mulberry32) so the sky looks the same on every load. */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeStars(count: number): Star[] {
  const rand = mulberry32(1988);
  const stars: Star[] = [];
  for (let i = 0; i < count; i++) {
    const b = rand();
    stars.push({
      angle: rand() * Math.PI * 2,
      radius: Math.sqrt(rand()) * 0.75,
      size: 0.35 + Math.pow(rand(), 6) * 1.6,
      brightness: 0.25 + Math.pow(b, 3) * 0.75,
      twinklePhase: rand() * Math.PI * 2,
      warm: rand() < 0.18,
    });
  }
  return stars;
}

/**
 * Chooses where the ring goes so that it never crosses the text:
 * around the whole text block when it fits, otherwise as a small emblem above it.
 */
function ringPlacement(
  width: number,
  height: number,
  content: HTMLElement | null,
): { x: number; y: number; r: number } {
  const fallback = { x: width / 2, y: height / 2, r: Math.min(width, height) * 0.36 };
  if (!content) return fallback;
  const rect = content.getBoundingClientRect();
  const x = rect.left + rect.width / 2;
  const y = rect.top + rect.height / 2;
  const enclose = Math.hypot(rect.width / 2, rect.height / 2) + 36;
  if (enclose <= Math.min(width, height) * 0.62) return { x, y, r: enclose };
  const r = Math.min(56, Math.max(24, (rect.top - 24) / 2));
  return { x, y: rect.top - r - 20, r };
}

export function startPlaceholderSky(canvas: HTMLCanvasElement, content: HTMLElement | null = null): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const stars = makeStars(window.innerWidth < 700 ? 700 : 1400);
  let width = 0;
  let height = 0;
  let dpr = 1;

  const resize = (): void => {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };

  const draw = (timeMs: number): void => {
    const t = reducedMotion.matches ? 0 : timeMs / 1000;
    const ring = ringPlacement(width, height, content);
    const cx = width / 2;
    const cy = height / 2;
    const diag = Math.hypot(width, height);

    ctx.fillStyle = '#07080b';
    ctx.fillRect(0, 0, width, height);

    // Faint warm glow inside the ring.
    const glow = ctx.createRadialGradient(ring.x, ring.y, 0, ring.x, ring.y, ring.r * 1.15);
    glow.addColorStop(0, 'rgba(227, 196, 143, 0.07)');
    glow.addColorStop(1, 'rgba(227, 196, 143, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, width, height);

    // Stars, slowly rotating around the centre.
    const rot = t * 0.004;
    for (const s of stars) {
      const r = s.radius * diag;
      const x = cx + Math.cos(s.angle + rot) * r;
      const y = cy + Math.sin(s.angle + rot) * r;
      if (x < -2 || y < -2 || x > width + 2 || y > height + 2) continue;
      const twinkle = 0.75 + 0.25 * Math.sin(t * 1.3 + s.twinklePhase);
      const a = s.brightness * twinkle;
      ctx.fillStyle = s.warm ? `rgba(240, 214, 170, ${a})` : `rgba(214, 222, 240, ${a})`;
      ctx.beginPath();
      ctx.arc(x, y, s.size, 0, Math.PI * 2);
      ctx.fill();
    }

    // Ring of light: a few soft strokes for a bloom-like edge.
    const breathe = 1 + 0.012 * Math.sin(t * 0.5);
    const layers: [number, number][] = [
      [14, 0.035],
      [6, 0.08],
      [2, 0.28],
      [0.8, 0.75],
    ];
    for (const [lineWidth, alpha] of layers) {
      ctx.strokeStyle = `rgba(227, 196, 143, ${alpha})`;
      ctx.lineWidth = lineWidth;
      ctx.beginPath();
      ctx.arc(ring.x, ring.y, ring.r * breathe, 0, Math.PI * 2);
      ctx.stroke();
    }

    if (!reducedMotion.matches) requestAnimationFrame(draw);
  };

  resize();
  window.addEventListener('resize', () => {
    resize();
    if (reducedMotion.matches) draw(0);
  });
  reducedMotion.addEventListener('change', () => requestAnimationFrame(draw));
  requestAnimationFrame(draw);
}

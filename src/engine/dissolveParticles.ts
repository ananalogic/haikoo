export interface GlyphSnapshot {
  char: string;
  x: number;
  y: number;
  width: number;
  height: number;
  font: string;
  color: string;
}

interface DustParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  alpha: number;
  delay: number;
  life: number;
  maxLife: number;
  seed: number;
}

function pseudoNoise2D(x: number, y: number): number {
  const s = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
  return s - Math.floor(s);
}

/**
 * Smooth 2D curl-like turbulence vector for organic drifting ash/starlight particles.
 */
function curlField(x: number, y: number, t: number): [number, number] {
  const scale = 0.0045;
  const sx = x * scale;
  const sy = y * scale;
  const vx =
    Math.sin(sy * 2.1 + t * 1.4) * 26 +
    Math.cos(sx * 1.7 - sy * 1.3 + t * 0.9) * 18;
  const vy =
    -Math.cos(sx * 2.1 - t * 1.1) * 22 -
    28 - // Gentle upward thermal lift
    Math.sin(sy * 1.9 + sx * 1.2 + t * 1.2) * 14;
  return [vx, vy];
}

/**
 * Rasterizes visible poem characters into fine drifting dust particles on an overlay canvas
 * and animates their dispersion to void.
 */
export class DissolveParticleSystem {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D | null;
  private particles: DustParticle[] = [];
  private rafId: number | null = null;
  private lastTime = 0;
  private elapsed = 0;
  private onComplete?: () => void;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.resize();
  }

  public resize(): void {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = this.canvas.getBoundingClientRect();
    const cssW = Math.max(1, rect.width || window.innerWidth);
    const cssH = Math.max(1, rect.height || window.innerHeight);
    const w = Math.max(1, Math.round(cssW * dpr));
    const h = Math.max(1, Math.round(cssH * dpr));
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
  }

  public spawnFromGlyphs(glyphs: GlyphSnapshot[], onComplete: () => void): void {
    this.stop();
    this.resize();
    this.particles = [];
    this.elapsed = 0;
    this.onComplete = onComplete;

    if (glyphs.length === 0) {
      onComplete();
      return;
    }

    const scratch = document.createElement('canvas');
    const sCtx = scratch.getContext('2d', { willReadFrequently: true });
    if (!sCtx) {
      onComplete();
      return;
    }

    const centerX = window.innerWidth * 0.5;
    const centerY = window.innerHeight * 0.5;

    // Sample pixel density adaptively so total particle count stays crisp and 60fps (~1200..3600)
    const sampleStep = glyphs.length > 48 ? 2 : 2;

    for (let gIdx = 0; gIdx < glyphs.length; gIdx++) {
      const g = glyphs[gIdx];
      if (!g.char.trim()) continue;

      const pad = 8;
      const gw = Math.max(12, Math.ceil(g.width + pad * 2));
      const gh = Math.max(16, Math.ceil(g.height + pad * 2));
      scratch.width = gw;
      scratch.height = gh;

      sCtx.clearRect(0, 0, gw, gh);
      sCtx.font = g.font;
      sCtx.textBaseline = 'middle';
      sCtx.textAlign = 'center';
      sCtx.fillStyle = g.color || '#2D2D2D';
      sCtx.fillText(g.char, gw * 0.5, gh * 0.5);

      const img = sCtx.getImageData(0, 0, gw, gh).data;
      const originX = g.x + g.width * 0.5 - gw * 0.5;
      const originY = g.y + g.height * 0.5 - gh * 0.5;

      for (let py = 0; py < gh; py += sampleStep) {
        for (let px = 0; px < gw; px += sampleStep) {
          const idx = (py * gw + px) * 4;
          const alpha = img[idx + 3];
          if (alpha > 42) {
            const worldX = originX + px;
            const worldY = originY + py;
            const r = img[idx];
            const gr = img[idx + 1];
            const b = img[idx + 2];

            const n1 = pseudoNoise2D(worldX, worldY);
            const n2 = pseudoNoise2D(worldY + 31.7, worldX + 17.3);

            // Radial outward whisper + upward drift
            const dx = worldX - centerX;
            const dy = worldY - centerY;
            const dist = Math.max(20, Math.hypot(dx, dy));

            const stagger = Math.min(0.32, (gIdx / Math.max(1, glyphs.length)) * 0.22 + n1 * 0.12);

            this.particles.push({
              x: worldX,
              y: worldY,
              vx: (dx / dist) * (14 + n1 * 28) + (n2 - 0.5) * 34,
              vy: (dy / dist) * (10 + n2 * 18) - (16 + n1 * 28),
              size: 1.05 + n1 * 1.15,
              color: `rgb(${r}, ${gr}, ${b})`,
              alpha: (alpha / 255) * 0.95,
              delay: stagger,
              life: 0,
              maxLife: 1.05 + n2 * 0.58,
              seed: n1 * 100,
            });
          }
        }
      }
    }

    if (this.particles.length === 0) {
      onComplete();
      return;
    }

    this.lastTime = performance.now();
    const loop = (now: number) => {
      this.step(now);
    };
    this.rafId = window.requestAnimationFrame(loop);
  }

  private step(now: number): void {
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
    this.lastTime = now;
    this.elapsed += dt;

    const ctx = this.ctx;
    if (!ctx) {
      this.finish();
      return;
    }

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    let aliveCount = 0;

    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      if (this.elapsed < p.delay) {
        // Hold crisp glyph grain briefly before fracturing away
        aliveCount += 1;
        ctx.globalAlpha = p.alpha;
        ctx.fillStyle = p.color;
        ctx.fillRect(p.x - p.size * 0.5, p.y - p.size * 0.5, p.size, p.size);
        continue;
      }

      p.life += dt;
      if (p.life >= p.maxLife) continue;

      aliveCount += 1;
      const progress = p.life / p.maxLife;

      const [cx, cy] = curlField(p.x + p.seed, p.y - p.seed, this.elapsed);
      p.vx += cx * dt * 1.45;
      p.vy += cy * dt * 1.35;
      p.vx *= 0.985;
      p.vy *= 0.988;

      p.x += p.vx * dt;
      p.y += p.vy * dt;

      const fade = Math.pow(1 - progress, 1.65);
      const radius = p.size * (1 - progress * 0.35);

      ctx.globalAlpha = p.alpha * fade;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, Math.max(0.35, radius * 0.65), 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.globalAlpha = 1;

    if (aliveCount === 0 || this.elapsed > 2.15) {
      this.finish();
    } else {
      this.rafId = window.requestAnimationFrame((t) => this.step(t));
    }
  }

  private finish(): void {
    this.stop();
    if (this.ctx) {
      this.ctx.setTransform(1, 0, 0, 1, 0, 0);
      this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    }
    const cb = this.onComplete;
    this.onComplete = undefined;
    if (cb) cb();
  }

  public stop(): void {
    if (this.rafId !== null) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }
}

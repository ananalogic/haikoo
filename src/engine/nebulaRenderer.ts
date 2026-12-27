import type { NebulaCloudSeed } from '../types';
import {
  HEPTA_END_ANGLE,
  HEPTA_RING_RADIUS,
  HEPTA_START_ANGLE,
} from './semantics';

const LUM_W = 80;
const LUM_H = 48;

interface RingWordNode {
  id: string;
  targetAngle: number;
  currentAngle: number;
  radialJitter: number;
  familyId: string;
  familyOccurrence: number;
  color1: [number, number, number];
  color2: [number, number, number];
  swirlVelocity: number;
  targetStrength: number;
  currentStrength: number;
  weight: number;
  seed: number;
  phase: number;
  releasing: boolean;
}

interface TendrilDef {
  angleOffset: number;
  lengthFactor: number;
  baseWidth: number;
  curve1: number;
  curve2: number;
  forkAt: number; // 0 = no fork, 0.35..0.68 = fork position
  forkSign: number;
  forkAngle: number;
  forkLenRatio: number;
  bulbTip: number;
  inward: boolean;
  phase: number;
  useSecondary: boolean;
}

interface SplatterDef {
  angleOffset: number;
  distFactor: number;
  radius: number;
  phase: number;
  useSecondary: boolean;
}

interface BranchCluster {
  familyId: string;
  targetAngle: number;
  currentAngle: number;
  targetCount: number;
  currentGrowth: number; // smoothly animates 0 -> 1 (2 words) -> 1.55 (3+ words)
  color1: [number, number, number];
  color2: [number, number, number];
  swirlVelocity: number;
  seed: number;
  tendrils: TendrilDef[];
  splatters: SplatterDef[];
  releasing: boolean;
}

interface BranchHighlightPulse {
  angle: number;
  radialOffset: number;
  age: number;
  duration: number;
  color: [number, number, number];
}

function seededRand(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hslToRgb(hDeg: number, s: number, l: number): [number, number, number] {
  const h = ((hDeg % 360) + 360) % 360;
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  let r = 0;
  let g = 0;
  let b = 0;

  if (h < 60) {
    r = c;
    g = x;
  } else if (h < 120) {
    r = x;
    g = c;
  } else if (h < 180) {
    g = c;
    b = x;
  } else if (h < 240) {
    g = x;
    b = c;
  } else if (h < 300) {
    r = x;
    b = c;
  } else {
    r = c;
    b = x;
  }

  return [
    Math.round(Math.max(0, Math.min(1, r + m)) * 255),
    Math.round(Math.max(0, Math.min(1, g + m)) * 255),
    Math.round(Math.max(0, Math.min(1, b + m)) * 255),
  ];
}

function lerpRgb(
  a: [number, number, number],
  b: [number, number, number],
  t: number,
): [number, number, number] {
  const k = Math.max(0, Math.min(1, t));
  return [
    Math.round(a[0] + (b[0] - a[0]) * k),
    Math.round(a[1] + (b[1] - a[1]) * k),
    Math.round(a[2] + (b[2] - a[2]) * k),
  ];
}

function rgbStr(c: [number, number, number], alpha = 1): string {
  return `rgba(${c[0]}, ${c[1]}, ${c[2]}, ${Math.max(0, Math.min(1, alpha)).toFixed(3)})`;
}

function srgbChannelToLinear(c: number): number {
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

/**
 * Generates deterministic, organic Arrival-style sinuous ink tendrils & pinpoint splatters
 * for a category branch knot.
 */
function generateBranchGeometry(seed: number): {
  tendrils: TendrilDef[];
  splatters: SplatterDef[];
} {
  const rng = seededRand(seed);
  const tendrils: TendrilDef[] = [];
  const splatters: SplatterDef[] = [];

  // Up to 9 whip-like tendrils (first 4 active at count=2, up to 8-9 active at count>=3)
  for (let i = 0; i < 9; i++) {
    const isPrimary = i < 4;
    const isSmallInwardHook = i === 3 || i === 7;
    const spread = isPrimary
      ? (i - 1.5) * 0.24 + (rng() - 0.5) * 0.14
      : (rng() - 0.5) * 0.85;

    tendrils.push({
      angleOffset: spread,
      lengthFactor: isSmallInwardHook
        ? 0.26 + rng() * 0.22
        : isPrimary
          ? 0.68 + rng() * 0.52
          : 0.45 + rng() * 0.65,
      baseWidth: isSmallInwardHook
        ? 2.2 + rng() * 1.8
        : isPrimary
          ? 3.8 + rng() * 3.6
          : 2.0 + rng() * 2.6,
      curve1: (rng() - 0.5) * 1.15,
      curve2: (rng() - 0.5) * 1.35,
      forkAt: rng() > 0.35 ? 0.38 + rng() * 0.3 : 0,
      forkSign: rng() > 0.5 ? 1 : -1,
      forkAngle: 0.38 + rng() * 0.48,
      forkLenRatio: 0.38 + rng() * 0.28,
      bulbTip: rng() > 0.3 ? 1.35 + rng() * 1.45 : 0.4,
      inward: isSmallInwardHook,
      phase: rng() * Math.PI * 2,
      useSecondary: i % 2 === 1,
    });
  }

  // Fine pinpoint ink splatter droplets sprayed outward around the knot
  for (let i = 0; i < 24; i++) {
    splatters.push({
      angleOffset: (rng() - 0.5) * 0.95,
      distFactor: 0.22 + Math.pow(rng(), 0.75) * 1.15,
      radius: 0.75 + Math.pow(rng(), 1.8) * 2.6,
      phase: rng() * Math.PI * 2,
      useSecondary: i % 3 === 0,
    });
  }

  return { tendrils, splatters };
}

/**
 * Draws a razor-crisp variable-width organic liquid-ink ribbon along a sequence of (x, y, width) points.
 */
function fillInkRibbon(
  ctx: CanvasRenderingContext2D,
  pts: Array<{ x: number; y: number; w: number }>,
  fillStyle: string,
): void {
  if (pts.length < 2) return;
  const n = pts.length;
  const lx = new Float32Array(n);
  const ly = new Float32Array(n);
  const rx = new Float32Array(n);
  const ry = new Float32Array(n);

  for (let i = 0; i < n; i++) {
    const prev = pts[Math.max(0, i - 1)];
    const next = pts[Math.min(n - 1, i + 1)];
    let tx = next.x - prev.x;
    let ty = next.y - prev.y;
    const len = Math.hypot(tx, ty) || 1;
    tx /= len;
    ty /= len;
    const nx = -ty;
    const ny = tx;
    const hw = pts[i].w * 0.5;
    lx[i] = pts[i].x + nx * hw;
    ly[i] = pts[i].y + ny * hw;
    rx[i] = pts[i].x - nx * hw;
    ry[i] = pts[i].y - ny * hw;
  }

  ctx.beginPath();
  ctx.moveTo(lx[0], ly[0]);
  for (let i = 1; i < n; i++) {
    ctx.lineTo(lx[i], ly[i]);
  }
  for (let i = n - 1; i >= 0; i--) {
    ctx.lineTo(rx[i], ry[i]);
  }
  ctx.closePath();
  ctx.fillStyle = fillStyle;
  ctx.fill();
}

export class NebulaRenderer {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D | null = null;

  private lumCanvas: HTMLCanvasElement;
  private lumCtx: CanvasRenderingContext2D | null;
  private lumGrid = new Float32Array(LUM_W * LUM_H).fill(1.0);

  private wordNodes: RingWordNode[] = [];
  private branches = new Map<string, BranchCluster>();
  private pulses: BranchHighlightPulse[] = [];

  private rafId: number | null = null;
  private startTime = performance.now();
  private lastFrameTime = performance.now();
  private frameCounter = 0;

  private currentArcEnd = HEPTA_START_ANGLE;
  private targetArcEnd = HEPTA_START_ANGLE;

  private targetCommitted = 0.0;
  private currentCommitted = 0.0;

  private dissolving = false;
  private dissolveProgress = 0.0;
  private dissolveDuration = 1.55;

  private onFrameCallback?: () => void;

  constructor(canvas: HTMLCanvasElement, onFrame?: () => void) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.onFrameCallback = onFrame;

    this.lumCanvas = document.createElement('canvas');
    this.lumCanvas.width = LUM_W;
    this.lumCanvas.height = LUM_H;
    this.lumCtx = this.lumCanvas.getContext('2d', { willReadFrequently: true });

    this.resize();
  }

  public resize(): void {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(1, Math.floor(window.innerWidth * dpr));
    const h = Math.max(1, Math.floor(window.innerHeight * dpr));
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
  }

  public setSafeZone(drafting: boolean, immediate = false): void {
    this.targetCommitted = drafting ? 0.0 : 1.0;
    if (immediate) {
      this.currentCommitted = this.targetCommitted;
    }
  }

  /**
   * Triggers a crisp luminous expanding highlight ripple right around a newly sprouted branch knot.
   */
  public triggerBranchHighlight(
    angle: number,
    radialOffset: number,
    hue: number,
    saturation: number,
    luminance: number,
  ): void {
    const color = hslToRgb(
      hue,
      Math.min(1, saturation * 1.15),
      Math.max(0.28, Math.min(0.62, luminance + 0.08)),
    );
    this.pulses.push({
      angle,
      radialOffset,
      age: 0,
      duration: 1.35,
      color,
    });
    if (this.pulses.length > 6) {
      this.pulses.shift();
    }
  }

  public syncSeeds(seeds: NebulaCloudSeed[], immediate = false): void {
    // Separate primary clockwise ring word nodes (branchTier === 0) from branch metadata
    const ringSeeds = seeds.filter((s) => (s.branchTier ?? 0) === 0);
    const incomingIds = new Set(ringSeeds.map((s) => s.id));

    for (const node of this.wordNodes) {
      if (!incomingIds.has(node.id)) {
        node.releasing = true;
        node.targetStrength = 0;
      }
    }

    const existingMap = new Map(this.wordNodes.map((n) => [n.id, n]));
    const familyCounts = new Map<string, number>();
    const familyRoot = new Map<
      string,
      {
        angle: number;
        color1: [number, number, number];
        color2: [number, number, number];
        swirlVelocity: number;
        seed: number;
      }
    >();

    let maxAngle = HEPTA_START_ANGLE;

    for (let idx = 0; idx < ringSeeds.length; idx++) {
      const seed = ringSeeds[idx];
      const existing = existingMap.get(seed.id);
      const { profile } = seed;

      const targetAngle =
        typeof seed.angle === 'number'
          ? seed.angle
          : HEPTA_START_ANGLE +
            (ringSeeds.length > 1
              ? (idx / (ringSeeds.length - 1)) * (HEPTA_END_ANGLE - HEPTA_START_ANGLE)
              : 0);

      if (targetAngle > maxAngle) maxAngle = targetAngle;

      // Rich, high-contrast saturated liquid ink colors (slightly deeper so crisp calligraphic ink pops on #FFFFFF!)
      const inkLum1 = Math.max(0.14, Math.min(0.50, profile.luminance * 0.88));
      const inkLum2 = Math.max(0.18, Math.min(0.56, profile.luminance * 0.98));
      const c1 = hslToRgb(profile.hue, Math.min(0.95, profile.saturation * 1.15), inkLum1);
      const c2 = hslToRgb(profile.secondaryHue, Math.min(0.92, profile.saturation * 1.05), inkLum2);

      if (profile.category !== 'function') {
        const fid = profile.familyId || 'cosmos';
        familyCounts.set(fid, (familyCounts.get(fid) ?? 0) + 1);
        if (!familyRoot.has(fid)) {
          familyRoot.set(fid, {
            angle: targetAngle,
            color1: c1,
            color2: c2,
            swirlVelocity: profile.swirlVelocity,
            seed: profile.seed,
          });
        }
      }

      if (existing) {
        existing.releasing = false;
        existing.targetAngle = targetAngle;
        existing.radialJitter = seed.radialJitter ?? 0;
        existing.familyOccurrence = seed.familyOccurrence ?? 1;
        existing.color1 = c1;
        existing.color2 = c2;
        existing.swirlVelocity = profile.swirlVelocity;
        existing.targetStrength = profile.weight;
        existing.weight = profile.weight;
        if (immediate) {
          existing.currentAngle = targetAngle;
          existing.currentStrength = profile.weight;
        }
      } else {
        this.wordNodes.push({
          id: seed.id,
          targetAngle,
          currentAngle: targetAngle,
          radialJitter: seed.radialJitter ?? 0,
          familyId: profile.familyId || 'cosmos',
          familyOccurrence: seed.familyOccurrence ?? 1,
          color1: c1,
          color2: c2,
          swirlVelocity: profile.swirlVelocity,
          targetStrength: profile.weight,
          currentStrength: immediate ? profile.weight : 0.01,
          weight: profile.weight,
          seed: profile.seed,
          phase: ((profile.seed % 1000) / 1000) * Math.PI * 2,
          releasing: false,
        });
      }
    }

    // Smoothly grow the clockwise ink arc end from 1 o'clock toward 11 o'clock
    this.targetArcEnd =
      ringSeeds.length === 0
        ? HEPTA_START_ANGLE
        : ringSeeds.length === 1
          ? HEPTA_START_ANGLE + 0.34
          : Math.min(HEPTA_END_ANGLE, maxAngle + 0.06);

    if (immediate) {
      this.currentArcEnd = this.targetArcEnd;
    }

    // Sync outward category branch clusters (every family with 2+ semantic words)
    const activeFamilies = new Set<string>();
    for (const [fid, count] of familyCounts.entries()) {
      if (count < 2) continue;
      const root = familyRoot.get(fid);
      if (!root) continue;
      activeFamilies.add(fid);

      const existingBranch = this.branches.get(fid);
      if (existingBranch) {
        existingBranch.releasing = false;
        existingBranch.targetAngle = root.angle;
        existingBranch.targetCount = count;
        existingBranch.color1 = root.color1;
        existingBranch.color2 = root.color2;
        existingBranch.swirlVelocity = root.swirlVelocity;
        if (immediate) {
          existingBranch.currentAngle = root.angle;
          existingBranch.currentGrowth = count >= 3 ? 1.48 : 1.0;
        }
      } else {
        const geom = generateBranchGeometry(root.seed ^ 0x51a7b3);
        this.branches.set(fid, {
          familyId: fid,
          targetAngle: root.angle,
          currentAngle: root.angle,
          targetCount: count,
          currentGrowth: immediate ? (count >= 3 ? 1.48 : 1.0) : 0.02,
          color1: root.color1,
          color2: root.color2,
          swirlVelocity: root.swirlVelocity,
          seed: root.seed,
          tendrils: geom.tendrils,
          splatters: geom.splatters,
          releasing: false,
        });
      }
    }

    for (const [fid, br] of this.branches.entries()) {
      if (!activeFamilies.has(fid)) {
        br.releasing = true;
      }
    }
  }

  public triggerDissolve(durationSec = 1.55): void {
    this.dissolving = true;
    this.dissolveProgress = 0.0;
    this.dissolveDuration = durationSec;
  }

  public resetToCleanWhite(): void {
    this.wordNodes = [];
    this.branches.clear();
    this.pulses = [];
    this.currentArcEnd = HEPTA_START_ANGLE;
    this.targetArcEnd = HEPTA_START_ANGLE;
    this.dissolving = false;
    this.dissolveProgress = 0.0;
    this.targetCommitted = 0.0;
    this.currentCommitted = 0.0;
    this.lumGrid.fill(1.0);
  }

  public sampleLuminanceAt(nx: number, ny: number): number {
    const clampedX = Math.max(0, Math.min(1, nx));
    const clampedY = Math.max(0, Math.min(1, ny));

    const gx = clampedX * (LUM_W - 1);
    const gy = clampedY * (LUM_H - 1);

    const x0 = Math.floor(gx);
    const y0 = Math.floor(gy);
    const x1 = Math.min(LUM_W - 1, x0 + 1);
    const y1 = Math.min(LUM_H - 1, y0 + 1);

    const tx = gx - x0;
    const ty = gy - y0;

    const l00 = this.lumGrid[y0 * LUM_W + x0];
    const l10 = this.lumGrid[y0 * LUM_W + x1];
    const l01 = this.lumGrid[y1 * LUM_W + x0];
    const l11 = this.lumGrid[y1 * LUM_W + x1];

    const top = l00 + (l10 - l00) * tx;
    const bot = l01 + (l11 - l01) * tx;
    return top + (bot - top) * ty;
  }

  public start(): void {
    if (this.rafId !== null) return;
    this.lastFrameTime = performance.now();
    const tick = (now: number) => {
      this.step(now);
      this.rafId = window.requestAnimationFrame(tick);
    };
    this.rafId = window.requestAnimationFrame(tick);
  }

  public stop(): void {
    if (this.rafId !== null) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  public destroy(): void {
    this.stop();
  }

  private step(now: number): void {
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastFrameTime) / 1000));
    this.lastFrameTime = now;
    const elapsed = (now - this.startTime) / 1000;
    this.frameCounter += 1;

    this.currentCommitted +=
      (this.targetCommitted - this.currentCommitted) * (1 - Math.exp(-3.0 * dt));

    this.currentArcEnd +=
      (this.targetArcEnd - this.currentArcEnd) * (1 - Math.exp(-3.8 * dt));

    if (this.dissolving) {
      this.dissolveProgress = Math.min(1.0, this.dissolveProgress + dt / this.dissolveDuration);
    }

    for (let i = this.wordNodes.length - 1; i >= 0; i--) {
      const n = this.wordNodes[i];
      n.currentStrength +=
        (n.targetStrength - n.currentStrength) * (1 - Math.exp(-(n.releasing ? 4.2 : 3.6) * dt));
      n.currentAngle +=
        (n.targetAngle - n.currentAngle) * (1 - Math.exp(-4.0 * dt));
      if (n.releasing && n.currentStrength < 0.01) {
        this.wordNodes.splice(i, 1);
      }
    }

    for (const [fid, br] of this.branches.entries()) {
      const goalGrowth = br.releasing ? 0 : br.targetCount >= 3 ? 1.48 : 1.0;
      br.currentGrowth +=
        (goalGrowth - br.currentGrowth) * (1 - Math.exp(-(br.releasing ? 4.2 : 3.2) * dt));
      br.currentAngle +=
        (br.targetAngle - br.currentAngle) * (1 - Math.exp(-3.8 * dt));
      if (br.releasing && br.currentGrowth < 0.015) {
        this.branches.delete(fid);
      }
    }

    for (let p = this.pulses.length - 1; p >= 0; p--) {
      this.pulses[p].age += dt / this.pulses[p].duration;
      if (this.pulses[p].age >= 1.0) {
        this.pulses.splice(p, 1);
      }
    }

    this.render(elapsed);

    if (this.onFrameCallback) {
      this.onFrameCallback();
    }
  }

  private render(elapsed: number): void {
    const ctx = this.ctx;
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = this.canvas.width / dpr;
    const h = this.canvas.height / dpr;
    const minDim = Math.min(w, h);

    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Pure clean white background
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, w, h);

    const activeNodes = this.wordNodes
      .filter((n) => n.currentStrength > 0.02)
      .sort((a, b) => a.currentAngle - b.currentAngle);

    if (activeNodes.length === 0 && this.pulses.length === 0) {
      this.lumGrid.fill(1.0);
      ctx.restore();
      return;
    }

    const cx = w * 0.5;
    const cy = h * 0.5;
    const baseR = minDim * (HEPTA_RING_RADIUS + 0.014); // Crisp circular ring with generous center breathing room
    const unit = minDim / 780;
    const fadeOut = 1 - this.dissolveProgress;
    const dissolveExpand = this.dissolveProgress * this.dissolveProgress * minDim * 0.16;

    // Continuous living organic wave along the ink ring (Arrival liquid-ink suspended in air)
    const ringRadiusAt = (angle: number, strandOffset = 0): number => {
      const organicWave =
        Math.sin(angle * 3.0 + elapsed * 0.48) * (4.2 * unit) +
        Math.cos(angle * 5.0 - elapsed * 0.36) * (2.5 * unit) +
        Math.sin(angle * 9.0 + elapsed * 0.65) * (1.2 * unit);
      return baseR + organicWave + strandOffset + dissolveExpand;
    };

    // Sample smoothly blended semantic color at any clockwise angle along the ring
    const sampleColorAtAngle = (angle: number): [number, number, number] => {
      if (activeNodes.length === 0) return [36, 40, 58];
      if (activeNodes.length === 1) return activeNodes[0].color1;
      if (angle <= activeNodes[0].currentAngle) return activeNodes[0].color1;
      const last = activeNodes[activeNodes.length - 1];
      if (angle >= last.currentAngle) return last.color1;

      for (let i = 0; i < activeNodes.length - 1; i++) {
        const a = activeNodes[i];
        const b = activeNodes[i + 1];
        if (angle >= a.currentAngle && angle <= b.currentAngle) {
          const span = Math.max(0.0001, b.currentAngle - a.currentAngle);
          const t = (angle - a.currentAngle) / span;
          return lerpRgb(a.color1, b.color1, t);
        }
      }
      return last.color1;
    };

    // Local ink thickness modulation: slender sinuous ring swelling organically at words & branch knots
    const ringWidthAt = (angle: number, u: number): number => {
      // Sharp calligraphic taper at both open ends (1 o'clock start & live clockwise tip)
      const startTaper = Math.min(1, Math.pow(u / 0.085, 0.72));
      const endTaper = Math.min(1, Math.pow((1 - u) / 0.10, 0.78));
      const tipEnvelope = Math.max(0.03, Math.min(startTaper, endTaper));

      let width = (3.4 + Math.sin(angle * 7.0 + elapsed * 0.55) * 1.15 + Math.cos(angle * 13.0 - elapsed * 0.4) * 0.75) * unit;

      // Subtle bumpy organic ink swells at each word node
      for (let i = 0; i < activeNodes.length; i++) {
        const n = activeNodes[i];
        const d = Math.abs(angle - n.currentAngle);
        if (d < 0.18) {
          const bell = Math.cos((d / 0.18) * Math.PI * 0.5);
          const bumpy = 0.75 + 0.35 * Math.sin(angle * 23.0 + n.phase + elapsed * 0.4);
          width += bell * bell * n.currentStrength * (4.6 * bumpy) * unit;
        }
      }

      // Dramatic organic ink-splash knot swell at each active outward category branch
      for (const br of this.branches.values()) {
        const d = Math.abs(angle - br.currentAngle);
        if (d < 0.24) {
          const bell = Math.cos((d / 0.24) * Math.PI * 0.5);
          width += bell * bell * br.currentGrowth * 11.5 * unit;
        }
      }

      return Math.max(0.35 * unit, width * tipEnvelope * (0.35 + 0.65 * fadeOut));
    };

    // 1. RENDER MAIN SLENDER ORGANIC LIQUID-INK RING (clockwise from 1 o'clock -> currentArcEnd)
    const arcSpan = Math.max(0.02, this.currentArcEnd - HEPTA_START_ANGLE);
    const totalSteps = Math.max(28, Math.floor((arcSpan / (Math.PI * 2)) * 180));

    // Precompute continuous ribbon edges so color transitions smoothly without any overlap seams
    const leftPts: Array<[number, number]> = [];
    const rightPts: Array<[number, number]> = [];
    const stepAngles: number[] = [];

    for (let s = 0; s <= totalSteps; s++) {
      const u = s / totalSteps;
      const angle = HEPTA_START_ANGLE + u * arcSpan;
      stepAngles.push(angle);

      const r = ringRadiusAt(angle);
      const halfW = ringWidthAt(angle, u) * 0.5;
      // Asymmetric organic bumpy edge (outer edge slightly more textured like wet ink stain)
      const outerBump = Math.sin(angle * 19.0 + elapsed * 0.5) * halfW * 0.28;
      const innerBump = Math.cos(angle * 15.0 - elapsed * 0.42) * halfW * 0.18;

      const cosA = Math.cos(angle);
      const sinA = Math.sin(angle);
      leftPts.push([cx + cosA * (r + halfW + outerBump), cy + sinA * (r + halfW + outerBump)]);
      rightPts.push([cx + cosA * (r - halfW + innerBump), cy + sinA * (r - halfW + innerBump)]);
    }

    // Draw seamless abutting colored quads along the living calligraphic ring
    for (let s = 0; s < totalSteps; s++) {
      const midAngle = (stepAngles[s] + stepAngles[s + 1]) * 0.5;
      const col = sampleColorAtAngle(midAngle);
      ctx.beginPath();
      ctx.moveTo(leftPts[s][0], leftPts[s][1]);
      ctx.lineTo(leftPts[s + 1][0], leftPts[s + 1][1]);
      ctx.lineTo(rightPts[s + 1][0], rightPts[s + 1][1]);
      ctx.lineTo(rightPts[s][0], rightPts[s][1]);
      ctx.closePath();
      ctx.fillStyle = rgbStr(col, 0.93 * fadeOut);
      ctx.fill();
    }

    // 2. DELICATE SPLIT DRY-BRUSH FILAMENT STRANDS (just like Image 2's slender split calligraphy edges)
    if (arcSpan > 0.35) {
      for (let strand = 0; strand < 2; strand++) {
        const strandStartU = strand === 0 ? 0.04 : 0.62;
        const strandEndU = strand === 0 ? 0.42 : 0.97;
        const segs = 34;
        const pts: Array<{ x: number; y: number; w: number }> = [];
        const offsetSign = strand === 0 ? 1 : -1;

        for (let s = 0; s <= segs; s++) {
          const k = s / segs;
          const u = strandStartU + (strandEndU - strandStartU) * k;
          const angle = HEPTA_START_ANGLE + u * arcSpan;
          const sep = offsetSign * (4.5 + Math.sin(k * Math.PI) * 5.2) * unit;
          const r = ringRadiusAt(angle, sep);
          const env = Math.sin(k * Math.PI);
          pts.push({
            x: cx + Math.cos(angle) * r,
            y: cy + Math.sin(angle) * r,
            w: Math.max(0.25 * unit, env * 2.1 * unit * fadeOut),
          });
        }
        const col = sampleColorAtAngle(HEPTA_START_ANGLE + ((strandStartU + strandEndU) * 0.5) * arcSpan);
        fillInkRibbon(ctx, pts, rgbStr(col, 0.72 * fadeOut));
      }
    }

    // 3. SUBTLE ORGANIC INK-BLOT NUBS AT INDIVIDUAL WORD NODES (coffee-ring texture from Image 1)
    for (let i = 0; i < activeNodes.length; i++) {
      const n = activeNodes[i];
      if (n.currentStrength < 0.15) continue;
      const r = ringRadiusAt(n.currentAngle);
      const outX = Math.cos(n.currentAngle);
      const outY = Math.sin(n.currentAngle);
      const nubLen = (4.5 + (n.seed % 7) * 1.1) * n.currentStrength * unit;
      const sway = Math.sin(elapsed * 0.7 * n.swirlVelocity + n.phase) * 0.16;
      const dir = n.currentAngle + ((n.seed % 3) - 1) * 0.35 + sway;

      const pts: Array<{ x: number; y: number; w: number }> = [];
      for (let s = 0; s <= 6; s++) {
        const k = s / 6;
        const d = k * nubLen;
        pts.push({
          x: cx + outX * r + Math.cos(dir) * d,
          y: cy + outY * r + Math.sin(dir) * d,
          w: Math.max(0.5 * unit, (4.2 * (1 - k * 0.72)) * n.currentStrength * unit * fadeOut),
        });
      }
      fillInkRibbon(ctx, pts, rgbStr(n.color1, 0.88 * fadeOut));
    }

    // 4. OUTWARD CATEGORY TREE BRANCHES — ORGANIC INK SPLASH KNOTS + WHIP-LIKE SINUOUS TENDRILS + SPLATTERS
    for (const br of this.branches.values()) {
      const growth = br.currentGrowth;
      if (growth <= 0.02) continue;

      const knotR = ringRadiusAt(br.currentAngle);
      const kx = cx + Math.cos(br.currentAngle) * knotR;
      const ky = cy + Math.sin(br.currentAngle) * knotR;

      // 4a. Organic ink-splash knot pooling right on the ring (like Image 2 & 3's bold splash bursts)
      const knotRadius = (8.5 + growth * 6.5) * unit;
      ctx.beginPath();
      const knotVerts = 18;
      for (let v = 0; v <= knotVerts; v++) {
        const theta = (v / knotVerts) * Math.PI * 2;
        const wave =
          1.0 +
          0.26 * Math.sin(theta * 3 + br.seed + elapsed * 0.75 * br.swirlVelocity) +
          0.18 * Math.cos(theta * 5 - elapsed * 0.55);
        // Stretch knot slightly along the ring tangent
        const lx = Math.cos(theta) * knotRadius * 1.28 * wave;
        const ly = Math.sin(theta) * knotRadius * 0.88 * wave;
        const cosA = Math.cos(br.currentAngle + Math.PI * 0.5);
        const sinA = Math.sin(br.currentAngle + Math.PI * 0.5);
        const px = kx + lx * cosA - ly * sinA;
        const py = ky + lx * sinA + ly * cosA;
        if (v === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fillStyle = rgbStr(br.color1, 0.94 * fadeOut);
      ctx.fill();

      // 4b. Sharp, sinuous, whip-like curved ink tendrils shooting outward (and subtle short inner hooks)
      const activeTendrilCount = growth > 1.15 ? br.tendrils.length : Math.min(5, br.tendrils.length);
      const maxBranchReach = minDim * (0.125 + Math.min(1.6, growth) * 0.055);

      for (let tIdx = 0; tIdx < activeTendrilCount; tIdx++) {
        const td = br.tendrils[tIdx];
        const tierGate = tIdx < 5 ? Math.min(1, growth) : Math.max(0, Math.min(1, (growth - 0.95) * 1.9));
        if (tierGate <= 0.02) continue;

        const baseDir = td.inward
          ? br.currentAngle + Math.PI + td.angleOffset * 0.65
          : br.currentAngle + td.angleOffset;

        const totalLen = maxBranchReach * td.lengthFactor * tierGate;
        const col = td.useSecondary ? br.color2 : br.color1;
        const liveFlex = Math.sin(elapsed * 0.85 * br.swirlVelocity + td.phase) * 0.14;

        const drawWhipTendril = (
          ox: number,
          oy: number,
          startDir: number,
          length: number,
          startW: number,
          bulbFactor: number,
          allowFork: boolean,
        ) => {
          const steps = 16;
          const pts: Array<{ x: number; y: number; w: number }> = [];
          let px = ox;
          let py = oy;
          let forkX = ox;
          let forkY = oy;
          let forkDir = startDir;
          const forkStep = Math.floor(steps * td.forkAt);

          for (let s = 0; s <= steps; s++) {
            const k = s / steps;
            const bend =
              (td.curve1 + liveFlex) * k * k +
              Math.sin(k * Math.PI * 1.6 + td.phase) * td.curve2 * 0.28 * k;
            const dir = startDir + bend;

            // Taper sharply like calligraphy ink, with optional organic bulbous ink-droplet tip (Image 2 & 3!)
            let w = startW * Math.pow(1 - k, 1.25) + 0.65 * unit;
            if (k > 0.86 && bulbFactor > 0.8) {
              const tipK = (k - 0.86) / 0.14;
              w += Math.sin(tipK * Math.PI) * bulbFactor * 1.65 * unit;
            }
            pts.push({ x: px, y: py, w: w * fadeOut });

            if (allowFork && td.forkAt > 0 && s === forkStep) {
              forkX = px;
              forkY = py;
              forkDir = dir;
            }

            const stepLen = length / steps;
            px += Math.cos(dir) * stepLen;
            py += Math.sin(dir) * stepLen;
          }

          fillInkRibbon(ctx, pts, rgbStr(col, 0.92 * fadeOut));

          // Terminal ink bead droplet at the end of bulbous tendrils
          if (bulbFactor > 0.8) {
            ctx.beginPath();
            ctx.arc(px, py, bulbFactor * 1.45 * unit * fadeOut, 0, Math.PI * 2);
            ctx.fillStyle = rgbStr(col, 0.92 * fadeOut);
            ctx.fill();
          }

          // Recursive organic sub-fork branch
          if (allowFork && td.forkAt > 0 && length > 24 * unit) {
            drawWhipTendril(
              forkX,
              forkY,
              forkDir + td.forkSign * (td.forkAngle + liveFlex * 0.6),
              length * td.forkLenRatio,
              startW * 0.56,
              bulbFactor * 0.78,
              false,
            );
          }
        };

        drawWhipTendril(
          kx + Math.cos(baseDir) * (knotRadius * 0.45),
          ky + Math.sin(baseDir) * (knotRadius * 0.45),
          baseDir,
          totalLen,
          td.baseWidth * unit * (0.75 + 0.25 * tierGate),
          td.bulbTip,
          !td.inward,
        );
      }

      // 4c. Fine crisp ink splatter spray droplets around the branch knot (just like Image 2!)
      const activeSplatterCount = Math.floor(
        br.splatters.length * Math.min(1, growth * 0.72),
      );
      for (let sIdx = 0; sIdx < activeSplatterCount; sIdx++) {
        const sp = br.splatters[sIdx];
        const liveDrift = Math.sin(elapsed * 0.65 * br.swirlVelocity + sp.phase) * 3.5 * unit;
        const dir = br.currentAngle + sp.angleOffset;
        const dist = (knotRadius * 0.9 + maxBranchReach * sp.distFactor * 0.85) + liveDrift;
        const sx = kx + Math.cos(dir) * dist;
        const sy = ky + Math.sin(dir) * dist;
        const col = sp.useSecondary ? br.color2 : br.color1;

        ctx.beginPath();
        ctx.arc(sx, sy, sp.radius * unit * fadeOut, 0, Math.PI * 2);
        ctx.fillStyle = rgbStr(col, 0.84 * fadeOut);
        ctx.fill();
      }
    }

    // 5. BRANCH SPROUT HIGHLIGHT PULSES (crisp expanding luminous ring + area glow synced with the ding!)
    for (let p = 0; p < this.pulses.length; p++) {
      const pulse = this.pulses[p];
      const age = pulse.age;
      const env = Math.sin(age * Math.PI) * (1 - age * 0.4);
      const pr = ringRadiusAt(pulse.angle) + pulse.radialOffset * minDim * 0.35;
      const px = cx + Math.cos(pulse.angle) * pr;
      const py = cy + Math.sin(pulse.angle) * pr;

      // Soft luminous area glow around the branch knot
      const glowR = (28 + age * 72) * unit;
      const grad = ctx.createRadialGradient(px, py, 2 * unit, px, py, glowR);
      grad.addColorStop(0, rgbStr(pulse.color, 0.32 * env));
      grad.addColorStop(0.55, rgbStr(pulse.color, 0.12 * env));
      grad.addColorStop(1, rgbStr(pulse.color, 0));
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(px, py, glowR, 0, Math.PI * 2);
      ctx.fill();

      // Crisp expanding concentric ripple ring
      const rippleR = (14 + age * 82) * unit;
      ctx.beginPath();
      ctx.arc(px, py, rippleR, 0, Math.PI * 2);
      ctx.strokeStyle = rgbStr(pulse.color, 0.62 * env);
      ctx.lineWidth = Math.max(0.8, (2.6 * (1 - age * 0.65)) * unit);
      ctx.stroke();
    }

    ctx.restore();

    // Update downsampled luminance grid every 3rd frame for adaptive contrast
    if (this.lumCtx && this.frameCounter % 3 === 0) {
      this.lumCtx.drawImage(this.canvas, 0, 0, LUM_W, LUM_H);
      const img = this.lumCtx.getImageData(0, 0, LUM_W, LUM_H).data;
      for (let i = 0; i < LUM_W * LUM_H; i++) {
        const o = i * 4;
        const rLin = srgbChannelToLinear(img[o] / 255);
        const gLin = srgbChannelToLinear(img[o + 1] / 255);
        const bLin = srgbChannelToLinear(img[o + 2] / 255);
        this.lumGrid[i] = 0.2126 * rLin + 0.7152 * gLin + 0.0722 * bLin;
      }
    }
  }
}

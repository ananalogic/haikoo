import type { NebulaCloudSeed } from '../types';
import {
  HEPTA_END_ANGLE,
  HEPTA_RING_RADIUS,
  HEPTA_START_ANGLE,
} from './semantics';

export interface HoveredBranchInfo {
  familyId: string;
  colorRgb: [number, number, number];
  colorCss: string;
}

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

interface PrimaryLimbDef {
  angleOffset: number;
  lengthFactor: number;
  baseWidth: number;
  curve1: number;
  curve2: number;
  bulbTip: number;
  phase: number;
  useSecondary: boolean;
  // Generation-2 (3rd word) forks growing directly off this limb's mid/tip!
  gen2Forks: Array<{
    attachT: number; // 0.55..0.95 along parent limb
    angleDelta: number;
    lengthFactor: number;
    curve: number;
    bulbTip: number;
    useSecondary: boolean;
    // Generation-3 (4th+ word) tertiary twigs growing off this Gen-2 fork!
    gen3Twigs: Array<{
      attachT: number;
      angleDelta: number;
      lengthFactor: number;
      curve: number;
    }>;
  }>;
}

interface SplatterDef {
  minGen: 1 | 2 | 3;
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
  /** Independent additive growth channels so adding a 3rd/4th word EXTENDS without refreshing existing limbs */
  gen1Growth: number; // 2+ words: compact starter shoot (0 -> 1)
  gen2Growth: number; // 3+ words: forked 2nd-gen extensions off starter tips (0 -> 1)
  gen3Growth: number; // 4+ words: tertiary outer twigs & inward hooks (0 -> 1)
  /** Interactive hover glow [0..1] and gentle-touch damped spring physics */
  hoverIntensity: number;
  touchPos: number;
  touchVel: number;
  color1: [number, number, number];
  color2: [number, number, number];
  swirlVelocity: number;
  seed: number;
  limbs: PrimaryLimbDef[];
  flankLimbs: PrimaryLimbDef[]; // Extra flanking shoots added at Gen 2 (3rd word)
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

/**
 * Generates deterministic, hierarchical 3-generation organic Arrival ink branches:
 * - Gen 1 (2 words): 2 compact starter shoots + 5 fine droplets
 * - Gen 2 (3 words): 2 long Y-forks extending directly off each starter limb + 2 flanking shoots + 10 droplets
 * - Gen 3 (4+ words): Tertiary outer sub-twigs branching off Gen-2 forks + outer splatter spray
 */
function generateBranchGeometry(seed: number): {
  limbs: PrimaryLimbDef[];
  flankLimbs: PrimaryLimbDef[];
  splatters: SplatterDef[];
} {
  const rng = seededRand(seed);

  const makeLimb = (angleOffset: number, lenMin: number, lenRange: number, widthMin: number, useSec: boolean): PrimaryLimbDef => ({
    angleOffset,
    lengthFactor: lenMin + rng() * lenRange,
    baseWidth: widthMin + rng() * 1.8,
    curve1: (rng() - 0.5) * 0.85,
    curve2: (rng() - 0.5) * 1.05,
    bulbTip: 1.15 + rng() * 0.9,
    phase: rng() * Math.PI * 2,
    useSecondary: useSec,
    gen2Forks: [
      {
        attachT: 0.62 + rng() * 0.25,
        angleDelta: -(0.32 + rng() * 0.36),
        lengthFactor: 0.68 + rng() * 0.36,
        curve: (rng() - 0.5) * 0.9,
        bulbTip: 1.1 + rng() * 1.1,
        useSecondary: !useSec,
        gen3Twigs: [
          {
            attachT: 0.58 + rng() * 0.28,
            angleDelta: -(0.38 + rng() * 0.32),
            lengthFactor: 0.55 + rng() * 0.28,
            curve: (rng() - 0.5) * 0.8,
          },
          {
            attachT: 0.78 + rng() * 0.18,
            angleDelta: 0.34 + rng() * 0.32,
            lengthFactor: 0.48 + rng() * 0.24,
            curve: (rng() - 0.5) * 0.8,
          },
        ],
      },
      {
        attachT: 0.82 + rng() * 0.15,
        angleDelta: 0.28 + rng() * 0.38,
        lengthFactor: 0.72 + rng() * 0.42,
        curve: (rng() - 0.5) * 0.95,
        bulbTip: 1.2 + rng() * 1.1,
        useSecondary: useSec,
        gen3Twigs: [
          {
            attachT: 0.65 + rng() * 0.25,
            angleDelta: 0.36 + rng() * 0.35,
            lengthFactor: 0.52 + rng() * 0.28,
            curve: (rng() - 0.5) * 0.85,
          },
        ],
      },
    ],
  });

  // Gen-1 starter shoots (small, clean pair on 2nd word)
  const limbs: PrimaryLimbDef[] = [
    makeLimb(-0.18 + (rng() - 0.5) * 0.12, 0.44, 0.18, 2.8, false),
    makeLimb(0.2 + (rng() - 0.5) * 0.12, 0.38, 0.18, 2.4, true),
  ];

  // Extra flanking shoots that sprout when branch reaches Gen 2 (3rd word)
  const flankLimbs: PrimaryLimbDef[] = [
    makeLimb(-0.56 + (rng() - 0.5) * 0.16, 0.52, 0.24, 2.3, true),
    makeLimb(0.58 + (rng() - 0.5) * 0.16, 0.48, 0.24, 2.1, false),
  ];

  const splatters: SplatterDef[] = [];
  for (let i = 0; i < 24; i++) {
    const minGen: 1 | 2 | 3 = i < 5 ? 1 : i < 15 ? 2 : 3;
    const distBase = minGen === 1 ? 0.28 : minGen === 2 ? 0.55 : 0.88;
    splatters.push({
      minGen,
      angleOffset: (rng() - 0.5) * (minGen === 1 ? 0.55 : 1.05),
      distFactor: distBase + rng() * 0.45,
      radius: 0.8 + Math.pow(rng(), 1.7) * (minGen === 1 ? 1.8 : 2.5),
      phase: rng() * Math.PI * 2,
      useSecondary: i % 2 === 1,
    });
  }

  return { limbs, flankLimbs, splatters };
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

  private wordNodes: RingWordNode[] = [];
  private branches = new Map<string, BranchCluster>();
  private pulses: BranchHighlightPulse[] = [];

  private rafId: number | null = null;
  private startTime = performance.now();
  private lastFrameTime = performance.now();

  private currentArcEnd = HEPTA_START_ANGLE;
  private targetArcEnd = HEPTA_START_ANGLE;

  private targetCommitted = 0.0;
  private currentCommitted = 0.0;

  // Preserve ceremonial animation: gentle ring breathing wave + sequential branch touches
  private preserveElapsed = -1;
  private preserveDuration = 2.0;
  private scheduledBranchTouches: Array<{
    familyId: string;
    triggerAt: number;
    fired: boolean;
  }> = [];

  private dissolving = false;
  private dissolveProgress = 0.0;
  private dissolveDuration = 1.55;

  private pointerX: number | null = null;
  private pointerY: number | null = null;
  private hoveredFamilyId: string | null = null;
  private pinnedTouchFamilyId: string | null = null;
  private onHoverBranchCallback?: (info: HoveredBranchInfo | null) => void;

  private onFrameCallback?: () => void;
  private resizeObserver: ResizeObserver | null = null;
  private cssWidth = 1;
  private cssHeight = 1;

  constructor(canvas: HTMLCanvasElement, onFrame?: () => void) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.onFrameCallback = onFrame;
    this.resize();

    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.resize());
      this.resizeObserver.observe(this.canvas);
    }
  }

  public resize(): void {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = this.canvas.getBoundingClientRect();
    const cssW = Math.max(1, rect.width || window.innerWidth);
    const cssH = Math.max(1, rect.height || window.innerHeight);
    this.cssWidth = cssW;
    this.cssHeight = cssH;
    const w = Math.max(1, Math.round(cssW * dpr));
    const h = Math.max(1, Math.round(cssH * dpr));
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
  }

  private getRingMetrics(viewW: number, viewH: number): {
    cx: number;
    cy: number;
    baseR: number;
    baseReach: number;
    unit: number;
    isMobile: boolean;
  } {
    const minDim = Math.min(viewW, viewH);
    const isMobile = viewW < 640;
    // On mobile, keep the ring smaller and cleanly contained in the center of the screen
    // with generous margins on all sides so it reads as a true circle and branches never clip the edges
    const baseR = isMobile
      ? minDim * 0.305
      : minDim * (HEPTA_RING_RADIUS + 0.014);
    const baseReach = isMobile ? minDim * 0.086 : minDim * 0.14;
    const unit = isMobile ? Math.max(0.46, minDim / 840) : Math.max(0.58, minDim / 780);
    return {
      cx: viewW * 0.5,
      cy: viewH * 0.5,
      baseR,
      baseReach,
      unit,
      isMobile,
    };
  }

  public setSafeZone(drafting: boolean, immediate = false): void {
    this.targetCommitted = drafting ? 0.0 : 1.0;
    if (immediate) {
      this.currentCommitted = this.targetCommitted;
    }
  }

  public setOnHoverBranch(cb?: (info: HoveredBranchInfo | null) => void): void {
    this.onHoverBranchCallback = cb;
  }

  public setPointerPosition(clientX: number | null, clientY: number | null): void {
    this.pointerX = clientX;
    this.pointerY = clientY;
  }

  public clearTouchPin(): void {
    this.pinnedTouchFamilyId = null;
    if (this.hoveredFamilyId !== null) {
      this.hoveredFamilyId = null;
      this.onHoverBranchCallback?.(null);
    }
  }

  private hitTestBranch(
    clientX: number,
    clientY: number,
    isTouch: boolean,
  ): { familyId: string; touchSign: number } | null {
    const rect = this.canvas.getBoundingClientRect();
    const viewW = rect.width || this.cssWidth;
    const viewH = rect.height || this.cssHeight;
    const minDim = Math.min(viewW, viewH);
    const { cx, cy, baseR } = this.getRingMetrics(viewW, viewH);

    const mx = clientX - rect.left;
    const my = clientY - rect.top;

    let bestId: string | null = null;
    let bestDist = Infinity;
    let bestSign = 1;

    for (const [fid, br] of this.branches.entries()) {
      if (br.releasing || br.gen1Growth < 0.15) continue;
      const cosA = Math.cos(br.currentAngle);
      const sinA = Math.sin(br.currentAngle);
      const kx = cx + cosA * baseR;
      const ky = cy + sinA * baseR;

      const reach =
        minDim * (0.09 + br.gen2Growth * 0.095 + br.gen3Growth * 0.055);
      const ex = kx + cosA * reach;
      const ey = ky + sinA * reach;

      const vx = ex - kx;
      const vy = ey - ky;
      const lenSq = Math.max(1, vx * vx + vy * vy);
      const tProj = Math.max(0, Math.min(1, ((mx - kx) * vx + (my - ky) * vy) / lenSq));
      const closestX = kx + vx * tProj;
      const closestY = ky + vy * tProj;
      const dist = Math.hypot(mx - closestX, my - closestY);
      const hitThreshold = isTouch
        ? Math.max(58, minDim * 0.115)
        : Math.max(46, minDim * (0.056 + br.gen2Growth * 0.025));

      if (dist <= hitThreshold && dist < bestDist) {
        bestDist = dist;
        bestId = fid;
        const cross = cosA * (my - ky) - sinA * (mx - kx);
        bestSign = cross >= 0 ? -1 : 1;
      }
    }

    return bestId ? { familyId: bestId, touchSign: bestSign } : null;
  }

  /**
   * Synchronous mobile touch handler: highlights a tapped branch, gently sways it,
   * and triggers the hover callback immediately inside the touch gesture so mobile
   * Web Audio hums reliably. Tapping the same branch again or empty space clears it.
   */
  public handleTouchTap(clientX: number, clientY: number): boolean {
    if (this.dissolving) {
      this.clearTouchPin();
      return false;
    }

    const hit = this.hitTestBranch(clientX, clientY, true);
    if (!hit) {
      this.clearTouchPin();
      return false;
    }

    if (this.pinnedTouchFamilyId === hit.familyId) {
      this.clearTouchPin();
      return false;
    }

    const br = this.branches.get(hit.familyId);
    if (!br) {
      this.clearTouchPin();
      return false;
    }

    this.pinnedTouchFamilyId = hit.familyId;
    this.hoveredFamilyId = hit.familyId;
    br.touchVel += hit.touchSign * 2.6;
    this.onHoverBranchCallback?.({
      familyId: br.familyId,
      colorRgb: br.color1,
      colorCss: `rgb(${br.color1[0]}, ${br.color1[1]}, ${br.color1[2]})`,
    });
    return true;
  }

  /**
   * Triggers a gentle ceremonial ring swell + sequential branch touch sway & highlight
   * synchronized with the Preserve low-hum category melody.
   */
  public triggerPreserveCeremony(orderedFamilyIds: string[], stepMs = 680): void {
    const stepSec = stepMs / 1000;
    this.preserveElapsed = 0;
    this.preserveDuration = Math.max(1.8, orderedFamilyIds.length * stepSec + 1.1);
    this.scheduledBranchTouches = orderedFamilyIds.map((familyId, idx) => ({
      familyId,
      triggerAt: 0.06 + idx * stepSec,
      fired: false,
    }));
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
        const nextFamCount = (familyCounts.get(fid) ?? 0) + 1;
        familyCounts.set(fid, nextFamCount);
        // Anchor the family's branch at the 2nd word (the exact word that triggers branching)
        // so branches spread naturally across right, bottom, and left of the circle!
        if (nextFamCount === 2 || !familyRoot.has(fid)) {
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
          existingBranch.gen1Growth = 1;
          existingBranch.gen2Growth = count >= 3 ? 1 : 0;
          existingBranch.gen3Growth = count >= 4 ? 1 : 0;
        }
      } else {
        const geom = generateBranchGeometry(root.seed ^ 0x51a7b3);
        this.branches.set(fid, {
          familyId: fid,
          targetAngle: root.angle,
          currentAngle: root.angle,
          targetCount: count,
          gen1Growth: immediate ? 1 : 0.02,
          gen2Growth: immediate && count >= 3 ? 1 : 0,
          gen3Growth: immediate && count >= 4 ? 1 : 0,
          hoverIntensity: 0,
          touchPos: 0,
          touchVel: 0,
          color1: root.color1,
          color2: root.color2,
          swirlVelocity: root.swirlVelocity,
          seed: root.seed,
          limbs: geom.limbs,
          flankLimbs: geom.flankLimbs,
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
    this.pinnedTouchFamilyId = null;
  }

  public resetToCleanWhite(): void {
    this.wordNodes = [];
    this.branches.clear();
    this.pulses = [];
    this.pinnedTouchFamilyId = null;
    if (this.hoveredFamilyId !== null) {
      this.hoveredFamilyId = null;
      this.onHoverBranchCallback?.(null);
    }
    this.currentArcEnd = HEPTA_START_ANGLE;
    this.targetArcEnd = HEPTA_START_ANGLE;
    this.dissolving = false;
    this.dissolveProgress = 0.0;
    this.targetCommitted = 0.0;
    this.currentCommitted = 0.0;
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
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
  }

  private step(now: number): void {
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastFrameTime) / 1000));
    this.lastFrameTime = now;
    const elapsed = (now - this.startTime) / 1000;

    this.currentCommitted +=
      (this.targetCommitted - this.currentCommitted) * (1 - Math.exp(-3.0 * dt));

    this.currentArcEnd +=
      (this.targetArcEnd - this.currentArcEnd) * (1 - Math.exp(-3.8 * dt));

    if (this.dissolving) {
      this.dissolveProgress = Math.min(1.0, this.dissolveProgress + dt / this.dissolveDuration);
    }

    // Advance Preserve ceremonial wave & fire sequential gentle branch sways in sync with the melody
    if (this.preserveElapsed >= 0) {
      this.preserveElapsed += dt;
      for (const item of this.scheduledBranchTouches) {
        if (!item.fired && this.preserveElapsed >= item.triggerAt) {
          item.fired = true;
          const br = this.branches.get(item.familyId);
          if (br && !br.releasing) {
            br.touchVel += 2.1;
            br.hoverIntensity = Math.max(br.hoverIntensity, 0.82);
            this.pulses.push({
              angle: br.currentAngle,
              radialOffset: 0.08,
              age: 0,
              duration: 1.25,
              color: br.color1,
            });
            if (this.pulses.length > 6) this.pulses.shift();
          }
        }
      }
      if (this.preserveElapsed >= this.preserveDuration) {
        this.preserveElapsed = -1;
        this.scheduledBranchTouches = [];
      }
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

    // Hit-test pointer against active branch knots & outward limb capsules
    // (or preserve pinned mobile touch selection until toggled/cleared)
    let nextHoveredId: string | null = null;
    let touchSign = 1;

    if (this.pinnedTouchFamilyId !== null) {
      const pinned = this.branches.get(this.pinnedTouchFamilyId);
      if (pinned && !pinned.releasing && !this.dissolving) {
        nextHoveredId = this.pinnedTouchFamilyId;
      } else {
        this.pinnedTouchFamilyId = null;
      }
    } else if (this.pointerX !== null && this.pointerY !== null && !this.dissolving) {
      const hit = this.hitTestBranch(this.pointerX, this.pointerY, false);
      if (hit) {
        nextHoveredId = hit.familyId;
        touchSign = hit.touchSign;
      }
    }

    if (nextHoveredId !== this.hoveredFamilyId) {
      this.hoveredFamilyId = nextHoveredId;
      if (nextHoveredId) {
        const br = this.branches.get(nextHoveredId);
        if (br) {
          // Gentle-touch spring impulse on hover enter
          br.touchVel += touchSign * 2.6;
          this.onHoverBranchCallback?.({
            familyId: br.familyId,
            colorRgb: br.color1,
            colorCss: `rgb(${br.color1[0]}, ${br.color1[1]}, ${br.color1[2]})`,
          });
        }
      } else {
        this.onHoverBranchCallback?.(null);
      }
    }

    for (const [fid, br] of this.branches.entries()) {
      const g1Target = br.releasing ? 0 : 1;
      const g2Target = br.releasing ? 0 : br.targetCount >= 3 ? 1 : 0;
      const g3Target = br.releasing ? 0 : br.targetCount >= 4 ? 1 : 0;

      const rate = br.releasing ? 4.4 : 2.9;
      br.gen1Growth += (g1Target - br.gen1Growth) * (1 - Math.exp(-rate * dt));
      br.gen2Growth += (g2Target - br.gen2Growth) * (1 - Math.exp(-(rate * 0.85) * dt));
      br.gen3Growth += (g3Target - br.gen3Growth) * (1 - Math.exp(-(rate * 0.78) * dt));

      // Smooth, gentle hover glow & damped spring touch sway
      const hoverTarget = fid === this.hoveredFamilyId && !br.releasing ? 1 : 0;
      br.hoverIntensity += (hoverTarget - br.hoverIntensity) * (1 - Math.exp(-2.8 * dt));

      const springAccel = -14.0 * br.touchPos - 3.4 * br.touchVel;
      br.touchVel += springAccel * dt;
      br.touchPos += br.touchVel * dt;

      br.currentAngle +=
        (br.targetAngle - br.currentAngle) * (1 - Math.exp(-3.8 * dt));
      if (br.releasing && br.gen1Growth < 0.015 && br.gen2Growth < 0.015) {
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

  /**
   * Renders the current Arrival liquid-ink ring & branches at arbitrary resolution
   * (e.g. 300 DPI A5/A4/A3 print posters or social share PNGs) without hover halos or pulses.
   */
  public renderToCanvas(
    targetCtx: CanvasRenderingContext2D,
    width: number,
    height: number,
    options?: { ringRadiusRatio?: number; centerYRatio?: number },
  ): { cx: number; cy: number; baseR: number; unit: number } {
    const elapsed = (performance.now() - this.startTime) / 1000;
    const minDim = Math.min(width, height);
    const ringRadiusRatio = options?.ringRadiusRatio ?? 0.31;
    const centerYRatio = options?.centerYRatio ?? 0.485;
    const baseR = minDim * ringRadiusRatio;
    const baseReach = minDim * (ringRadiusRatio * 0.36);
    const unit = Math.max(0.55, minDim / 780);
    const cx = width * 0.5;
    const cy = height * centerYRatio;

    targetCtx.save();
    targetCtx.setTransform(1, 0, 0, 1, 0, 0);
    this.drawArtwork(targetCtx, width, height, elapsed, {
      cx,
      cy,
      baseR,
      baseReach,
      unit,
      isMobile: false,
      isExport: true,
    });
    targetCtx.restore();

    return { cx, cy, baseR, unit };
  }

  private render(elapsed: number): void {
    const ctx = this.ctx;
    if (!ctx) return;

    // Ensure backing store always matches the canvas element's exact rendered CSS box (1:1 square pixels)
    const rect = this.canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (rect.width > 0 && rect.height > 0) {
      const targetW = Math.max(1, Math.round(rect.width * dpr));
      const targetH = Math.max(1, Math.round(rect.height * dpr));
      if (this.canvas.width !== targetW || this.canvas.height !== targetH) {
        this.canvas.width = targetW;
        this.canvas.height = targetH;
      }
      this.cssWidth = rect.width;
      this.cssHeight = rect.height;
    }

    const w = this.cssWidth;
    const h = this.cssHeight;
    const scaleX = this.canvas.width / w;
    const scaleY = this.canvas.height / h;

    ctx.save();
    ctx.setTransform(scaleX, 0, 0, scaleY, 0, 0);
    const metrics = this.getRingMetrics(w, h);
    this.drawArtwork(ctx, w, h, elapsed, { ...metrics, isExport: false });
    ctx.restore();
  }

  private drawArtwork(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    elapsed: number,
    metrics: {
      cx: number;
      cy: number;
      baseR: number;
      baseReach: number;
      unit: number;
      isMobile: boolean;
      isExport: boolean;
    },
  ): void {
    const minDim = Math.min(w, h);

    // Pure clean white background
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, w, h);

    const activeNodes = this.wordNodes
      .filter((n) => n.currentStrength > 0.02)
      .sort((a, b) => a.currentAngle - b.currentAngle);

    if (activeNodes.length === 0 && (metrics.isExport || this.pulses.length === 0)) {
      return;
    }

    const { cx, cy, baseR, baseReach, unit, isMobile, isExport } = metrics;
    const fadeOut = isExport ? 1 : 1 - this.dissolveProgress;
    const dissolveExpand = isExport
      ? 0
      : this.dissolveProgress * this.dissolveProgress * minDim * 0.16;

    // Continuous living organic wave along the ink ring + gentle ceremonial Preserve swell
    const preserveProgress =
      !isExport && this.preserveElapsed >= 0
        ? Math.min(1, this.preserveElapsed / Math.max(0.1, this.preserveDuration))
        : 0;
    const preserveBreath =
      !isExport && this.preserveElapsed >= 0 ? Math.sin(preserveProgress * Math.PI) : 0;
    const preserveWaveAngle =
      HEPTA_START_ANGLE + preserveProgress * (HEPTA_END_ANGLE - HEPTA_START_ANGLE);

    const waveScale = isExport ? 0.55 : isMobile ? 0.45 : 1.0;
    const ringRadiusAt = (angle: number, strandOffset = 0): number => {
      const organicWave =
        (Math.sin(angle * 3.0 + elapsed * 0.48) * (4.2 * unit) +
          Math.cos(angle * 5.0 - elapsed * 0.36) * (2.5 * unit) +
          Math.sin(angle * 9.0 + elapsed * 0.65) * (1.2 * unit)) *
        waveScale;
      let preserveRipple = 0;
      if (preserveBreath > 0.001) {
        const angDist = Math.abs(angle - preserveWaveAngle);
        const crest = Math.exp(-(angDist * angDist) / 0.28);
        preserveRipple = (5.2 * preserveBreath + 6.5 * crest * preserveBreath) * unit;
      }
      return baseR + organicWave + preserveRipple + strandOffset + dissolveExpand;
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

      // Organic ink-splash knot swell scales cleanly with branch complexity (Gen 1 -> Gen 2 -> Gen 3)
      for (const br of this.branches.values()) {
        const d = Math.abs(angle - br.currentAngle);
        if (d < 0.22) {
          const bell = Math.cos((d / 0.22) * Math.PI * 0.5);
          const complexity = br.gen1Growth * 0.65 + br.gen2Growth * 0.55 + br.gen3Growth * 0.4;
          width += bell * bell * complexity * 10.5 * unit;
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

    // 4. OUTWARD CATEGORY TREE BRANCHES — ADDITIVE 3-GENERATION GROWTH
    //    Gen 1 (2 words): compact starter shoot
    //    Gen 2 (3 words): starter limbs stay put + long forked extensions grow directly off their tips + flanking limbs
    //    Gen 3 (4+ words): tertiary outer twigs bloom off Gen-2 forks + deeper splatter canopy
    for (const br of this.branches.values()) {
      const g1 = br.gen1Growth;
      const g2 = br.gen2Growth;
      const g3 = br.gen3Growth;
      if (g1 <= 0.02) continue;

      const knotR = ringRadiusAt(br.currentAngle);
      const kx = cx + Math.cos(br.currentAngle) * knotR;
      const ky = cy + Math.sin(br.currentAngle) * knotR;
      const hover = isExport ? 0 : br.hoverIntensity;

      // Gentle luminous highlight aura behind the hovered branch
      if (hover > 0.01) {
        const auraReach = minDim * (0.065 + g2 * 0.055 + g3 * 0.03);
        const ax = kx + Math.cos(br.currentAngle) * auraReach * 0.55;
        const ay = ky + Math.sin(br.currentAngle) * auraReach * 0.55;
        const auraR = (38 + g2 * 36 + g3 * 22) * unit;
        const auraGrad = ctx.createRadialGradient(ax, ay, 4 * unit, ax, ay, auraR);
        auraGrad.addColorStop(0, rgbStr(br.color1, 0.20 * hover * fadeOut));
        auraGrad.addColorStop(0.55, rgbStr(br.color2, 0.08 * hover * fadeOut));
        auraGrad.addColorStop(1, rgbStr(br.color2, 0));
        ctx.fillStyle = auraGrad;
        ctx.beginPath();
        ctx.arc(ax, ay, auraR, 0, Math.PI * 2);
        ctx.fill();
      }

      // Subtle glow on hovered branch strokes
      ctx.save();
      if (hover > 0.02) {
        ctx.shadowColor = rgbStr(br.color1, 0.52 * hover * fadeOut);
        ctx.shadowBlur = 14 * hover * unit;
      }

      // 4a. Organic ink-splash knot pooling on the ring (starts compact at 2 words, swells richer at 3-4+ words)
      const knotRadius = (5.5 + g1 * 3.8 + g2 * 3.6 + g3 * 2.4 + hover * 1.4) * unit;
      ctx.beginPath();
      const knotVerts = 18;
      for (let v = 0; v <= knotVerts; v++) {
        const theta = (v / knotVerts) * Math.PI * 2;
        const wave =
          1.0 +
          0.25 * Math.sin(theta * 3 + br.seed + elapsed * 0.72 * br.swirlVelocity) +
          0.16 * Math.cos(theta * 5 - elapsed * 0.52);
        const lx = Math.cos(theta) * knotRadius * 1.24 * wave;
        const ly = Math.sin(theta) * knotRadius * 0.86 * wave;
        const cosA = Math.cos(br.currentAngle + Math.PI * 0.5);
        const sinA = Math.sin(br.currentAngle + Math.PI * 0.5);
        const px = kx + lx * cosA - ly * sinA;
        const py = ky + lx * sinA + ly * cosA;
        if (v === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      const knotCol = hover > 0.01 ? lerpRgb(br.color1, [255, 255, 255], 0.12 * hover) : br.color1;
      ctx.fillStyle = rgbStr(knotCol, 0.94 * fadeOut);
      ctx.fill();

      // 4b. Hierarchical 3-generation branch limbs using responsive `baseReach`
      // Helper to trace & draw an organic curved ink stroke and return sampled anchor points for child generations
      const drawCurvedInkStroke = (
        ox: number,
        oy: number,
        startDir: number,
        length: number,
        startW: number,
        curve1: number,
        curve2: number,
        bulbTip: number,
        phase: number,
        col: [number, number, number],
        alphaScale = 1,
      ): Array<{ x: number; y: number; dir: number }> => {
        const steps = 14;
        const pts: Array<{ x: number; y: number; w: number }> = [];
        const spine: Array<{ x: number; y: number; dir: number }> = [];
        let px = ox;
        let py = oy;

        for (let s = 0; s <= steps; s++) {
          const k = s / steps;
          const bend =
            curve1 * k * k + Math.sin(k * Math.PI * 1.5 + phase) * curve2 * 0.24 * k;
          const dir = startDir + bend;

          let w = startW * Math.pow(1 - k, 1.2) + 0.55 * unit;
          if (k > 0.85 && bulbTip > 0.8) {
            const tipK = (k - 0.85) / 0.15;
            w += Math.sin(tipK * Math.PI) * bulbTip * 1.35 * unit;
          }
          pts.push({ x: px, y: py, w: w * fadeOut });
          spine.push({ x: px, y: py, dir });

          const stepLen = length / steps;
          px += Math.cos(dir) * stepLen;
          py += Math.sin(dir) * stepLen;
        }

        fillInkRibbon(ctx, pts, rgbStr(col, 0.92 * alphaScale * fadeOut));
        if (bulbTip > 0.8) {
          ctx.beginPath();
          ctx.arc(px, py, bulbTip * 1.25 * unit * fadeOut, 0, Math.PI * 2);
          ctx.fillStyle = rgbStr(col, 0.92 * alphaScale * fadeOut);
          ctx.fill();
        }
        return spine;
      };

      const renderLimbTree = (limb: PrimaryLimbDef, limbGrowth: number, allowChildGens: boolean) => {
        if (limbGrowth <= 0.02) return;
        // Combine ambient breathing sway + gentle-touch damped spring oscillation + delicate hover flutter
        const touchSway = br.touchPos * 0.24 + Math.sin(elapsed * 2.4 + limb.phase) * 0.045 * hover;
        const liveFlex = Math.sin(elapsed * 0.82 * br.swirlVelocity + limb.phase) * 0.12 + touchSway;
        const dir = br.currentAngle + limb.angleOffset + br.touchPos * 0.07;
        const baseCol = limb.useSecondary ? br.color2 : br.color1;
        const col = hover > 0.01 ? lerpRgb(baseCol, [255, 255, 255], 0.14 * hover) : baseCol;
        const len = baseReach * limb.lengthFactor * limbGrowth * (1 + hover * 0.04);

        // Draw Generation-1 limb (stays steady once grown!)
        const spine1 = drawCurvedInkStroke(
          kx + Math.cos(dir) * (knotRadius * 0.42),
          ky + Math.sin(dir) * (knotRadius * 0.42),
          dir,
          len,
          limb.baseWidth * unit,
          limb.curve1 + liveFlex,
          limb.curve2,
          // Soften tip bulb slightly once Gen-2 forks grow smoothly out of it
          limb.bulbTip * (1 - g2 * 0.35),
          limb.phase,
          col,
        );

        // Generation 2 (3rd word): Extend directly off the Gen-1 limb into long forked branches!
        if (allowChildGens && g2 > 0.02) {
          for (const f2 of limb.gen2Forks) {
            const anchorIdx = Math.min(
              spine1.length - 1,
              Math.max(1, Math.floor(f2.attachT * (spine1.length - 1))),
            );
            const anchor = spine1[anchorIdx];
            const f2Col = f2.useSecondary ? br.color2 : br.color1;
            const f2Len = baseReach * f2.lengthFactor * g2;

            const spine2 = drawCurvedInkStroke(
              anchor.x,
              anchor.y,
              anchor.dir + f2.angleDelta + liveFlex * 0.65,
              f2Len,
              limb.baseWidth * 0.64 * unit,
              f2.curve + liveFlex * 0.8,
              limb.curve2 * 0.6,
              f2.bulbTip,
              limb.phase + 1.3,
              f2Col,
              0.94,
            );

            // Generation 3 (4th+ word): Tertiary outer twigs sprouting directly off Gen-2 forks!
            if (g3 > 0.02) {
              for (const tw of f2.gen3Twigs) {
                const twIdx = Math.min(
                  spine2.length - 1,
                  Math.max(1, Math.floor(tw.attachT * (spine2.length - 1))),
                );
                const twAnchor = spine2[twIdx];
                drawCurvedInkStroke(
                  twAnchor.x,
                  twAnchor.y,
                  twAnchor.dir + tw.angleDelta + liveFlex * 0.8,
                  baseReach * tw.lengthFactor * g3,
                  limb.baseWidth * 0.38 * unit,
                  tw.curve + liveFlex,
                  0.35,
                  0.95,
                  limb.phase + 2.7,
                  f2Col,
                  0.88,
                );
              }
            }
          }
        }
      };

      // Always render the 2 compact Gen-1 starter limbs (and their Gen-2 / Gen-3 extensions!)
      for (const limb of br.limbs) {
        renderLimbTree(limb, g1, true);
      }

      // At Gen 2 (3rd word), also sprout the 2 flanking shoots around the knot (which get Gen-3 extensions at 4+ words)
      if (g2 > 0.02) {
        for (const fl of br.flankLimbs) {
          renderLimbTree(fl, g2, g3 > 0.02);
        }
      }

      // 4b. Progressive splatter spray (sparse at Gen 1 -> fuller at Gen 2 -> rich outer spray at Gen 3)
      for (const sp of br.splatters) {
        const spGate = sp.minGen === 1 ? g1 : sp.minGen === 2 ? g2 : g3;
        if (spGate <= 0.04) continue;

        const liveDrift = Math.sin(elapsed * 0.65 * br.swirlVelocity + sp.phase) * 3.0 * unit;
        const dir = br.currentAngle + sp.angleOffset;
        const dist = knotRadius * 0.9 + baseReach * sp.distFactor * (0.65 + 0.35 * spGate) + liveDrift;
        const sx = kx + Math.cos(dir) * dist;
        const sy = ky + Math.sin(dir) * dist;
        const col = sp.useSecondary ? br.color2 : br.color1;

        ctx.beginPath();
        ctx.arc(sx, sy, sp.radius * spGate * (1 + hover * 0.18) * unit * fadeOut, 0, Math.PI * 2);
        ctx.fillStyle = rgbStr(col, (0.84 + 0.12 * hover) * spGate * fadeOut);
        ctx.fill();
      }

      ctx.restore();
    }

    // 5. BRANCH SPROUT HIGHLIGHT PULSES (live screen only — omitted in static prints/exports)
    if (!isExport) {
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
    }
  }
}

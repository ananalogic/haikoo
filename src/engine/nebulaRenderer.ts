import type { NebulaCloudSeed } from '../types';
import { HEPTA_RING_RADIUS } from './semantics';

const MAX_CLOUDS = 40;
const LUM_W = 80;
const LUM_H = 48;

interface ActiveCloudNode {
  id: string;
  targetAngle: number;
  currentAngle: number;
  radialJitter: number;
  branchTier: number;
  targetBranchOffset: number;
  currentBranchOffset: number;
  currentX: number;
  currentY: number;
  radius: number;
  color1: [number, number, number];
  color2: [number, number, number];
  luminance: number;
  bloom: number;
  swirlVelocity: number;
  targetStrength: number;
  currentStrength: number;
  phase: number;
  releasing: boolean;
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
    Math.max(0, Math.min(1, r + m)),
    Math.max(0, Math.min(1, g + m)),
    Math.max(0, Math.min(1, b + m)),
  ];
}

function srgbChannelToLinear(c: number): number {
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

const VERTEX_SHADER_SRC = `
attribute vec2 aPosition;
varying vec2 vUv;
void main() {
  vUv = aPosition * 0.5 + 0.5;
  gl_Position = vec4(aPosition, 0.0, 1.0);
}
`;

const FRAGMENT_SHADER_SRC = `
precision highp float;

varying vec2 vUv;

uniform vec2 uResolution;
uniform float uTime;
uniform float uRingRadius;
uniform float uCommitted;
uniform float uDissolve;
uniform int uCloudCount;

uniform vec4 uCloudPosRad[${MAX_CLOUDS}];   // xy = pos (0..1), z = radius, w = strength
uniform vec4 uCloudCol1[${MAX_CLOUDS}];     // rgb = primary sRGB, w = bloom
uniform vec4 uCloudCol2[${MAX_CLOUDS}];     // rgb = secondary sRGB, w = swirlVelocity

// 2D Simplex noise (Ashima / Gustavson)
vec3 mod289(vec3 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec2 mod289(vec2 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec3 permute(vec3 x) { return mod289(((x * 34.0) + 1.0) * x); }

float snoise(vec2 v) {
  const vec4 C = vec4(0.211324865405187, 0.366025403784439,
                     -0.577350269189626, 0.024390243902439);
  vec2 i  = floor(v + dot(v, C.yy));
  vec2 x0 = v - i + dot(i, C.xx);
  vec2 i1 = (x0.x > x0.y) ? vec2(1.0, 0.0) : vec2(0.0, 1.0);
  vec4 x12 = x0.xyxy + C.xxzz;
  x12.xy -= i1;
  i = mod289(i);
  vec3 p = permute(permute(i.y + vec3(0.0, i1.y, 1.0))
                 + i.x + vec3(0.0, i1.x, 1.0));
  vec3 m = max(0.5 - vec3(dot(x0, x0), dot(x12.xy, x12.xy), dot(x12.zw, x12.zw)), 0.0);
  m = m * m;
  m = m * m;
  vec3 x = 2.0 * fract(p * C.www) - 1.0;
  vec3 h = abs(x) - 0.5;
  vec3 ox = floor(x + 0.5);
  vec3 a0 = x - ox;
  m *= 1.79284291400159 - 0.85373472095314 * (a0 * a0 + h * h);
  vec3 g;
  g.x  = a0.x  * x0.x  + h.x  * x0.y;
  g.yz = a0.yz * x12.xz + h.yz * x12.yw;
  return 130.0 * dot(m, g);
}

float fbm(vec2 p) {
  float value = 0.0;
  float amp = 0.52;
  mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
  for (int i = 0; i < 4; i++) {
    value += amp * (snoise(p) * 0.5 + 0.5);
    p = rot * p * 2.04 + vec2(1.7, 9.2);
    amp *= 0.5;
  }
  return value;
}

void main() {
  // Flip Y so UV (0,0) matches top-left screen coordinates
  vec2 uv = vec2(vUv.x, 1.0 - vUv.y);
  float aspect = uResolution.x / max(1.0, uResolution.y);

  vec2 centered = uv - 0.5;
  vec2 aspectVec = vec2(centered.x * aspect, centered.y);
  float pixelRadius = length(aspectVec);

  // Domain-warped organic liquid nebula coordinates (continuous living motion)
  float dissolveTurbulence = 1.0 + uDissolve * 1.9;
  vec2 np = aspectVec * (3.1 * dissolveTurbulence);
  float t = uTime;

  vec2 q = vec2(
    fbm(np + vec2(0.0, t * 0.065)),
    fbm(np + vec2(5.2, -t * 0.058))
  );

  vec2 r = vec2(
    fbm(np * 1.4 + 1.65 * q + vec2(1.7, t * 0.085)),
    fbm(np * 1.4 + 1.65 * q + vec2(8.3, -t * 0.075))
  );

  float baseWisps = fbm(np * 1.15 + 1.55 * r);
  float fineFilaments = smoothstep(0.26, 0.86, baseWisps + 0.24 * (r.x - 0.5));

  // Soft organic ring-band confinement (NO drawn outline — purely keeps splashes hugging the invisible circle)
  float radialWisp = (baseWisps - 0.5) * 0.072;
  float ringDist = abs(pixelRadius - uRingRadius + radialWisp);
  float bandWidth = mix(0.115, 0.132, uCommitted) + uDissolve * 0.14;
  float ringEnvelope = 1.0 - smoothstep(bandWidth * 0.36, bandWidth, ringDist);

  // Generous inner sanctuary protection so the centered poem always has crisp white breathing room
  float innerSanctuary = smoothstep(uRingRadius * 0.68, uRingRadius * 0.88, pixelRadius + radialWisp * 0.65);

  // Preserve the open top gap at 12 o'clock (between 11 o'clock and 1 o'clock)
  // atan(x, -y) == 0.0 directly at 12 o'clock (top)
  float angleFromTop = abs(atan(aspectVec.x, -aspectVec.y));
  float topOpeningMask = smoothstep(0.24, 0.52, angleFromTop + (baseWisps - 0.5) * 0.14);

  // Soft outer viewport fade so deep 3-tier branches breathe naturally without harsh edge clipping
  float outerBranchMask = 1.0 - smoothstep(0.45, 0.54, pixelRadius + radialWisp * 0.5);

  float ringFieldMask = ringEnvelope * innerSanctuary * topOpeningMask;
  float branchFieldMask = innerSanctuary * topOpeningMask * outerBranchMask;

  vec3 pigmentWeightedColor = vec3(0.0);
  float pigmentDensity = 0.0;
  vec3 nocturnalColor = vec3(0.0);
  float nocturnalDensity = 0.0;
  vec3 emissiveGlow = vec3(0.0);

  for (int i = 0; i < ${MAX_CLOUDS}; i++) {
    if (i >= uCloudCount) break;

    vec4 pr = uCloudPosRad[i];
    float strength = pr.w;
    if (strength <= 0.001) continue;

    vec4 c1 = uCloudCol1[i];
    vec4 c2 = uCloudCol2[i];
    float bloom = c1.w;
    float isBranch = step(c2.w, 0.0); // negative w => outward category tree branch node
    float swirl = abs(c2.w);

    vec2 delta = uv - pr.xy;
    delta.x *= aspect;

    // Express local offset in (radial, tangential) coordinates relative to this node's angle
    vec2 nodeVec = vec2((pr.x - 0.5) * aspect, pr.y - 0.5);
    float nodeLen = max(0.001, length(nodeVec));
    vec2 radDir = nodeVec / nodeLen;
    vec2 tanDir = vec2(-radDir.y, radDir.x);

    // Local fluid swirl warp confined tightly around the splash or outward branch limb
    float dist = length(delta);
    float swirlAngle = swirl * (0.48 * sin(t * 0.42 + float(i) * 1.7) + 0.55 * (q.x - 0.5)) * exp(-dist * 5.2);
    float cs = cos(swirlAngle);
    float sn = sin(swirlAngle);
    vec2 warpedDelta = mat2(cs, -sn, sn, cs) * delta;
    warpedDelta += (r - 0.5) * (mix(0.064, 0.056, isBranch) + 0.10 * uDissolve);

    // Ring splashes stretch tangentially along the circle;
    // Outward category branches stretch radially outward like slender living tree plumes!
    float localRad = dot(warpedDelta, radDir);
    float localTan = dot(warpedDelta, tanDir);
    float rad = pr.z * (1.0 + uCommitted * 0.08 + uDissolve * 0.95);
    float sigmaR = rad * mix(0.84, 1.78, isBranch);
    float sigmaT = rad * mix(1.48, 0.58, isBranch);

    float ellipDist2 = (localRad * localRad) / max(0.0004, sigmaR * sigmaR)
                     + (localTan * localTan) / max(0.0004, sigmaT * sigmaT);
    float gauss = exp(-ellipDist2 * 0.62);

    // Modulate with living billowing FBM liquid marbling
    float localNoise = fbm(warpedDelta * mix(5.6, 6.8, isBranch) + vec2(float(i) * 3.1, t * 0.11 * swirl) + q);
    float cloudShape = gauss * mix(0.26, 1.48, smoothstep(0.16, 0.84, localNoise));
    float nodeMask = mix(ringFieldMask, branchFieldMask, isBranch);
    float density = cloudShape * strength * nodeMask * (1.0 - uDissolve);

    if (density <= 0.0001) continue;

    float hueMix = smoothstep(0.20, 0.80, localNoise * 0.62 + r.y * 0.38);
    vec3 col = mix(c1.rgb, c2.rgb, hueMix);

    float colLum = dot(col, vec3(0.2126, 0.7152, 0.0722));

    if (colLum < 0.30) {
      nocturnalColor += col * (density * 1.48);
      nocturnalDensity += density * 1.48;
    } else {
      vec3 bodyCol = col;
      if (colLum > 0.68) {
        bodyCol = mix(col, col * vec3(0.98, 0.88, 0.74), 0.24);
      }
      pigmentWeightedColor += bodyCol * density;
      pigmentDensity += density;
    }

    // Subtle luminous marbled filaments moving within the splash
    float ridgeSignal = clamp(localNoise * 0.56 + fineFilaments * 0.58, 0.0, 1.0);
    float sparkRidge = pow(ridgeSignal, 3.0);
    emissiveGlow += col * (bloom * density * sparkRidge * 1.35);
  }

  vec3 canvasWhite = vec3(1.0);
  float totalDensity = pigmentDensity + nocturnalDensity;

  if (totalDensity <= 0.0001) {
    gl_FragColor = vec4(canvasWhite, 1.0);
    return;
  }

  vec3 composed = canvasWhite;

  if (pigmentDensity > 0.0001) {
    vec3 avgChromatic = pigmentWeightedColor / pigmentDensity;
    float chromOpacity = smoothstep(0.0, 1.0, 1.0 - exp(-pigmentDensity * 1.65));
    composed = mix(composed, avgChromatic, chromOpacity);
  }

  if (nocturnalDensity > 0.0001) {
    vec3 avgNocturnal = nocturnalColor / nocturnalDensity;
    float nocOpacity = smoothstep(0.0, 1.0, 1.0 - exp(-nocturnalDensity * 1.95));
    composed = mix(composed, avgNocturnal, nocOpacity);
  }

  float darkBoost = smoothstep(0.0, 0.75, nocturnalDensity);
  float glowReceptivity = mix(0.32, 1.05, clamp(totalDensity * 0.55 + darkBoost * 0.65, 0.0, 1.0));
  vec3 bloomContribution = emissiveGlow * glowReceptivity * branchFieldMask * (1.0 - uDissolve);
  composed = 1.0 - (1.0 - composed) * exp(-bloomContribution * 1.25);

  gl_FragColor = vec4(clamp(composed, 0.0, 1.0), 1.0);
}
`;

export class NebulaRenderer {
  private canvas: HTMLCanvasElement;
  private gl: WebGLRenderingContext | null = null;
  private ctx2d: CanvasRenderingContext2D | null = null;

  private program: WebGLProgram | null = null;
  private quadBuffer: WebGLBuffer | null = null;

  // Low-res FBO for live luminance sampling
  private lumFbo: WebGLFramebuffer | null = null;
  private lumTex: WebGLTexture | null = null;
  private lumPixels = new Uint8Array(LUM_W * LUM_H * 4);
  private lumGrid = new Float32Array(LUM_W * LUM_H).fill(1.0);

  private fallbackOffscreen: HTMLCanvasElement | null = null;
  private fallbackCtx: CanvasRenderingContext2D | null = null;

  private uniforms: Record<string, WebGLUniformLocation | null> = {};

  private nodes: ActiveCloudNode[] = [];
  private rafId: number | null = null;
  private startTime = performance.now();
  private lastFrameTime = performance.now();
  private frameCounter = 0;

  private targetCommitted = 0.0;
  private currentCommitted = 0.0;

  private dissolving = false;
  private dissolveProgress = 0.0;
  private dissolveDuration = 1.65;

  private posRadData = new Float32Array(MAX_CLOUDS * 4);
  private col1Data = new Float32Array(MAX_CLOUDS * 4);
  private col2Data = new Float32Array(MAX_CLOUDS * 4);

  private onFrameCallback?: () => void;

  constructor(canvas: HTMLCanvasElement, onFrame?: () => void) {
    this.canvas = canvas;
    this.onFrameCallback = onFrame;
    this.initContext();
    this.resize();
  }

  private initContext(): void {
    const gl =
      (this.canvas.getContext('webgl', {
        alpha: false,
        antialias: false,
        depth: false,
        stencil: false,
        premultipliedAlpha: false,
      }) as WebGLRenderingContext | null) ||
      (this.canvas.getContext('experimental-webgl') as WebGLRenderingContext | null);

    if (gl && this.initWebGL(gl)) {
      this.gl = gl;
      return;
    }

    this.gl = null;
    this.ctx2d = this.canvas.getContext('2d');
    this.fallbackOffscreen = document.createElement('canvas');
    this.fallbackOffscreen.width = LUM_W;
    this.fallbackOffscreen.height = LUM_H;
    this.fallbackCtx = this.fallbackOffscreen.getContext('2d', { willReadFrequently: true });
  }

  private compileShader(gl: WebGLRenderingContext, type: number, src: string): WebGLShader | null {
    const shader = gl.createShader(type);
    if (!shader) return null;
    gl.shaderSource(shader, src);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      gl.deleteShader(shader);
      return null;
    }
    return shader;
  }

  private initWebGL(gl: WebGLRenderingContext): boolean {
    const vs = this.compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER_SRC);
    const fs = this.compileShader(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER_SRC);
    if (!vs || !fs) return false;

    const prog = gl.createProgram();
    if (!prog) return false;
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);

    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      gl.deleteProgram(prog);
      return false;
    }

    this.program = prog;
    gl.useProgram(prog);

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
      gl.STATIC_DRAW,
    );
    this.quadBuffer = buf;

    const aPos = gl.getAttribLocation(prog, 'aPosition');
    gl.enableVertexAttribArray(aPos);
    gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

    this.uniforms = {
      uResolution: gl.getUniformLocation(prog, 'uResolution'),
      uTime: gl.getUniformLocation(prog, 'uTime'),
      uRingRadius: gl.getUniformLocation(prog, 'uRingRadius'),
      uCommitted: gl.getUniformLocation(prog, 'uCommitted'),
      uDissolve: gl.getUniformLocation(prog, 'uDissolve'),
      uCloudCount: gl.getUniformLocation(prog, 'uCloudCount'),
      uCloudPosRad: gl.getUniformLocation(prog, 'uCloudPosRad[0]'),
      uCloudCol1: gl.getUniformLocation(prog, 'uCloudCol1[0]'),
      uCloudCol2: gl.getUniformLocation(prog, 'uCloudCol2[0]'),
    };

    const tex = gl.createTexture();
    const fbo = gl.createFramebuffer();
    if (tex && fbo) {
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        gl.RGBA,
        LUM_W,
        LUM_H,
        0,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        null,
      );
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
      if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE) {
        this.lumTex = tex;
        this.lumFbo = fbo;
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }

    return true;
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

  /**
   * Transitions between Drafting (`safeZone=true` -> `committed=0`) and Committed (`safeZone=false` -> `committed=1`).
   */
  public setSafeZone(drafting: boolean, immediate = false): void {
    this.targetCommitted = drafting ? 0.0 : 1.0;
    if (immediate) {
      this.currentCommitted = this.targetCommitted;
    }
  }

  private getEffectiveRingRadius(): number {
    const aspect = this.canvas.width / Math.max(1, this.canvas.height);
    return Math.min(HEPTA_RING_RADIUS, aspect * 0.37);
  }

  /**
   * Synchronizes active procedural splash nodes along the clockwise 1-to-11 o'clock Heptapod circle.
   */
  public syncSeeds(seeds: NebulaCloudSeed[], immediate = false): void {
    const incomingIds = new Set(seeds.map((s) => s.id));

    for (const node of this.nodes) {
      if (!incomingIds.has(node.id)) {
        node.releasing = true;
        node.targetStrength = 0;
      }
    }

    const existingMap = new Map(this.nodes.map((n) => [n.id, n]));
    const aspect = this.canvas.width / Math.max(1, this.canvas.height);
    const ringR = this.getEffectiveRingRadius();

    for (let idx = 0; idx < seeds.length; idx++) {
      const seed = seeds[idx];
      const existing = existingMap.get(seed.id);
      const { profile } = seed;

      const targetAngle =
        typeof seed.angle === 'number'
          ? seed.angle
          : -Math.PI / 3 + (seeds.length > 1 ? (idx / (seeds.length - 1)) * ((5 * Math.PI) / 3) : 0);
      const radialJitter = typeof seed.radialJitter === 'number' ? seed.radialJitter : 0;
      const branchTier = seed.branchTier ?? 0;
      const targetBranchOffset = seed.branchRadialOffset ?? 0;

      const c1 = hslToRgb(
        profile.hue,
        Math.min(1, profile.saturation * 1.08),
        profile.luminance,
      );
      const c2 = hslToRgb(
        profile.secondaryHue,
        Math.min(1, profile.saturation * 0.98),
        Math.max(0.08, Math.min(0.88, profile.luminance + (profile.luminance < 0.3 ? 0.08 : -0.06))),
      );

      if (existing) {
        existing.releasing = false;
        existing.targetAngle = targetAngle;
        existing.radialJitter = radialJitter;
        existing.branchTier = branchTier;
        existing.targetBranchOffset = targetBranchOffset;
        existing.radius = seed.radius;
        existing.color1 = c1;
        existing.color2 = c2;
        existing.luminance = profile.luminance;
        existing.bloom = profile.bloom;
        existing.swirlVelocity = profile.swirlVelocity;
        existing.targetStrength = profile.weight;
        if (immediate) {
          existing.currentAngle = targetAngle;
          existing.currentBranchOffset = targetBranchOffset;
          existing.currentStrength = profile.weight;
        }
      } else {
        const phase = ((profile.seed % 1000) / 1000) * Math.PI * 2;
        // New branch nodes sprout outward smoothly from the circle ring!
        const initialBranchOffset = immediate ? targetBranchOffset : 0;
        const r = ringR + radialJitter + initialBranchOffset;
        const startX = 0.5 + (Math.cos(targetAngle) * r) / Math.max(0.4, aspect);
        const startY = 0.5 + Math.sin(targetAngle) * r;

        this.nodes.push({
          id: seed.id,
          targetAngle,
          currentAngle: targetAngle,
          radialJitter,
          branchTier,
          targetBranchOffset,
          currentBranchOffset: initialBranchOffset,
          currentX: startX,
          currentY: startY,
          radius: seed.radius,
          color1: c1,
          color2: c2,
          luminance: profile.luminance,
          bloom: profile.bloom,
          swirlVelocity: profile.swirlVelocity,
          targetStrength: profile.weight,
          currentStrength: immediate ? profile.weight : 0.01,
          phase,
          releasing: false,
        });
      }
    }

    if (this.nodes.length > MAX_CLOUDS) {
      this.nodes.sort((a, b) => {
        if (a.releasing !== b.releasing) return a.releasing ? -1 : 1;
        return 0;
      });
      while (this.nodes.length > MAX_CLOUDS) {
        this.nodes.shift();
      }
    }
  }

  public triggerDissolve(durationSec = 1.65): void {
    this.dissolving = true;
    this.dissolveProgress = 0.0;
    this.dissolveDuration = durationSec;
  }

  public resetToCleanWhite(): void {
    this.nodes = [];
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
    if (this.gl) {
      if (this.lumFbo) this.gl.deleteFramebuffer(this.lumFbo);
      if (this.lumTex) this.gl.deleteTexture(this.lumTex);
      if (this.quadBuffer) this.gl.deleteBuffer(this.quadBuffer);
      if (this.program) this.gl.deleteProgram(this.program);
    }
    this.lumFbo = null;
    this.lumTex = null;
    this.quadBuffer = null;
    this.program = null;
  }

  private step(now: number): void {
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastFrameTime) / 1000));
    this.lastFrameTime = now;
    const elapsed = (now - this.startTime) / 1000;
    this.frameCounter += 1;

    this.currentCommitted +=
      (this.targetCommitted - this.currentCommitted) * (1 - Math.exp(-2.6 * dt));

    if (this.dissolving) {
      this.dissolveProgress = Math.min(1.0, this.dissolveProgress + dt / this.dissolveDuration);
    }

    const aspect = this.canvas.width / Math.max(1, this.canvas.height);
    const ringR = this.getEffectiveRingRadius();

    for (let i = this.nodes.length - 1; i >= 0; i--) {
      const node = this.nodes[i];
      const rate = node.releasing ? 3.0 : 2.6;
      node.currentStrength +=
        (node.targetStrength - node.currentStrength) * (1 - Math.exp(-rate * dt));

      if (node.releasing && node.currentStrength < 0.006) {
        this.nodes.splice(i, 1);
        continue;
      }

      // Smoothly glide along the circle and grow outward along category branches
      node.currentAngle +=
        (node.targetAngle - node.currentAngle) * (1 - Math.exp(-3.4 * dt));
      node.currentBranchOffset +=
        (node.targetBranchOffset - node.currentBranchOffset) * (1 - Math.exp(-2.4 * dt));

      // Continuous organic breathing & gentle sway (branches sway slightly more at outer tips like living fronds)
      const spd = 0.34 * node.swirlVelocity;
      const swayAmp = node.branchTier > 0 ? 0.028 + node.branchTier * 0.012 : 0.036;
      const swayAngle = Math.sin(elapsed * spd + node.phase) * swayAmp;
      const breatheR = Math.cos(elapsed * spd * 1.15 + node.phase * 1.3) * 0.011;
      const dissolveExpand = this.dissolveProgress * this.dissolveProgress * 0.22;

      const liveAngle = node.currentAngle + swayAngle;
      const liveR = ringR + node.radialJitter + node.currentBranchOffset + breatheR + dissolveExpand;

      node.currentX = 0.5 + (Math.cos(liveAngle) * liveR) / Math.max(0.4, aspect);
      node.currentY = 0.5 + Math.sin(liveAngle) * liveR;
    }

    if (this.gl && this.program) {
      this.renderWebGL(elapsed, ringR);
    } else if (this.ctx2d) {
      this.renderCanvas2DFallback(elapsed, ringR);
    }

    if (this.onFrameCallback) {
      this.onFrameCallback();
    }
  }

  private renderWebGL(elapsed: number, ringR: number): void {
    const gl = this.gl!;
    const count = Math.min(MAX_CLOUDS, this.nodes.length);

    for (let i = 0; i < count; i++) {
      const n = this.nodes[i];
      const o = i * 4;
      this.posRadData[o] = n.currentX;
      this.posRadData[o + 1] = n.currentY;
      this.posRadData[o + 2] = n.radius;
      this.posRadData[o + 3] = n.currentStrength;

      this.col1Data[o] = n.color1[0];
      this.col1Data[o + 1] = n.color1[1];
      this.col1Data[o + 2] = n.color1[2];
      this.col1Data[o + 3] = n.bloom;

      this.col2Data[o] = n.color2[0];
      this.col2Data[o + 1] = n.color2[1];
      this.col2Data[o + 2] = n.color2[2];
      // Negative swirlVelocity signals an outward category branch node to the fragment shader
      this.col2Data[o + 3] = n.branchTier > 0 ? -Math.abs(n.swirlVelocity) : Math.abs(n.swirlVelocity);
    }

    gl.useProgram(this.program);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quadBuffer);

    gl.uniform1f(this.uniforms.uTime, elapsed);
    gl.uniform1f(this.uniforms.uRingRadius, ringR);
    gl.uniform1f(this.uniforms.uCommitted, this.currentCommitted);
    gl.uniform1f(this.uniforms.uDissolve, this.dissolveProgress);
    gl.uniform1i(this.uniforms.uCloudCount, count);

    if (count > 0) {
      gl.uniform4fv(this.uniforms.uCloudPosRad, this.posRadData);
      gl.uniform4fv(this.uniforms.uCloudCol1, this.col1Data);
      gl.uniform4fv(this.uniforms.uCloudCol2, this.col2Data);
    }

    // 1. Full-resolution screen pass
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.uniform2f(this.uniforms.uResolution, this.canvas.width, this.canvas.height);
    gl.drawArrays(gl.TRIANGLES, 0, 6);

    // 2. Downsampled 80x48 luminance readback every 2nd frame (~30Hz)
    if (this.lumFbo && (this.frameCounter % 2 === 0 || count === 0)) {
      if (count === 0) {
        this.lumGrid.fill(1.0);
      } else {
        gl.bindFramebuffer(gl.FRAMEBUFFER, this.lumFbo);
        gl.viewport(0, 0, LUM_W, LUM_H);
        const aspect = this.canvas.width / Math.max(1, this.canvas.height);
        gl.uniform2f(this.uniforms.uResolution, LUM_H * aspect, LUM_H);
        gl.drawArrays(gl.TRIANGLES, 0, 6);
        gl.readPixels(0, 0, LUM_W, LUM_H, gl.RGBA, gl.UNSIGNED_BYTE, this.lumPixels);
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);

        for (let row = 0; row < LUM_H; row++) {
          const glRow = LUM_H - 1 - row;
          const dstOffset = row * LUM_W;
          const srcOffset = glRow * LUM_W * 4;
          for (let col = 0; col < LUM_W; col++) {
            const p = srcOffset + col * 4;
            const rLin = srgbChannelToLinear(this.lumPixels[p] / 255);
            const gLin = srgbChannelToLinear(this.lumPixels[p + 1] / 255);
            const bLin = srgbChannelToLinear(this.lumPixels[p + 2] / 255);
            this.lumGrid[dstOffset + col] = 0.2126 * rLin + 0.7152 * gLin + 0.0722 * bLin;
          }
        }
      }
    }
  }

  private renderCanvas2DFallback(elapsed: number, ringR: number): void {
    const ctx = this.ctx2d!;
    const w = this.canvas.width;
    const h = this.canvas.height;

    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, w, h);

    if (this.nodes.length === 0) {
      this.lumGrid.fill(1.0);
      return;
    }

    for (const n of this.nodes) {
      const alpha = Math.min(0.85, n.currentStrength * 0.65 * (1 - this.dissolveProgress));
      if (alpha <= 0.01) continue;

      const cx = n.currentX * w;
      const cy = n.currentY * h;
      const rad = n.radius * h * 1.35;

      const r1 = Math.round(n.color1[0] * 255);
      const g1 = Math.round(n.color1[1] * 255);
      const b1 = Math.round(n.color1[2] * 255);
      const r2 = Math.round(n.color2[0] * 255);
      const g2 = Math.round(n.color2[1] * 255);
      const b2 = Math.round(n.color2[2] * 255);

      const wobbleX = Math.cos(elapsed * 0.7 + n.phase) * rad * 0.12;
      const wobbleY = Math.sin(elapsed * 0.6 + n.phase) * rad * 0.12;

      const grad = ctx.createRadialGradient(
        cx + wobbleX,
        cy + wobbleY,
        rad * 0.05,
        cx,
        cy,
        rad,
      );
      grad.addColorStop(0, `rgba(${r1}, ${g1}, ${b1}, ${alpha})`);
      grad.addColorStop(0.55, `rgba(${r2}, ${g2}, ${b2}, ${alpha * 0.45})`);
      grad.addColorStop(1, `rgba(${r2}, ${g2}, ${b2}, 0)`);

      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(cx, cy, rad, 0, Math.PI * 2);
      ctx.fill();
    }

    // Keep inner sanctuary crisp white
    const innerR = ringR * h * 0.74;
    const innerGrad = ctx.createRadialGradient(w * 0.5, h * 0.5, innerR * 0.5, w * 0.5, h * 0.5, innerR);
    innerGrad.addColorStop(0, 'rgba(255, 255, 255, 1)');
    innerGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = innerGrad;
    ctx.fillRect(0, 0, w, h);

    if (this.fallbackCtx && this.fallbackOffscreen && this.frameCounter % 2 === 0) {
      this.fallbackCtx.drawImage(this.canvas, 0, 0, LUM_W, LUM_H);
      const img = this.fallbackCtx.getImageData(0, 0, LUM_W, LUM_H).data;
      for (let i = 0; i < LUM_W * LUM_H; i++) {
        const p = i * 4;
        const rLin = srgbChannelToLinear(img[p] / 255);
        const gLin = srgbChannelToLinear(img[p + 1] / 255);
        const bLin = srgbChannelToLinear(img[p + 2] / 255);
        this.lumGrid[i] = 0.2126 * rLin + 0.7152 * gLin + 0.0722 * bLin;
      }
    }
  }
}

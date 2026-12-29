import React, { useCallback, useEffect, useRef, useState } from 'react';

interface GuideModalProps {
  isOpen: boolean;
  onClose: () => void;
}

interface OnboardingStep {
  title: string;
  body: string;
}

interface InkParticle {
  startX: number;
  startY: number;
  endX: number;
  endY: number;
  delay: number;
  duration: number;
  size: number;
  seed: number;
  swirlAmp: number;
  color: string;
  maxAlpha: number;
}

type GuidePhase = 'closed' | 'forming' | 'open' | 'dissolving';

const STEPS: readonly OnboardingStep[] = [
  {
    title: 'Haiku Rhythm',
    body: 'Write across three lines. Quiet counters light up with a green dot when a line hits 5, 7, or 5 syllables, without ever blocking free writing.',
  },
  {
    title: 'Words Become Ink',
    body: 'Each word paints the open circle clockwise by meaning. Using 2 or more words from the same family sprouts a branch; 3 or more words grow deeper forks and splatters.',
  },
  {
    title: 'Touch & Listen',
    body: 'Hover on desktop or tap on mobile over any branch to gently sway it, glow the words that grew it, and hear its low melodic hum.',
  },
  {
    title: 'Preserve, Share & Print',
    body: "Preserve plays your poem's melody and saves it to Living Branches. Share copies a live link, saves an image, or prints in A5, A4, A3, or Square.",
  },
];

// Open-top circle geometry: 1 o'clock (-60deg) sweeping 300deg clockwise to 11 o'clock (240deg)
const RING_RADIUS = 194;
const RING_CX = 210;
const RING_CY = 210;
const START_ANGLE = -Math.PI / 3;
const END_ANGLE = (4 * Math.PI) / 3;
const ARC_SPAN = END_ANGLE - START_ANGLE;
const ARC_LENGTH = 2 * Math.PI * RING_RADIUS * (300 / 360);

const START_X = (RING_CX + RING_RADIUS * Math.cos(START_ANGLE)).toFixed(2);
const START_Y = (RING_CY + RING_RADIUS * Math.sin(START_ANGLE)).toFixed(2);
const END_X = (RING_CX + RING_RADIUS * Math.cos(END_ANGLE)).toFixed(2);
const END_Y = (RING_CY + RING_RADIUS * Math.sin(END_ANGLE)).toFixed(2);
const OPEN_ARC_PATH = `M ${START_X} ${START_Y} A ${RING_RADIUS} ${RING_RADIUS} 0 1 1 ${END_X} ${END_Y}`;

/**
 * Rasterizes a DOM text element (single-line heading or wrapped paragraph) into
 * drifting ink dust particles positioned identically on screen so text forms &
 * dissipates in sync with the open-circle ink particles.
 */
function sampleElementTextParticles(
  el: HTMLElement | null,
  mode: 'forming' | 'dissolving',
  boxSize: number,
  colorHex: string,
  uppercase: boolean,
): InkParticle[] {
  if (!el) return [];
  const rawText = (el.textContent ?? '').trim();
  if (!rawText) return [];
  const text = uppercase ? rawText.toUpperCase() : rawText;

  const rect = el.getBoundingClientRect();
  const w = Math.ceil(rect.width);
  const h = Math.ceil(rect.height);
  if (w <= 4 || h <= 4) return [];

  const off = document.createElement('canvas');
  off.width = w;
  off.height = h;
  const oCtx = off.getContext('2d');
  if (!oCtx) return [];

  const computed = window.getComputedStyle(el);
  const fontSize = parseFloat(computed.fontSize) || 15;
  const lineHeight = parseFloat(computed.lineHeight) || fontSize * 1.6;
  const letterSpacing = parseFloat(computed.letterSpacing) || 0;

  oCtx.font = `${computed.fontStyle} ${computed.fontWeight} ${computed.fontSize} ${computed.fontFamily}`;
  oCtx.fillStyle = colorHex;
  oCtx.textAlign = 'center';
  oCtx.textBaseline = 'middle';

  // Word-wrap lines to match the rendered element width
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    const extraSpacing = letterSpacing > 0 ? (candidate.length - 1) * letterSpacing : 0;
    if (current && oCtx.measureText(candidate).width + extraSpacing > w + 2) {
      lines.push(current);
      current = word;
    } else {
      current = candidate;
    }
  }
  if (current) lines.push(current);

  const totalTextH = lines.length * lineHeight;
  const startY = Math.max(lineHeight * 0.5, (h - totalTextH) * 0.5 + lineHeight * 0.5);

  lines.forEach((line, idx) => {
    const y = startY + idx * lineHeight;
    if (letterSpacing > 0.5) {
      // Draw spaced uppercase characters individually so heading particles match tracking
      const chars = Array.from(line);
      const widths = chars.map((c) => oCtx.measureText(c).width);
      const totalW =
        widths.reduce((acc, cw) => acc + cw, 0) + Math.max(0, chars.length - 1) * letterSpacing;
      let cx = w * 0.5 - totalW * 0.5;
      oCtx.textAlign = 'left';
      chars.forEach((ch, cIdx) => {
        oCtx.fillText(ch, cx, y);
        cx += widths[cIdx] + letterSpacing;
      });
      oCtx.textAlign = 'center';
    } else {
      oCtx.fillText(line, w * 0.5, y);
    }
  });

  const data = oCtx.getImageData(0, 0, w, h).data;
  const particles: InkParticle[] = [];
  const step = 3;

  for (let y = 0; y < h; y += step) {
    for (let x = 0; x < w; x += step) {
      const alpha = data[(y * w + x) * 4 + 3];
      if (alpha < 48) continue;

      const s1 = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
      const r1 = s1 - Math.floor(s1);
      const s2 = Math.sin(y * 39.346 + x * 11.135) * 24634.6345;
      const r2 = s2 - Math.floor(s2);
      const s3 = Math.sin((x + y) * 27.13) * 19532.4211;
      const r3 = s3 - Math.floor(s3);

      const homeX = rect.left + x;
      const homeY = rect.top + y;
      const normX = x / Math.max(1, w);

      // Drift outward on the same breezy curl field as the ring particles
      const driftX = (mode === 'dissolving' ? 42 + r1 * 115 : -(36 + r1 * 96)) + (r2 - 0.5) * 44;
      const driftY = -(24 + r2 * 82) + (r3 - 0.5) * 40;
      const outerX = homeX + driftX * (boxSize / 520);
      const outerY = homeY + driftY * (boxSize / 520);

      particles.push({
        startX: mode === 'forming' ? outerX : homeX,
        startY: mode === 'forming' ? outerY : homeY,
        endX: mode === 'forming' ? homeX : outerX,
        endY: mode === 'forming' ? homeY : outerY,
        delay: normX * 0.28 + r3 * 0.14,
        duration: 1.0 + r1 * 0.46,
        size: 1.25 + r2 * 1.45,
        seed: r1 * Math.PI * 2,
        swirlAmp: (r2 - 0.5) * 34,
        color: colorHex,
        maxAlpha: Math.min(0.92, (alpha / 255) * 0.92),
      });
    }
  }

  return particles;
}

export const GuideModal: React.FC<GuideModalProps> = ({ isOpen, onClose }) => {
  const [stepIndex, setStepIndex] = useState<number>(0);
  const [phase, setPhase] = useState<GuidePhase>('closed');
  const [ringVisible, setRingVisible] = useState<boolean>(false);
  const [backdropVisible, setBackdropVisible] = useState<boolean>(false);

  const ringContainerRef = useRef<HTMLDivElement | null>(null);
  const titleRef = useRef<HTMLHeadingElement | null>(null);
  const bodyRef = useRef<HTMLParagraphElement | null>(null);
  const particleCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const phaseRef = useRef<GuidePhase>('closed');

  const stopAnimation = useCallback(() => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  }, []);

  /**
   * Builds ink dust particles for both the 1-to-11 open circle AND the step title/body text,
   * either coalescing inward ('forming') or sweeping outward ('dissolving').
   */
  const runParticleTransition = useCallback(
    (mode: 'forming' | 'dissolving', activeProgress: number, onDone?: () => void) => {
      stopAnimation();

      const canvas = particleCanvasRef.current;
      const container = ringContainerRef.current;
      if (!canvas || !container) {
        onDone?.();
        return;
      }

      const ctx = canvas.getContext('2d');
      if (!ctx) {
        onDone?.();
        return;
      }

      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(vw * dpr);
      canvas.height = Math.round(vh * dpr);

      const rect = container.getBoundingClientRect();
      const boxSize = Math.max(260, rect.width || 420);
      const cx = rect.left + rect.width * 0.5;
      const cy = rect.top + rect.height * 0.5;
      const radiusPx = (RING_RADIUS / 420) * boxSize;

      const count = 460;
      const particles: InkParticle[] = [];

      for (let i = 0; i < count; i++) {
        const u = i / (count - 1);
        const angle = START_ANGLE + u * ARC_SPAN;
        const ringX = cx + Math.cos(angle) * radiusPx;
        const ringY = cy + Math.sin(angle) * radiusPx;

        const s1 = Math.sin(i * 12.9898 + 4.1414) * 43758.5453;
        const r1 = s1 - Math.floor(s1);
        const s2 = Math.sin(i * 78.233 + 1.618) * 24634.6345;
        const r2 = s2 - Math.floor(s2);
        const s3 = Math.sin(i * 39.346 + 9.21) * 19532.4211;
        const r3 = s3 - Math.floor(s3);

        const scatterDist = (0.26 + Math.pow(r1, 0.85) * 0.44) * boxSize;
        const scatterAngle = angle + (r2 - 0.5) * 1.45;
        const outerX =
          ringX +
          Math.cos(scatterAngle) * scatterDist +
          (mode === 'dissolving' ? 28 + r3 * 64 : -(18 + r3 * 48));
        const outerY =
          ringY +
          Math.sin(scatterAngle) * scatterDist -
          (18 + r2 * 56);

        const isActiveArc = u <= activeProgress + 0.01;
        const baseSize = isActiveArc
          ? 2.1 + Math.pow(r2, 1.2) * 3.1
          : 1.7 + Math.pow(r2, 1.3) * 2.6;

        particles.push({
          startX: mode === 'forming' ? outerX : ringX,
          startY: mode === 'forming' ? outerY : ringY,
          endX: mode === 'forming' ? ringX : outerX,
          endY: mode === 'forming' ? ringY : outerY,
          delay: u * 0.36 + r3 * 0.16,
          duration: 1.15 + r1 * 0.48,
          size: baseSize,
          seed: r1 * Math.PI * 2,
          swirlAmp: (r2 - 0.5) * 56,
          color: isActiveArc ? '#525252' : '#A8A8A8',
          maxAlpha: isActiveArc ? 0.92 : 0.72,
        });
      }

      // Include title & body text particles so text forms and dissipates identically to the circle
      const titleParticles = sampleElementTextParticles(
        titleRef.current,
        mode,
        boxSize,
        '#2D2D2D',
        true,
      );
      const bodyParticles = sampleElementTextParticles(
        bodyRef.current,
        mode,
        boxSize,
        '#818181',
        false,
      );
      particles.push(...titleParticles, ...bodyParticles);

      const startTime = performance.now();
      let midTriggered = false;

      const tick = (now: number) => {
        const elapsed = (now - startTime) / 1000;

        if (mode === 'forming' && !midTriggered && elapsed >= 1.05) {
          midTriggered = true;
          setRingVisible(true);
          phaseRef.current = 'open';
          setPhase('open');
        } else if (mode === 'dissolving' && !midTriggered && elapsed >= 0.85) {
          midTriggered = true;
          setBackdropVisible(false);
        }

        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, vw, vh);

        const formGlobalFade =
          mode === 'forming'
            ? elapsed < 1.25
              ? 1
              : Math.max(0, 1 - (elapsed - 1.25) / 0.85)
            : 1;

        let anyVisible = false;

        if (formGlobalFade > 0.005) {
          for (let i = 0; i < particles.length; i++) {
            const p = particles[i];
            const localT = (elapsed - p.delay) / p.duration;
            if (localT <= 0) {
              if (mode === 'dissolving') {
                anyVisible = true;
                ctx.globalAlpha = p.maxAlpha * 0.88;
                ctx.fillStyle = p.color;
                ctx.beginPath();
                ctx.arc(p.startX, p.startY, p.size * 0.72, 0, Math.PI * 2);
                ctx.fill();
              }
              continue;
            }

            const clamped = Math.min(1, localT);

            if (mode === 'forming') {
              const ease = 1 - Math.pow(1 - clamped, 3.2);
              const remaining = 1 - ease;
              const curlX = Math.sin(elapsed * 2.0 + p.seed) * p.swirlAmp * remaining;
              const curlY = Math.cos(elapsed * 1.7 + p.seed * 1.3) * p.swirlAmp * remaining;

              const x = p.startX + (p.endX - p.startX) * ease + curlX;
              const y = p.startY + (p.endY - p.startY) * ease + curlY;
              const fadeIn = Math.min(1, clamped * 2.8);
              const alpha = p.maxAlpha * fadeIn * formGlobalFade;
              const radius = p.size * (0.52 + 0.58 * remaining);

              if (alpha > 0.01) {
                anyVisible = true;
                ctx.globalAlpha = alpha;
                ctx.fillStyle = p.color;
                ctx.beginPath();
                ctx.arc(x, y, radius, 0, Math.PI * 2);
                ctx.fill();
              }
            } else {
              const ease = Math.pow(clamped, 1.55);
              const curlX = Math.sin(elapsed * 2.2 + p.seed) * p.swirlAmp * ease;
              const curlY = Math.cos(elapsed * 1.85 + p.seed * 1.25) * p.swirlAmp * ease;

              const x = p.startX + (p.endX - p.startX) * ease + curlX;
              const y = p.startY + (p.endY - p.startY) * ease + curlY;
              const alpha = p.maxAlpha * Math.pow(Math.max(0, 1 - clamped), 1.45);
              const radius =
                p.size *
                (0.72 + 0.45 * Math.sin(clamped * Math.PI * 0.7)) *
                (1 - clamped * 0.45);

              if (alpha > 0.01 && radius > 0.2) {
                anyVisible = true;
                ctx.globalAlpha = alpha;
                ctx.fillStyle = p.color;
                ctx.beginPath();
                ctx.arc(x, y, radius, 0, Math.PI * 2);
                ctx.fill();
              }
            }
          }
        }

        const maxDuration = mode === 'forming' ? 2.15 : 1.95;
        if (elapsed < maxDuration || anyVisible) {
          rafRef.current = window.requestAnimationFrame(tick);
        } else {
          ctx.clearRect(0, 0, vw, vh);
          rafRef.current = null;
          onDone?.();
        }
      };

      rafRef.current = window.requestAnimationFrame(tick);
    },
    [stopAnimation],
  );

  // Trigger big particle-forming intro whenever isOpen flips true
  useEffect(() => {
    if (isOpen) {
      setStepIndex(0);
      setRingVisible(false);
      phaseRef.current = 'forming';
      setPhase('forming');
      const frame = window.requestAnimationFrame(() => {
        setBackdropVisible(true);
        runParticleTransition('forming', 1 / STEPS.length);
      });
      return () => window.cancelAnimationFrame(frame);
    }

    if (phaseRef.current !== 'dissolving') {
      stopAnimation();
      setRingVisible(false);
      setBackdropVisible(false);
      phaseRef.current = 'closed';
      setPhase('closed');
    }
  }, [isOpen, runParticleTransition, stopAnimation]);

  // Cleanup RAF on unmount
  useEffect(() => stopAnimation, [stopAnimation]);

  // Symmetric particle-dissolving outro (ring + text) before invoking parent onClose
  const handleCloseWithOutro = useCallback(() => {
    if (phaseRef.current === 'dissolving' || phaseRef.current === 'closed') return;
    const activeProgress = (stepIndex + 1) / STEPS.length;

    // Sample ring & text particles BEFORE hiding the DOM elements
    runParticleTransition('dissolving', activeProgress, () => {
      phaseRef.current = 'closed';
      setPhase('closed');
      setBackdropVisible(false);
      onClose();
    });

    phaseRef.current = 'dissolving';
    setPhase('dissolving');
    setRingVisible(false);
  }, [stepIndex, runParticleTransition, onClose]);

  // Keyboard navigation: Escape triggers dissolving outro, arrows step through the wheel
  useEffect(() => {
    if (!isOpen || phase === 'dissolving') return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        handleCloseWithOutro();
      } else if (e.key === 'ArrowRight') {
        setStepIndex((prev) => (prev < STEPS.length - 1 ? prev + 1 : 0));
      } else if (e.key === 'ArrowLeft') {
        setStepIndex((prev) => (prev > 0 ? prev - 1 : STEPS.length - 1));
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, phase, handleCloseWithOutro]);

  const currentStep = STEPS[stepIndex];
  const isLastStep = stepIndex === STEPS.length - 1;
  const progress = (stepIndex + 1) / STEPS.length;
  const dashOffset = ARC_LENGTH * (1 - progress);
  const isMounted = isOpen || phase !== 'closed';

  const handleNext = () => {
    if (phase === 'dissolving') return;
    if (isLastStep) {
      setStepIndex(0);
    } else {
      setStepIndex((prev) => prev + 1);
    }
  };

  if (!isMounted) return null;

  return (
    <div
      className={`fixed inset-0 z-50 overflow-hidden ${
        phase === 'dissolving' ? 'pointer-events-none' : 'pointer-events-auto'
      }`}
      role="dialog"
      aria-modal={phase !== 'dissolving'}
      aria-label="A Note on Haiko"
    >
      {/* Pure white canvas backdrop that fades gently in & out */}
      <div
        className={`fixed inset-0 bg-white transition-opacity duration-[900ms] ease-in-out ${
          backdropVisible ? 'opacity-100' : 'opacity-0'
        }`}
      />

      {/* Full-viewport particle canvas so big ink droplets sweep freely across the whole screen */}
      <canvas
        ref={particleCanvasRef}
        aria-hidden="true"
        className="fixed inset-0 w-full h-full pointer-events-none z-30"
      />

      {/* Top header keeping the quiet haiko mark */}
      <div
        style={{ paddingTop: 'max(1.15rem, env(safe-area-inset-top))' }}
        className={`fixed top-0 left-0 right-0 z-20 flex items-center justify-between px-4 sm:px-10 pb-4 pointer-events-none transition-opacity duration-[700ms] ease-in-out ${
          backdropVisible ? 'opacity-100' : 'opacity-0'
        }`}
      >
        <div
          aria-label="haiko"
          className="flex items-center px-1.5 sm:px-2.5 py-1.5 text-[#919191]"
        >
          <svg
            viewBox="0 0 86 26"
            className="h-[22px] sm:h-[29px] w-auto select-none"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.65"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M 2 2.2 V 23.8" />
            <path d="M 2 16.5 A 6.6 6.6 0 0 1 15.2 16.5 V 23.8" />
            <circle cx="28.6" cy="16.8" r="6.9" />
            <path d="M 35.5 9.9 V 23.8" />
            <path d="M 43.2 9.9 V 23.8" />
            <circle cx="43.2" cy="4.2" r="1.05" fill="currentColor" stroke="none" />
            <path d="M 51 2.2 V 23.8" />
            <path d="M 51.3 17.1 L 61.2 9.9" />
            <path d="M 55.0 14.4 L 62.0 23.8" />
            <path d="M 79.1 10.9 A 6.9 6.9 0 1 1 71.1 10.9" />
          </svg>
        </div>
      </div>

      {/* Centered Dynamic Open-Circle Onboarding Wheel (30% larger) */}
      <div className="relative z-10 w-full h-full flex items-center justify-center px-3 sm:px-6 pb-16 sm:pb-0">
        <div
          ref={ringContainerRef}
          className="relative w-[min(92vw,420px)] h-[min(92vw,420px)] sm:w-[min(78vh,600px)] sm:h-[min(78vh,600px)] flex items-center justify-center"
        >
          {/* Open-top circle track + smooth clockwise stepping-stone progress arc */}
          <svg
            viewBox="0 0 420 420"
            className={`absolute inset-0 w-full h-full overflow-visible pointer-events-none transition-opacity ease-in-out ${
              ringVisible
                ? 'opacity-100 duration-[950ms]'
                : 'opacity-0 duration-[180ms]'
            }`}
            aria-hidden="true"
          >
            <path
              d={OPEN_ARC_PATH}
              fill="none"
              stroke="#E3E3E3"
              strokeWidth="1.25"
              strokeLinecap="round"
            />
            <path
              d={OPEN_ARC_PATH}
              fill="none"
              stroke="#767676"
              strokeWidth="1.85"
              strokeLinecap="round"
              strokeDasharray={ARC_LENGTH}
              strokeDashoffset={dashOffset}
              style={{
                transition: 'stroke-dashoffset 1150ms cubic-bezier(0.37, 0, 0.63, 1)',
              }}
            />
          </svg>

          {/* Centered onboarding copy & locked-position home-style pill buttons inside the circle */}
          <div
            className={`relative z-10 w-[80%] sm:w-[78%] flex flex-col items-center text-center transition-opacity ease-in-out ${
              ringVisible
                ? 'opacity-100 duration-[950ms]'
                : 'opacity-0 duration-[140ms]'
            }`}
          >
            {/* Generous fixed-height text slot so buttons stay 100% locked vertically on mobile & desktop */}
            <div className="h-[180px] sm:h-[196px] shrink-0 w-full flex flex-col items-center justify-center overflow-hidden">
              <div
                key={stepIndex}
                className="flex flex-col items-center animate-[fadeIn_900ms_ease-in-out]"
              >
                <h2
                  ref={titleRef}
                  className="text-[12.5px] sm:text-[17px] uppercase tracking-[0.22em] font-normal text-[#2D2D2D]"
                >
                  {currentStep.title}
                </h2>
                <p
                  ref={bodyRef}
                  className="mt-3 sm:mt-5 text-[13px] sm:text-[17px] leading-[1.55] sm:leading-relaxed text-[#818181] max-w-[265px] sm:max-w-[400px]"
                >
                  {currentStep.body}
                </p>
              </div>
            </div>

            {/* Home-style pill buttons locked cleanly below the fixed text slot */}
            <div className="mt-4 sm:mt-8 shrink-0 flex items-center justify-center gap-2.5 sm:gap-3.5">
              <button
                type="button"
                onClick={handleCloseWithOutro}
                data-testid="guide-write-button"
                className="px-4.5 sm:px-5 py-2.5 sm:py-2 rounded-full text-[11px] sm:text-xs uppercase tracking-[0.18em] text-neutral-500 hover:text-neutral-800 bg-white/85 backdrop-blur-md border border-neutral-900/10 hover:border-neutral-900/25 transition-all duration-300 cursor-pointer"
              >
                Write a poem
              </button>
              <button
                type="button"
                onClick={handleNext}
                data-testid="guide-next-button"
                className="px-5 sm:px-6 py-2.5 sm:py-2 rounded-full text-[11px] sm:text-xs uppercase tracking-[0.18em] text-neutral-600 hover:text-neutral-900 bg-white/85 backdrop-blur-md border border-neutral-900/14 hover:border-neutral-900/30 transition-all duration-300 cursor-pointer"
              >
                {isLastStep ? 'Start over' : 'Next'}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom-left editorial title & subtitle */}
      <div
        style={{ paddingBottom: 'max(1.5rem, env(safe-area-inset-bottom))' }}
        className={`fixed bottom-0 left-0 z-20 px-6 sm:px-10 pointer-events-none select-none transition-opacity duration-[700ms] ease-in-out ${
          backdropVisible ? 'opacity-100' : 'opacity-0'
        }`}
      >
        <p className="text-[22px] sm:text-[34px] font-light tracking-[0.06em] uppercase text-[#919191] leading-none">
          A Note on Haiko
        </p>
        <p className="mt-1.5 text-[11px] sm:text-[12.5px] font-light tracking-[0.02em] text-[#B8B8B8]">
          Words painted into a living ink circle
        </p>
      </div>
    </div>
  );
};

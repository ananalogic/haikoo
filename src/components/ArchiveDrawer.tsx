import React, { useEffect, useRef, useState } from 'react';
import { getMasterVolume, setMasterVolume } from '../engine/sound';
import type { SavedHaiku, WordVisualProfile } from '../types';

interface ArchiveDrawerProps {
  isOpen: boolean;
  poems: SavedHaiku[];
  activePoemId: string | null;
  onClose: () => void;
  onSelectPoem: (poem: SavedHaiku) => void;
  onSharePoem: (poem: SavedHaiku) => void;
  onDeletePoem: (id: string) => void;
}

const HOLD_DURATION_MS = 2000;

interface CardParticle {
  homeX: number;
  homeY: number;
  x: number;
  y: number;
  windVx: number;
  windVy: number;
  turbulence: number;
  delay: number; // staggered left-to-right wind release [0..0.48]
  size: number;
  r: number;
  g: number;
  b: number;
  baseAlpha: number;
  seed: number;
}

type DeletePhase = 'idle' | 'holding' | 'reversing' | 'scattering' | 'collapsing';

function buildStoryPreviewGradient(tokens: WordVisualProfile[]): string {
  const meaningful = tokens.filter((t) => t.category !== 'function');
  const source = meaningful.length > 0 ? meaningful : tokens;

  if (source.length === 0) {
    return 'linear-gradient(135deg, #f3f4f6 0%, #e5e7eb 100%)';
  }

  const stops = source.slice(0, 4).map((t, idx, arr) => {
    const pct = arr.length === 1 ? 50 : Math.round((idx / (arr.length - 1)) * 100);
    const sat = Math.round(Math.min(95, t.saturation * 100));
    const lum = Math.round(Math.max(12, Math.min(86, t.luminance * 100)));
    return `hsl(${Math.round(t.hue)}deg ${sat}% ${lum}%) ${pct}%`;
  });

  if (source.length === 1) {
    const t = source[0];
    const s1 = `hsl(${Math.round(t.hue)}deg ${Math.round(t.saturation * 95)}% ${Math.round(t.luminance * 100)}%)`;
    const s2 = `hsl(${Math.round(t.secondaryHue)}deg ${Math.round(t.saturation * 88)}% ${Math.round(Math.min(88, t.luminance * 100 + 12))}%)`;
    return `linear-gradient(135deg, ${s1} 0%, ${s2} 100%)`;
  }

  return `linear-gradient(135deg, ${stops.join(', ')})`;
}

function formatArchiveDate(ts: number): string {
  try {
    return new Intl.DateTimeFormat('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    }).format(new Date(ts));
  } catch {
    return new Date(ts).toLocaleDateString();
  }
}

interface ArchivePoemCardProps {
  poem: SavedHaiku;
  isSelected: boolean;
  onSelect: (poem: SavedHaiku) => void;
  onShare: (poem: SavedHaiku) => void;
  onDelete: (id: string) => void;
}

const ArchivePoemCard: React.FC<ArchivePoemCardProps> = ({
  poem,
  isSelected,
  onSelect,
  onShare,
  onDelete,
}) => {
  const [phase, setPhase] = useState<DeletePhase>('idle');
  const [holdProgress, setHoldProgress] = useState<number>(0);

  const cardRef = useRef<HTMLDivElement | null>(null);
  const textBoxRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const phaseRef = useRef<DeletePhase>('idle');
  const progressRef = useRef<number>(0);
  const scatterTimeRef = useRef<number>(0);
  const particlesRef = useRef<CardParticle[]>([]);
  const rafRef = useRef<number | null>(null);
  const lastFrameRef = useRef<number>(0);
  const collapseTimerRef = useRef<number | null>(null);

  const stopLoop = () => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      stopLoop();
      if (collapseTimerRef.current !== null) {
        window.clearTimeout(collapseTimerRef.current);
      }
    };
  }, []);

  /**
   * Samples pixels of the poem's 3 lines inside the card into reversible wind-blown ink particles.
   */
  const sampleCardParticles = (): CardParticle[] => {
    const cardEl = cardRef.current;
    const textEl = textBoxRef.current;
    const canvas = canvasRef.current;
    if (!cardEl || !textEl || !canvas) return [];

    const cardRect = cardEl.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(1, Math.floor(cardRect.width));
    const h = Math.max(1, Math.floor(cardRect.height));
    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);

    const scratch = document.createElement('canvas');
    scratch.width = w;
    scratch.height = h;
    const sCtx = scratch.getContext('2d', { willReadFrequently: true });
    if (!sCtx) return [];

    const lineEls = textEl.querySelectorAll<HTMLParagraphElement>('p');
    lineEls.forEach((pEl, idx) => {
      const text = poem.lines[idx]?.trim();
      if (!text) return;
      const pRect = pEl.getBoundingClientRect();
      const computed = window.getComputedStyle(pEl);
      sCtx.font = `${computed.fontStyle} ${computed.fontWeight} ${computed.fontSize} ${computed.fontFamily}`;
      sCtx.fillStyle = computed.color || '#2D2D2D';
      sCtx.textBaseline = 'middle';
      sCtx.textAlign = 'left';

      const lx = pRect.left - cardRect.left;
      const ly = pRect.top - cardRect.top + pRect.height * 0.5;
      sCtx.fillText(text, lx, ly, pRect.width);
    });

    const img = sCtx.getImageData(0, 0, w, h).data;
    const particles: CardParticle[] = [];
    const step = 2;

    for (let y = 0; y < h; y += step) {
      for (let x = 0; x < w; x += step) {
        const o = (y * w + x) * 4;
        const alpha = img[o + 3];
        if (alpha > 36) {
          const seed = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
          const rand1 = seed - Math.floor(seed);
          const seed2 = Math.sin(y * 39.346 + x * 11.135) * 24634.6345;
          const rand2 = seed2 - Math.floor(seed2);

          // Left-to-right wind stagger so the breeze sweeps naturally across the poem
          const normX = x / Math.max(1, w);
          particles.push({
            homeX: x,
            homeY: y,
            x,
            y,
            windVx: 48 + rand1 * 76,
            windVy: -(10 + rand2 * 26) + (rand1 - 0.5) * 18,
            turbulence: (rand2 - 0.5) * 16,
            delay: normX * 0.36 + rand1 * 0.14,
            size: 1.05 + rand1 * 0.85,
            r: img[o],
            g: img[o + 1],
            b: img[o + 2],
            baseAlpha: alpha / 255,
            seed: rand1 * Math.PI * 2,
          });
        }
      }
    }

    return particles;
  };

  const startAnimationLoop = () => {
    if (rafRef.current !== null) return;
    lastFrameRef.current = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastFrameRef.current) / 1000));
      lastFrameRef.current = now;

      const currentPhase = phaseRef.current;
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d');
      const dpr = Math.min(window.devicePixelRatio || 1, 2);

      if (currentPhase === 'holding') {
        progressRef.current = Math.min(1, progressRef.current + (dt * 1000) / HOLD_DURATION_MS);
        setHoldProgress(progressRef.current);

        if (progressRef.current >= 1) {
          phaseRef.current = 'scattering';
          scatterTimeRef.current = 0;
          setPhase('scattering');
        }
      } else if (currentPhase === 'reversing') {
        progressRef.current = Math.max(0, progressRef.current - dt * 2.35);
        setHoldProgress(progressRef.current);
      } else if (currentPhase === 'scattering') {
        scatterTimeRef.current += dt;
      }

      if (ctx && canvas) {
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

        const pVal = progressRef.current;
        const particles = particlesRef.current;
        let maxDisp = 0;

        for (let i = 0; i < particles.length; i++) {
          const p = particles[i];

          if (phaseRef.current === 'scattering') {
            // Wind gust carries every particle swiftly away & dissolves it into air
            const gust = Math.min(1, scatterTimeRef.current / 0.56);
            p.x += (p.windVx * 2.1 + 75) * dt;
            p.y += (p.windVy * 1.45 + Math.sin(scatterTimeRef.current * 7 + p.seed) * p.turbulence) * dt;
            const alpha = p.baseAlpha * Math.pow(Math.max(0, 1 - gust), 1.45) * 0.85;
            if (alpha > 0.01) {
              ctx.globalAlpha = alpha;
              ctx.fillStyle = `rgb(${p.r}, ${p.g}, ${p.b})`;
              ctx.beginPath();
              ctx.arc(p.x, p.y, p.size * 0.65, 0, Math.PI * 2);
              ctx.fill();
            }
          } else {
            // Holding or Reversing: reversible wind displacement tethered to (homeX, homeY)
            const localT = Math.max(0, Math.min(1, (pVal - p.delay * 0.65) / 0.72));
            const eased = localT * localT;
            const targetX = p.homeX + p.windVx * eased * 0.95;
            const targetY =
              p.homeY +
              p.windVy * eased * 0.85 +
              Math.sin(pVal * 9 + p.seed) * p.turbulence * eased * 0.45;

            const pullRate = phaseRef.current === 'reversing' ? 11.5 : 8.0;
            p.x += (targetX - p.x) * (1 - Math.exp(-pullRate * dt));
            p.y += (targetY - p.y) * (1 - Math.exp(-pullRate * dt));

            const distHome = Math.hypot(p.x - p.homeX, p.y - p.homeY);
            if (distHome > maxDisp) maxDisp = distHome;

            const alpha = p.baseAlpha * (1 - eased * 0.45);
            ctx.globalAlpha = Math.max(0.05, alpha);
            ctx.fillStyle = `rgb(${p.r}, ${p.g}, ${p.b})`;
            ctx.fillRect(p.x - p.size * 0.5, p.y - p.size * 0.5, p.size, p.size);
          }
        }
        ctx.globalAlpha = 1;

        // Finished recomposing cleanly back to original letters!
        if (phaseRef.current === 'reversing' && progressRef.current <= 0.001 && maxDisp < 0.75) {
          ctx.setTransform(1, 0, 0, 1, 0, 0);
          ctx.clearRect(0, 0, canvas.width, canvas.height);
          particlesRef.current = [];
          phaseRef.current = 'idle';
          setPhase('idle');
          setHoldProgress(0);
          stopLoop();
          return;
        }

        // Finished wind-scattering away -> smoothly collapse card height so remaining poems realign!
        if (phaseRef.current === 'scattering' && scatterTimeRef.current >= 0.56) {
          ctx.setTransform(1, 0, 0, 1, 0, 0);
          ctx.clearRect(0, 0, canvas.width, canvas.height);
          phaseRef.current = 'collapsing';
          setPhase('collapsing');
          stopLoop();
          collapseTimerRef.current = window.setTimeout(() => {
            onDelete(poem.id);
          }, 420);
          return;
        }
      }

      rafRef.current = window.requestAnimationFrame(tick);
    };

    rafRef.current = window.requestAnimationFrame(tick);
  };

  const handleTrashPointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    e.preventDefault();
    if (phaseRef.current === 'scattering' || phaseRef.current === 'collapsing') return;

    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore if pointer capture is unavailable
    }

    if (particlesRef.current.length === 0) {
      particlesRef.current = sampleCardParticles();
    }
    phaseRef.current = 'holding';
    setPhase('holding');
    startAnimationLoop();
  };

  const handleTrashPointerRelease = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    if (phaseRef.current !== 'holding') return;
    phaseRef.current = 'reversing';
    setPhase('reversing');
    startAnimationLoop();
  };

  const handleTrashKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    e.stopPropagation();
    e.preventDefault();
    if (e.repeat || phaseRef.current === 'scattering' || phaseRef.current === 'collapsing') return;
    if (particlesRef.current.length === 0) {
      particlesRef.current = sampleCardParticles();
    }
    phaseRef.current = 'holding';
    setPhase('holding');
    startAnimationLoop();
  };

  const handleTrashKeyUp = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    e.stopPropagation();
    if (phaseRef.current !== 'holding') return;
    phaseRef.current = 'reversing';
    setPhase('reversing');
    startAnimationLoop();
  };

  const gradientCss = buildStoryPreviewGradient(poem.tokens);
  const isParticleActive = phase !== 'idle';
  const isCollapsing = phase === 'collapsing';

  // Circular 2-second hold progress ring around trash button
  const ringRadius = 11;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference * (1 - holdProgress);

  return (
    <div
      className={`grid transition-[grid-template-rows,opacity,margin] duration-[420ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
        isCollapsing ? 'grid-rows-[0fr] opacity-0 !mb-0' : 'grid-rows-[1fr] opacity-100 mb-3.5'
      }`}
    >
      <div className="overflow-hidden">
        <div
          ref={cardRef}
          onClick={() => {
            if (phase === 'idle') onSelect(poem);
          }}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if ((e.key === 'Enter' || e.key === ' ') && phase === 'idle') {
              e.preventDefault();
              onSelect(poem);
            }
          }}
          className={`group relative rounded-2xl p-4 transition-all duration-300 cursor-pointer border text-left overflow-hidden ${
            phase === 'scattering'
              ? 'opacity-45 border-neutral-900/5 bg-white/30'
              : isSelected
                ? 'bg-neutral-900/[0.045] border-neutral-900/20 shadow-sm'
                : 'bg-white/60 hover:bg-neutral-900/[0.025] border-neutral-900/8 hover:border-neutral-900/16'
          }`}
        >
          {/* Card Header: Swatch, Date, Syllables & 2s Hold-to-Delete Trash Button */}
          <div className="relative z-10 flex items-center justify-between mb-3">
            <div className="flex items-center gap-2.5">
              <span
                className="w-6 h-6 rounded-full shadow-inner ring-1 ring-black/8 shrink-0"
                style={{ background: gradientCss }}
              />
              <span className="text-[10px] uppercase tracking-[0.16em] text-neutral-400 font-mono-num">
                {formatArchiveDate(poem.createdAt)}
              </span>
            </div>

            <div className="flex items-center gap-1">
              <span className="text-[10px] text-neutral-400/80 font-mono-num tracking-wider mr-1">
                {poem.syllables.join('·')}
              </span>
              <button
                type="button"
                aria-label="Share or print saved haiku"
                title="Share or print"
                data-testid={`share-poem-${poem.id}`}
                onClick={(e) => {
                  e.stopPropagation();
                  if (phase === 'idle') onShare(poem);
                }}
                className="w-8 h-8 sm:w-7 sm:h-7 rounded-full flex items-center justify-center transition-all cursor-pointer opacity-55 sm:opacity-0 sm:group-hover:opacity-100 focus:opacity-100 text-neutral-400 hover:text-neutral-800 hover:bg-neutral-900/6"
              >
                <svg
                  width="12"
                  height="12"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.75"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8" />
                  <polyline points="16 6 12 2 8 6" />
                  <line x1="12" y1="2" x2="12" y2="15" />
                </svg>
              </button>
              <button
                type="button"
                aria-label="Hold 2 seconds to delete saved haiku"
                title="Hold 2s to dissolve & delete"
                data-testid={`delete-poem-${poem.id}`}
                onClick={(e) => e.stopPropagation()}
                onPointerDown={handleTrashPointerDown}
                onPointerUp={handleTrashPointerRelease}
                onPointerCancel={handleTrashPointerRelease}
                onKeyDown={handleTrashKeyDown}
                onKeyUp={handleTrashKeyUp}
                onBlur={() => {
                  if (phaseRef.current === 'holding') {
                    phaseRef.current = 'reversing';
                    setPhase('reversing');
                    startAnimationLoop();
                  }
                }}
                className={`relative w-8 h-8 sm:w-7 sm:h-7 rounded-full flex items-center justify-center transition-all cursor-pointer touch-none ${
                  phase === 'holding'
                    ? 'opacity-100 text-red-700 bg-red-500/10'
                    : 'opacity-55 sm:opacity-0 sm:group-hover:opacity-100 focus:opacity-100 text-neutral-400 hover:text-red-600 hover:bg-red-500/8'
                }`}
              >
                {/* 2-second circular progress ring */}
                {holdProgress > 0.005 && (
                  <svg
                    width="28"
                    height="28"
                    viewBox="0 0 28 28"
                    className="absolute inset-0 -rotate-90 pointer-events-none"
                  >
                    <circle
                      cx="14"
                      cy="14"
                      r={ringRadius}
                      fill="none"
                      stroke="rgba(185, 28, 28, 0.16)"
                      strokeWidth="1.6"
                    />
                    <circle
                      cx="14"
                      cy="14"
                      r={ringRadius}
                      fill="none"
                      stroke="rgba(185, 28, 28, 0.78)"
                      strokeWidth="1.6"
                      strokeLinecap="round"
                      strokeDasharray={ringCircumference}
                      strokeDashoffset={ringOffset}
                    />
                  </svg>
                )}

                <svg
                  width="12"
                  height="12"
                  viewBox="0 0 14 14"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.4"
                >
                  <path
                    d="M2.5 4h9M5.2 4V2.6c0-.4.3-.7.7-.7h2.2c.4 0 .7.3.7.7V4M4 4l.6 7.4c0 .5.4.9.9.9h3c.5 0 .9-.4.9-.9L10 4"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </button>
            </div>
          </div>

          {/* Haiku lines (hidden cleanly while reversible wind-particle canvas takes over) */}
          <div
            ref={textBoxRef}
            className={`font-poetic text-[15px] leading-relaxed text-[#2D2D2D] space-y-0.5 pl-0.5 transition-opacity duration-100 ${
              isParticleActive ? 'opacity-0' : 'opacity-100'
            }`}
          >
            {poem.lines.map((line, i) => (
              <p key={i} className="truncate">
                {line.trim() || <span className="text-neutral-300 italic">—</span>}
              </p>
            ))}
          </div>

          {/* Reversible Wind-Blown Particle Dissolution Canvas */}
          <canvas
            ref={canvasRef}
            aria-hidden="true"
            className={`pointer-events-none absolute inset-0 w-full h-full z-20 ${
              isParticleActive ? 'opacity-100' : 'opacity-0'
            }`}
          />
        </div>
      </div>
    </div>
  );
};

export const ArchiveDrawer: React.FC<ArchiveDrawerProps> = ({
  isOpen,
  poems,
  activePoemId,
  onClose,
  onSelectPoem,
  onSharePoem,
  onDeletePoem,
}) => {
  const [volume, setVolume] = useState<number>(() => getMasterVolume());
  const [isVolumeOpen, setIsVolumeOpen] = useState<boolean>(false);
  const lastNonZeroVolumeRef = useRef<number>(volume > 0 ? volume : 0.75);

  // Close Living Branches drawer on Escape key
  useEffect(() => {
    if (!isOpen) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [isOpen, onClose]);

  const handleVolumeChange = (next: number) => {
    const clamped = setMasterVolume(next);
    setVolume(clamped);
    if (clamped > 0.02) {
      lastNonZeroVolumeRef.current = clamped;
    }
  };

  const handleVolumeIconClick = () => {
    if (!isVolumeOpen) {
      setIsVolumeOpen(true);
      return;
    }
    // Clicking the icon while expanded toggles mute/unmute
    if (volume > 0.01) {
      lastNonZeroVolumeRef.current = volume;
      handleVolumeChange(0);
    } else {
      handleVolumeChange(lastNonZeroVolumeRef.current || 0.75);
    }
  };

  return (
    <>
      {/* Soft backdrop */}
      <div
        aria-hidden="true"
        onClick={onClose}
        className={`fixed inset-0 z-40 bg-black/10 backdrop-blur-[2px] transition-opacity duration-500 ${
          isOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
        }`}
      />

      {/* Slide-over drawer (safe-area aware for notched phones) */}
      <aside
        aria-label="Living Branches Archive"
        aria-hidden={!isOpen}
        style={{
          paddingTop: 'env(safe-area-inset-top)',
          paddingBottom: 'env(safe-area-inset-bottom)',
        }}
        className={`fixed top-0 right-0 z-50 h-[100dvh] w-full max-w-sm bg-white/94 backdrop-blur-xl border-l border-neutral-900/8 shadow-2xl shadow-neutral-950/8 flex flex-col transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          isOpen ? 'translate-x-0' : 'translate-x-full'
        }`}
      >
        <div className="flex items-center justify-between px-7 pt-7 pb-5 border-b border-neutral-900/6">
          <div className="min-w-0">
            <h2 className="text-xs uppercase tracking-[0.22em] text-neutral-800 font-medium">
              Living Branches
            </h2>
            <p className="text-[11px] text-neutral-400 mt-1">
              {poems.length} {poems.length === 1 ? 'preserved haiku' : 'preserved haikus'}
            </p>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {/* Minimal expandable volume control */}
            <div
              onMouseLeave={() => setIsVolumeOpen(false)}
              className={`flex items-center h-8 rounded-full transition-all duration-300 ease-out ${
                isVolumeOpen
                  ? 'bg-neutral-900/[0.045] pr-3 pl-1 gap-2'
                  : 'bg-transparent px-0 gap-0'
              }`}
            >
              <button
                type="button"
                onClick={handleVolumeIconClick}
                aria-label={isVolumeOpen ? (volume > 0 ? 'Mute hum volume' : 'Unmute hum volume') : 'Adjust hum volume'}
                title={isVolumeOpen ? (volume > 0 ? 'Mute' : 'Unmute') : 'Volume'}
                data-testid="volume-toggle"
                className="w-8 h-8 rounded-full flex items-center justify-center text-neutral-400 hover:text-neutral-800 hover:bg-neutral-900/5 transition-colors cursor-pointer shrink-0"
              >
                {volume <= 0.01 ? (
                  <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4">
                    <path d="M2.5 6.2h2.4l3.3-2.7v9l-3.3-2.7H2.5V6.2z" strokeLinejoin="round" />
                    <path d="M11 6l3 4M14 6l-3 4" strokeLinecap="round" />
                  </svg>
                ) : volume < 0.5 ? (
                  <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4">
                    <path d="M2.5 6.2h2.4l3.3-2.7v9l-3.3-2.7H2.5V6.2z" strokeLinejoin="round" />
                    <path d="M10.8 6.1a2.6 2.6 0 0 1 0 3.8" strokeLinecap="round" />
                  </svg>
                ) : (
                  <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4">
                    <path d="M2.5 6.2h2.4l3.3-2.7v9l-3.3-2.7H2.5V6.2z" strokeLinejoin="round" />
                    <path d="M10.6 6.1a2.6 2.6 0 0 1 0 3.8M12.5 4.4a5 5 0 0 1 0 7.2" strokeLinecap="round" />
                  </svg>
                )}
              </button>

              <div
                className={`overflow-hidden flex items-center transition-all duration-300 ease-out ${
                  isVolumeOpen ? 'w-20 opacity-100' : 'w-0 opacity-0 pointer-events-none'
                }`}
              >
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.01}
                  value={volume}
                  onChange={(e) => handleVolumeChange(parseFloat(e.target.value))}
                  aria-label="Hum volume slider"
                  data-testid="volume-slider"
                  className="haiko-volume-slider w-20"
                />
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close archive"
              className="w-8 h-8 rounded-full flex items-center justify-center text-neutral-400 hover:text-neutral-800 hover:bg-neutral-900/5 transition-colors cursor-pointer"
            >
              <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.5">
                <path d="M2 2l10 10M12 2L2 12" strokeLinecap="round" />
              </svg>
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto stories-scroll px-6 py-5">
          {poems.length === 0 ? (
            <div className="h-56 flex flex-col items-center justify-center text-center px-6">
              <div className="w-9 h-9 rounded-full bg-gradient-to-tr from-indigo-950/15 via-amber-300/25 to-sky-300/25 mb-3.5" />
              <p className="font-poetic italic text-sm text-neutral-500">
                No preserved poems yet.
              </p>
              <p className="text-xs text-neutral-400 mt-1.5 leading-relaxed">
                Preserve a haiku to keep its words and living branches here.
              </p>
            </div>
          ) : (
            poems.map((poem) => (
              <ArchivePoemCard
                key={poem.id}
                poem={poem}
                isSelected={poem.id === activePoemId}
                onSelect={onSelectPoem}
                onShare={onSharePoem}
                onDelete={onDeletePoem}
              />
            ))
          )}
        </div>
      </aside>
    </>
  );
};

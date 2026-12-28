import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArchiveDrawer } from './components/ArchiveDrawer';
import { DissolveParticleSystem, type GlyphSnapshot } from './engine/dissolveParticles';
import { lookupLexiconFamily, PHRASE_FAMILIES, type ConceptualFamilyId } from './engine/lexicon';
import { NebulaRenderer, type HoveredBranchInfo } from './engine/nebulaRenderer';
import { extractHaikuVisualState } from './engine/semantics';
import {
  playBranchDing,
  playBranchHoverHum,
  playPreserveSequence,
  PRESERVE_STEP_MS,
} from './engine/sound';
import {
  deleteHaikuFromArchive,
  loadSavedHaikus,
  saveHaikuToArchive,
} from './engine/storage';
import { evaluateHaikuSyllables, HAIKU_TARGETS } from './engine/syllables';
import type { HaikuLines, SavedHaiku } from './types';

type AppMode = 'drafting' | 'engraved';

const PLACEHOLDERS: readonly [string, string, string] = [
  'The night sky...',
  'shines with quiet drifting stars...',
  'gold dissolves to dawn...',
];

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function formatEngravedDate(timestamp: number): string {
  try {
    return new Intl.DateTimeFormat('en-US', {
      month: 'long',
      day: 'numeric',
      year: 'numeric',
    })
      .format(new Date(timestamp))
      .toUpperCase();
  } catch {
    return new Date(timestamp).toDateString().toUpperCase();
  }
}

function generateMasterSeed(): number {
  return Math.floor(100 + Math.random() * 899999);
}

interface CachedGlyphMetric {
  el: HTMLElement;
  nx: number;
  ny: number;
  smoothedPerceptualLum: number;
  onDarkBg: boolean;
  isMeta?: boolean;
}

interface HighlightSegment {
  text: string;
  familyId: string | null;
  isSpace: boolean;
}

/**
 * Splits a poem line into whitespace & word/phrase segments tagged with each word's
 * semantic familyId so hovering a branch highlights the exact responsible words.
 */
function segmentLineForHighlight(line: string): HighlightSegment[] {
  if (!line) return [];
  const rawParts = line.split(/(\s+)/).filter((part) => part.length > 0);
  const result: HighlightSegment[] = [];

  let i = 0;
  while (i < rawParts.length) {
    const part = rawParts[i];
    if (/^\s+$/.test(part)) {
      result.push({ text: part, familyId: null, isSpace: true });
      i += 1;
      continue;
    }

    // Look ahead for a 2-word phrase match (e.g., "night sky")
    if (i + 2 < rawParts.length && /^\s+$/.test(rawParts[i + 1])) {
      const w1 = part.toLowerCase().replace(/^[^a-z0-9']+|[^a-z0-9']+$/g, '');
      const w2 = rawParts[i + 2].toLowerCase().replace(/^[^a-z0-9']+|[^a-z0-9']+$/g, '');
      const pair = `${w1} ${w2}`;
      if (PHRASE_FAMILIES[pair]) {
        result.push({
          text: `${part}${rawParts[i + 1]}${rawParts[i + 2]}`,
          familyId: PHRASE_FAMILIES[pair],
          isSpace: false,
        });
        i += 3;
        continue;
      }
    }

    const lookup = lookupLexiconFamily(part);
    result.push({
      text: part,
      familyId: lookup.isConnector ? null : lookup.familyId,
      isSpace: false,
    });
    i += 1;
  }

  return result;
}

export const App: React.FC = () => {
  const [lines, setLines] = useState<HaikuLines>(['', '', '']);
  const [mode, setMode] = useState<AppMode>('drafting');
  const [activeLine, setActiveLine] = useState<number>(0);
  const [includeActiveWord, setIncludeActiveWord] = useState<boolean>(true);
  const [masterSeed, setMasterSeed] = useState<number>(() => generateMasterSeed());

  const [engravedTimestamp, setEngravedTimestamp] = useState<number>(() => Date.now());
  const [activePoemId, setActivePoemId] = useState<string | null>(null);

  const [savedPoems, setSavedPoems] = useState<SavedHaiku[]>(() => loadSavedHaikus());
  const [isArchiveOpen, setIsArchiveOpen] = useState<boolean>(false);
  const [isDissolving, setIsDissolving] = useState<boolean>(false);
  const [hoveredBranch, setHoveredBranch] = useState<HoveredBranchInfo | null>(null);

  // Canvas & engine refs
  const nebulaCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const particleCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const rendererRef = useRef<NebulaRenderer | null>(null);
  const particleSystemRef = useRef<DissolveParticleSystem | null>(null);

  // Input & character refs
  const inputRefs = useRef<Array<HTMLInputElement | null>>([null, null, null]);
  const engravedGlyphElementsRef = useRef<Map<string, HTMLElement>>(new Map());
  const cachedGlyphMetricsRef = useRef<CachedGlyphMetric[]>([]);
  const chromeButtonsRef = useRef<Array<HTMLElement | null>>([]);
  const chromeSmoothedLumRef = useRef<number[]>([1, 1, 1]);

  const modeRef = useRef<AppMode>(mode);
  modeRef.current = mode;

  const isDissolvingRef = useRef<boolean>(isDissolving);
  isDissolvingRef.current = isDissolving;

  // Track previous category branch counts so we play a ding + highlight pulse whenever a word sprouts/expands a branch
  const prevBranchCountsRef = useRef<Map<string, number>>(new Map());

  // Real-time syllable evaluation
  const syllableInfos = useMemo(() => evaluateHaikuSyllables(lines), [lines]);
  const is575Complete = useMemo(
    () => syllableInfos.every((info) => info.isComplete),
    [syllableInfos],
  );
  const hasAnyContent = useMemo(
    () => lines.some((line) => line.trim().length > 0),
    [lines],
  );

  // Debounce active mid-typing word so finished words bloom on space/newline OR brief 360ms pause
  useEffect(() => {
    if (mode !== 'drafting') {
      setIncludeActiveWord(true);
      return;
    }
    const currentLine = lines[activeLine] ?? '';
    if (!currentLine.trim() || /\s$/.test(currentLine)) {
      setIncludeActiveWord(true);
      return;
    }
    setIncludeActiveWord(false);
    const timer = window.setTimeout(() => {
      setIncludeActiveWord(true);
    }, 360);
    return () => window.clearTimeout(timer);
  }, [lines, activeLine, mode]);

  // Extract semantic word tokens & procedural clockwise Heptapod ring seeds
  const visualState = useMemo(
    () =>
      extractHaikuVisualState(lines, {
        activeLine,
        includeActiveWord: mode === 'engraved' ? true : includeActiveWord,
        masterSeed,
        isCommitted: mode === 'engraved',
      }),
    [lines, activeLine, includeActiveWord, mode, masterSeed],
  );

  /**
   * Recomputes cached normalized viewport coordinates for all engraved glyphs
   * so the 60fps luminance contrast pass performs zero DOM layout reflows.
   */
  const refreshGlyphRectCache = useCallback(() => {
    if (modeRef.current !== 'engraved') {
      cachedGlyphMetricsRef.current = [];
      return;
    }
    const vw = Math.max(1, window.innerWidth);
    const vh = Math.max(1, window.innerHeight);
    const previousMap = new Map(
      cachedGlyphMetricsRef.current.map((m) => [
        m.el,
        { lum: m.smoothedPerceptualLum, onDark: m.onDarkBg },
      ]),
    );

    const nextMetrics: CachedGlyphMetric[] = [];
    engravedGlyphElementsRef.current.forEach((el, key) => {
      const rect = el.getBoundingClientRect();
      if (rect.width === 0 && rect.height === 0) return;
      const cx = (rect.left + rect.width * 0.5) / vw;
      const cy = (rect.top + rect.height * 0.5) / vh;
      const prev = previousMap.get(el);
      nextMetrics.push({
        el,
        nx: cx,
        ny: cy,
        smoothedPerceptualLum: prev?.lum ?? 0.92,
        onDarkBg: prev?.onDark ?? false,
        isMeta: key.startsWith('meta-'),
      });
    });

    cachedGlyphMetricsRef.current = nextMetrics;
  }, []);

  /**
   * Per-frame chrome contrast updater (poem glyphs live in the pure white center sanctuary
   * and transition smoothly via CSS without per-frame DOM style clobbering).
   */
  const updateAdaptiveContrast = useCallback(() => {
    const renderer = rendererRef.current;
    if (!renderer) return;

    // Adapt floating corner/bottom chrome gently whenever ink branches reach near them
    const vw = Math.max(1, window.innerWidth);
    const vh = Math.max(1, window.innerHeight);
    for (let idx = 0; idx < chromeButtonsRef.current.length; idx++) {
      const btn = chromeButtonsRef.current[idx];
      if (!btn) continue;
      if (idx === 2 && modeRef.current !== 'engraved') {
        btn.style.color = '';
        btn.style.borderColor = '';
        btn.style.backgroundColor = '';
        chromeSmoothedLumRef.current[idx] = 1;
        continue;
      }
      const rect = btn.getBoundingClientRect();
      const nx = (rect.left + rect.width * 0.5) / vw;
      const ny = (rect.top + rect.height * 0.5) / vh;
      const lin = renderer.sampleLuminanceAt(nx, ny);
      const perc = Math.pow(Math.max(0, Math.min(1, lin)), 1 / 2.2);
      const prev = chromeSmoothedLumRef.current[idx] ?? 1;
      const next = prev + (perc - prev) * 0.12;
      chromeSmoothedLumRef.current[idx] = next;

      if (idx === 0 && next > 0.94) {
        btn.style.color = '';
        btn.style.borderColor = 'transparent';
        btn.style.backgroundColor = 'transparent';
        continue;
      }

      const onDark = smoothstep(0.55, 0.42, next);
      const cr = Math.round(58 + (244 - 58) * onDark);
      const cg = Math.round(58 + (243 - 58) * onDark);
      const cb = Math.round(64 + (239 - 64) * onDark);
      btn.style.color = `rgb(${cr}, ${cg}, ${cb})`;
      btn.style.borderColor =
        onDark > 0.5 ? 'rgba(255, 255, 255, 0.22)' : 'rgba(30, 30, 36, 0.10)';
      btn.style.backgroundColor =
        onDark > 0.5 ? 'rgba(18, 20, 36, 0.32)' : 'rgba(255, 255, 255, 0.62)';
    }
  }, []);

  // Initialize Arrival Ink Renderer & DissolveParticleSystem
  useEffect(() => {
    const nebulaCanvas = nebulaCanvasRef.current;
    const particleCanvas = particleCanvasRef.current;
    if (!nebulaCanvas || !particleCanvas) return;

    const renderer = new NebulaRenderer(nebulaCanvas, updateAdaptiveContrast);
    renderer.setOnHoverBranch((info) => {
      setHoveredBranch(info);
      if (info) {
        playBranchHoverHum(info.familyId as ConceptualFamilyId);
      }
    });
    const particles = new DissolveParticleSystem(particleCanvas);
    rendererRef.current = renderer;
    particleSystemRef.current = particles;

    renderer.start();

    const handleResize = () => {
      renderer.resize();
      particles.resize();
      refreshGlyphRectCache();
    };
    window.addEventListener('resize', handleResize);

    return () => {
      window.removeEventListener('resize', handleResize);
      renderer.destroy();
      particles.stop();
    };
  }, [updateAdaptiveContrast, refreshGlyphRectCache]);

  // Forward global pointer coordinates to renderer for branch hover detection
  useEffect(() => {
    const handlePointerMove = (e: PointerEvent) => {
      if (isArchiveOpen || isDissolving) {
        rendererRef.current?.setPointerPosition(null, null);
        return;
      }
      rendererRef.current?.setPointerPosition(e.clientX, e.clientY);
    };
    const handlePointerLeave = () => {
      rendererRef.current?.setPointerPosition(null, null);
    };

    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    document.addEventListener('mouseleave', handlePointerLeave);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      document.removeEventListener('mouseleave', handlePointerLeave);
    };
  }, [isArchiveOpen, isDissolving]);

  // Sync procedural seeds to WebGL renderer and signal new/expanded category branches with ding + visual highlight
  useEffect(() => {
    if (isDissolving) return;
    const renderer = rendererRef.current;
    renderer?.syncSeeds(visualState.seeds);

    const nextCounts = new Map<string, number>();
    for (const b of visualState.branches) {
      nextCounts.set(b.familyId, b.count);
      const prevCount = prevBranchCountsRef.current.get(b.familyId) ?? 0;
      if (mode === 'drafting' && b.count > prevCount) {
        playBranchDing(b.familyId, b.count);
        renderer?.triggerBranchHighlight(
          b.rootAngle,
          b.outerOffset,
          b.hue,
          b.saturation,
          b.luminance,
        );
      }
    }
    prevBranchCountsRef.current = nextCounts;
  }, [visualState, isDissolving, mode]);

  // Refresh glyph bounding boxes when entering Engraved mode or switching archived poems
  useEffect(() => {
    if (mode === 'engraved') {
      // Allow DOM layout to settle, then cache glyph bounding rects
      const raf = window.requestAnimationFrame(() => {
        refreshGlyphRectCache();
      });
      return () => window.cancelAnimationFrame(raf);
    } else {
      cachedGlyphMetricsRef.current = [];
    }
  }, [mode, lines, engravedTimestamp, refreshGlyphRectCache]);

  // Focus first line on initial load
  useEffect(() => {
    inputRefs.current[0]?.focus();
  }, []);

  const handleLineChange = (index: number, rawValue: string) => {
    // Support pasting a multi-line haiku cleanly across lines
    if (rawValue.includes('\n')) {
      const split = rawValue
        .split(/\r?\n/)
        .map((s) => s.trim())
        .filter((_, idx) => idx < 3);
      setLines((prev) => {
        const next: HaikuLines = [...prev] as HaikuLines;
        for (let offset = 0; offset < split.length && index + offset < 3; offset++) {
          next[index + offset] = split[offset];
        }
        return next;
      });
      const nextFocus = Math.min(2, index + split.length - 1);
      setActiveLine(nextFocus);
      window.requestAnimationFrame(() => inputRefs.current[nextFocus]?.focus());
      return;
    }

    setLines((prev) => {
      const next: HaikuLines = [...prev] as HaikuLines;
      next[index] = rawValue;
      return next;
    });
  };

  const handleKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      // Immediately commit active word visuals on newline
      setIncludeActiveWord(true);
      if (index < 2) {
        setActiveLine(index + 1);
        inputRefs.current[index + 1]?.focus();
      } else if ((e.metaKey || e.ctrlKey) && hasAnyContent) {
        handleCommit();
      }
    } else if (e.key === 'Backspace' && lines[index] === '' && index > 0) {
      e.preventDefault();
      const prevIdx = index - 1;
      setActiveLine(prevIdx);
      const prevInput = inputRefs.current[prevIdx];
      if (prevInput) {
        prevInput.focus();
        const len = prevInput.value.length;
        prevInput.setSelectionRange(len, len);
      }
    } else if (e.key === 'ArrowUp' && index > 0) {
      e.preventDefault();
      setActiveLine(index - 1);
      inputRefs.current[index - 1]?.focus();
    } else if (e.key === 'ArrowDown' && index < 2) {
      e.preventDefault();
      setActiveLine(index + 1);
      inputRefs.current[index + 1]?.focus();
    }
  };

  /**
   * Commits ("Engraves") the haiku:
   * - Locks poem into presentation state
   * - Dissolves center white safe-zone mask so nebula envelops the typography
   * - Saves poem + full generative state to localStorage archive
   */
  const handleCommit = () => {
    if (!hasAnyContent || isDissolving || mode === 'engraved') return;

    const now = Date.now();
    const fullVisual = extractHaikuVisualState(lines, {
      includeActiveWord: true,
      masterSeed,
      isCommitted: true,
    });

    const id = `haiku-${now}-${Math.random().toString(36).slice(2, 7)}`;
    const syllablesTuple: [number, number, number] = [
      syllableInfos[0].count,
      syllableInfos[1].count,
      syllableInfos[2].count,
    ];

    const savedEntry: SavedHaiku = {
      id,
      lines: [lines[0].trim(), lines[1].trim(), lines[2].trim()],
      syllables: syllablesTuple,
      createdAt: now,
      tokens: fullVisual.profiles,
      cloudSeeds: fullVisual.seeds,
      masterSeed,
    };

    const updatedArchive = saveHaikuToArchive(savedEntry);
    setSavedPoems(updatedArchive);
    setActivePoemId(id);
    setEngravedTimestamp(now);
    setIncludeActiveWord(true);
    setLines(savedEntry.lines);
    setMode('engraved');

    rendererRef.current?.syncSeeds(fullVisual.seeds);
    rendererRef.current?.setSafeZone(false);

    // Collect ordered unique categories (preferring active branches clockwise; fallback to poem categories)
    const orderedCategories: ConceptualFamilyId[] =
      fullVisual.branches.length > 0
        ? [...fullVisual.branches]
            .sort((a, b) => a.rootAngle - b.rootAngle)
            .map((b) => b.familyId)
        : Array.from(
            new Set(
              fullVisual.profiles
                .filter((p) => p.category !== 'function')
                .map((p) => p.familyId),
            ),
          );

    if (orderedCategories.length > 0) {
      playPreserveSequence(orderedCategories);
      rendererRef.current?.triggerPreserveCeremony(orderedCategories, PRESERVE_STEP_MS);
    }
  };

  /**
   * Reopens any archived haiku directly in its Engraved state, faithfully regenerating its nebula.
   */
  const handleSelectArchivedPoem = (poem: SavedHaiku) => {
    if (isDissolving) return;

    setIsArchiveOpen(false);
    setMasterSeed(poem.masterSeed);
    setLines([...poem.lines] as HaikuLines);
    setEngravedTimestamp(poem.createdAt);
    setActivePoemId(poem.id);
    setMode('engraved');

    const seedsToRestore =
      poem.cloudSeeds && poem.cloudSeeds.length > 0
        ? poem.cloudSeeds
        : extractHaikuVisualState(poem.lines, {
            includeActiveWord: true,
            masterSeed: poem.masterSeed,
            isCommitted: true,
          }).seeds;

    const renderer = rendererRef.current;
    if (renderer) {
      renderer.resetToCleanWhite();
      renderer.setSafeZone(false, false);
      renderer.syncSeeds(seedsToRestore, false);
    }
  };

  const handleDeleteArchivedPoem = (id: string) => {
    const updated = deleteHaikuFromArchive(id);
    setSavedPoems(updated);
    if (activePoemId === id) {
      setActivePoemId(null);
    }
  };

  /**
   * Captures visible glyphs from either Engraved spans or Drafting centered inputs
   * so Dissolve converts every visible character into drifting dust particles.
   */
  const captureVisibleGlyphSnapshots = (): GlyphSnapshot[] => {
    const snapshots: GlyphSnapshot[] = [];

    if (mode === 'engraved') {
      engravedGlyphElementsRef.current.forEach((el) => {
        const ch = el.textContent ?? '';
        if (!ch.trim()) return;
        const rect = el.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) return;
        const computed = window.getComputedStyle(el);
        snapshots.push({
          char: ch,
          x: rect.left,
          y: rect.top,
          width: rect.width,
          height: rect.height,
          font: `${computed.fontStyle} ${computed.fontWeight} ${computed.fontSize} ${computed.fontFamily}`,
          color: el.style.color || computed.color || '#2D2D2D',
        });
      });
      return snapshots;
    }

    // Drafting state: measure exact character positions inside each centered input
    const measureCanvas = document.createElement('canvas');
    const mCtx = measureCanvas.getContext('2d');
    if (!mCtx) return snapshots;

    for (let i = 0; i < 3; i++) {
      const input = inputRefs.current[i];
      const text = lines[i];
      if (!input || !text || !text.trim()) continue;

      const rect = input.getBoundingClientRect();
      const computed = window.getComputedStyle(input);
      const font = `${computed.fontStyle} ${computed.fontWeight} ${computed.fontSize} ${computed.fontFamily}`;
      const fontSizePx = parseFloat(computed.fontSize) || 26;
      const letterSpacingPx = parseFloat(computed.letterSpacing) || 0;

      mCtx.font = font;

      // Measure total line width including letter-spacing
      const charWidths = Array.from(text).map((ch) => mCtx.measureText(ch).width);
      const totalWidth =
        charWidths.reduce((acc, w) => acc + w, 0) +
        Math.max(0, text.length - 1) * letterSpacingPx;

      let cursorX = rect.left + rect.width * 0.5 - totalWidth * 0.5;
      const glyphTop = rect.top + (rect.height - fontSizePx * 1.25) * 0.5;

      Array.from(text).forEach((ch, idx) => {
        const w = charWidths[idx];
        if (ch.trim()) {
          snapshots.push({
            char: ch,
            x: cursorX,
            y: glyphTop,
            width: Math.max(6, w),
            height: fontSizePx * 1.25,
            font,
            color: '#2D2D2D',
          });
        }
        cursorX += w + letterSpacingPx;
      });
    }

    return snapshots;
  };

  /**
   * Dissolve to Void: scatters visible letters into drifting particles while
   * dissipating the nebula back to a pure #FFFFFF canvas.
   */
  const handleDissolve = () => {
    if (isDissolving) return;

    // If canvas is already completely empty in drafting mode, simply re-focus
    if (mode === 'drafting' && !hasAnyContent) {
      inputRefs.current[0]?.focus();
      return;
    }

    const glyphs = captureVisibleGlyphSnapshots();
    setHoveredBranch(null);
    setIsDissolving(true);

    const dissolveSeconds = 1.55;
    rendererRef.current?.triggerDissolve(dissolveSeconds);

    const finishReset = () => {
      rendererRef.current?.resetToCleanWhite();
      prevBranchCountsRef.current.clear();
      engravedGlyphElementsRef.current.clear();
      cachedGlyphMetricsRef.current = [];
      setLines(['', '', '']);
      setMode('drafting');
      setActiveLine(0);
      setActivePoemId(null);
      setMasterSeed(generateMasterSeed());
      setIsDissolving(false);
      window.requestAnimationFrame(() => {
        inputRefs.current[0]?.focus();
      });
    };

    if (glyphs.length > 0 && particleSystemRef.current) {
      particleSystemRef.current.spawnFromGlyphs(glyphs, finishReset);
    } else {
      window.setTimeout(finishReset, dissolveSeconds * 1000);
    }
  };

  const registerGlyphRef = (key: string) => (el: HTMLSpanElement | null) => {
    if (el) {
      engravedGlyphElementsRef.current.set(key, el);
    } else {
      engravedGlyphElementsRef.current.delete(key);
    }
  };

  const formattedDate = useMemo(
    () => formatEngravedDate(engravedTimestamp),
    [engravedTimestamp],
  );

  const lineSegments = useMemo(
    () => lines.map((line) => segmentLineForHighlight(line)),
    [lines],
  );

  const buildWordHighlightStyle = (isHighlighted: boolean): React.CSSProperties => {
    if (!isHighlighted || !hoveredBranch) {
      return {
        color: '#2D2D2D',
        textShadow: '0 0 0 rgba(0, 0, 0, 0)',
      };
    }
    const [r, g, b] = hoveredBranch.colorRgb;
    return {
      color: hoveredBranch.colorCss,
      textShadow: `0 0 11px rgba(${r}, ${g}, ${b}, 0.44), 0 0 24px rgba(${r}, ${g}, ${b}, 0.22)`,
    };
  };

  return (
    <div
      className={`relative w-full h-full overflow-hidden select-none bg-white ${
        hoveredBranch ? 'cursor-pointer' : ''
      }`}
    >
      {/* Layer 0: 60fps WebGL Domain-Warped Nebula Canvas */}
      <canvas
        ref={nebulaCanvasRef}
        aria-hidden="true"
        className="fixed inset-0 w-full h-full pointer-events-none"
      />

      {/* Layer 1: Top-bar minimal logo & Living Branches Archive toggle */}
      <header className="fixed top-0 left-0 right-0 z-20 flex items-center justify-between px-6 sm:px-10 py-6 pointer-events-none">
        <div
          ref={(el) => {
            chromeButtonsRef.current[0] = el;
          }}
          aria-label="haiko"
          className="flex items-center px-2.5 py-1.5 rounded-full backdrop-blur-md border border-transparent text-[#919191] transition-colors duration-300"
        >
          {/* Crisp vector SVG rendition of the haiko open-circle wordmark */}
          <svg
            viewBox="0 0 86 26"
            className="h-[26px] sm:h-[29px] w-auto select-none"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.65"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            {/* h */}
            <path d="M 2 2.2 V 23.8" />
            <path d="M 2 16.5 A 6.6 6.6 0 0 1 15.2 16.5 V 23.8" />
            {/* a */}
            <circle cx="28.6" cy="16.8" r="6.9" />
            <path d="M 35.5 9.9 V 23.8" />
            {/* i */}
            <path d="M 43.2 9.9 V 23.8" />
            <circle cx="43.2" cy="4.2" r="1.05" fill="currentColor" stroke="none" />
            {/* k */}
            <path d="M 51 2.2 V 23.8" />
            <path d="M 51.3 17.1 L 61.2 9.9" />
            <path d="M 55.0 14.4 L 62.0 23.8" />
            {/* open-top o (1 o'clock to 11 o'clock) */}
            <path d="M 79.1 10.9 A 6.9 6.9 0 1 1 71.1 10.9" />
          </svg>
        </div>

        <button
          ref={(el) => {
            chromeButtonsRef.current[1] = el;
          }}
          type="button"
          onClick={() => setIsArchiveOpen(true)}
          aria-label="Open Living Branches archive"
          className="pointer-events-auto group flex items-center gap-2.5 px-3.5 py-1.5 rounded-full text-xs tracking-[0.12em] uppercase text-neutral-600 bg-white/55 backdrop-blur-md border border-neutral-900/10 hover:border-neutral-900/25 transition-all duration-300 cursor-pointer"
        >
          <span className="w-2 h-2 rounded-full bg-gradient-to-tr from-indigo-900 via-amber-400 to-cyan-400 opacity-80 group-hover:scale-110 transition-transform" />
          <span>Living Branches</span>
          {savedPoems.length > 0 && (
            <span className="font-mono-num text-[10px] opacity-65">
              {savedPoems.length}
            </span>
          )}
        </button>
      </header>

      {/* Layer 2: Centered Haiku Writing & Engraved Presentation Stage */}
      <main className="relative z-10 w-full h-full flex flex-col items-center justify-center px-6">
        <div
          className={`w-full max-w-2xl flex flex-col items-center transition-opacity duration-300 ${
            isDissolving ? 'opacity-0 pointer-events-none' : 'opacity-100'
          }`}
        >
          {mode === 'drafting' ? (
            /* DRAFTING STATE: Pure center safe-zone 3-line editor with subtle syllable indicators */
            <div className="w-full flex flex-col items-center space-y-5 sm:space-y-6">
              {[0, 1, 2].map((idx) => {
                const info = syllableInfos[idx];
                const lineHasText = lines[idx].trim().length > 0;

                return (
                  <div
                    key={idx}
                    className="relative w-full max-w-xl flex items-center justify-center group"
                  >
                    {/* Always-mounted pixel-aligned text layer so hovering branches never swaps or flickers */}
                    {lines[idx] && (
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0 flex items-center justify-center font-poetic text-[20px] sm:text-[24px] leading-snug tracking-[0.015em] py-1 px-16 sm:px-20 whitespace-pre overflow-hidden"
                      >
                        <span>
                          {lineSegments[idx].map((seg, sIdx) => {
                            const isHighlighted =
                              hoveredBranch !== null &&
                              !seg.isSpace &&
                              seg.familyId === hoveredBranch.familyId;
                            return (
                              <span
                                key={sIdx}
                                data-word-highlighted={isHighlighted ? 'true' : undefined}
                                style={buildWordHighlightStyle(isHighlighted)}
                                className="transition-[color,text-shadow] duration-700 ease-in-out"
                              >
                                {seg.text}
                              </span>
                            );
                          })}
                        </span>
                      </div>
                    )}

                    <input
                      ref={(el) => {
                        inputRefs.current[idx] = el;
                      }}
                      type="text"
                      value={lines[idx]}
                      onFocus={() => setActiveLine(idx)}
                      onChange={(e) => handleLineChange(idx, e.target.value)}
                      onKeyDown={(e) => handleKeyDown(idx, e)}
                      placeholder={PLACEHOLDERS[idx]}
                      spellCheck={false}
                      autoComplete="off"
                      autoCorrect="off"
                      aria-label={`Haiku line ${idx + 1} (${HAIKU_TARGETS[idx]} syllables)`}
                      className="relative w-full bg-transparent text-center font-poetic text-[20px] sm:text-[24px] leading-snug tracking-[0.015em] text-transparent caret-[#2D2D2D] placeholder:text-neutral-300/80 placeholder:italic focus:outline-none selection:bg-neutral-900/10 py-1 px-16 sm:px-20"
                    />

                    {/* Subtle low-contrast syllable counter beside each line */}
                    <div
                      aria-live="polite"
                      data-testid={`syllable-indicator-${idx}`}
                      className={`absolute right-0 sm:right-1 flex items-center gap-1.5 font-mono-num text-[11px] tracking-wider px-1.5 py-0.5 transition-all duration-500 select-none ${
                        info.isComplete
                          ? 'text-emerald-900/85'
                          : info.isOver
                            ? 'text-amber-900/75'
                            : lineHasText || activeLine === idx
                              ? 'text-neutral-500/85'
                              : 'text-neutral-300/70'
                      }`}
                    >
                      {info.isComplete && (
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-600/75" />
                      )}
                      <span>
                        {info.count}/{info.target}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            /* ENGRAVED STATE: Read-only presentation with per-character adaptive luminance contrast */
            <div
              data-testid="engraved-poem"
              className="w-full flex flex-col items-center select-text"
            >
              <div className="flex flex-col items-center space-y-4 sm:space-y-5 text-center">
                {lines.map((_, lineIdx) => {
                  let runningCharIdx = 0;
                  return (
                    <p
                      key={lineIdx}
                      className="font-poetic text-[21px] sm:text-[25px] leading-snug tracking-[0.015em] min-h-[1.35em]"
                    >
                      {lineSegments[lineIdx].map((seg, segIdx) => {
                        if (seg.isSpace) {
                          runningCharIdx += seg.text.length;
                          return (
                            <span key={`sp-${lineIdx}-${segIdx}`} className="inline-block w-[0.28em]">
                              {' '}
                            </span>
                          );
                        }
                        const isHighlighted =
                          hoveredBranch !== null && seg.familyId === hoveredBranch.familyId;
                        const hlStyle = buildWordHighlightStyle(isHighlighted);

                        return (
                          <span
                            key={`w-${lineIdx}-${segIdx}`}
                            data-word-highlighted={isHighlighted ? 'true' : undefined}
                            className="inline-block"
                          >
                            {Array.from(seg.text).map((ch) => {
                              const charIdx = runningCharIdx++;
                              const key = `g-${lineIdx}-${charIdx}`;
                              if (ch === ' ') {
                                return (
                                  <span key={key} className="inline-block w-[0.28em]">
                                    {' '}
                                  </span>
                                );
                              }
                              return (
                                <span
                                  key={key}
                                  ref={registerGlyphRef(key)}
                                  data-glyph="true"
                                  data-highlighted={isHighlighted ? 'true' : 'false'}
                                  className="inline-block transition-[color,text-shadow] duration-700 ease-in-out"
                                  style={hlStyle}
                                >
                                  {ch}
                                </span>
                              );
                            })}
                          </span>
                        );
                      })}
                    </p>
                  );
                })}
              </div>

              {/* Minimal date stamp beneath engraved haiku */}
              <div
                data-testid="engraved-datestamp"
                className="mt-10 flex items-center gap-2 font-mono-num text-[10.5px] tracking-[0.26em] uppercase"
              >
                {Array.from(formattedDate).map((ch, idx) => {
                  const key = `meta-${idx}`;
                  if (ch === ' ') {
                    return (
                      <span key={key} className="inline-block w-[0.35em]">
                        {' '}
                      </span>
                    );
                  }
                  return (
                    <span
                      key={key}
                      ref={registerGlyphRef(key)}
                      data-glyph-meta="true"
                      className="inline-block transition-[color,text-shadow] duration-300 ease-out"
                      style={{ color: '#62626C' }}
                    >
                      {ch}
                    </span>
                  );
                })}
              </div>
            </div>
          )}

          {/* Subtle Tactile Action Controls beneath poem */}
          <div className="mt-12 flex items-center justify-center gap-3.5">
            {mode === 'drafting' && (
              <button
                type="button"
                onClick={handleCommit}
                disabled={!hasAnyContent}
                data-testid="commit-button"
                className={`group relative flex items-center gap-2.5 px-5 py-2 rounded-full text-xs uppercase tracking-[0.18em] transition-all duration-500 ${
                  !hasAnyContent
                    ? 'text-neutral-300 border border-neutral-200/70 cursor-not-allowed opacity-60'
                    : is575Complete
                      ? 'text-neutral-800 bg-white/85 border border-emerald-700/30 shadow-sm shadow-emerald-950/8 hover:border-emerald-700/55 hover:shadow-md cursor-pointer'
                      : 'text-neutral-600 bg-white/75 border border-neutral-900/14 hover:text-neutral-900 hover:border-neutral-900/30 cursor-pointer'
                }`}
              >
                {is575Complete && (
                  <span
                    title="5-7-5 Haiku Complete"
                    className="w-1.5 h-1.5 rounded-full bg-emerald-600 animate-ready-dot"
                  />
                )}
                <span>Preserve</span>
              </button>
            )}

            {(hasAnyContent || mode === 'engraved') && (
              <button
                ref={(el) => {
                  chromeButtonsRef.current[2] = el;
                }}
                type="button"
                onClick={handleDissolve}
                data-testid="dissolve-button"
                className="px-4.5 py-2 rounded-full text-xs uppercase tracking-[0.18em] text-neutral-500 hover:text-neutral-800 bg-white/45 backdrop-blur-md border border-neutral-900/10 hover:border-neutral-900/25 transition-all duration-300 cursor-pointer"
              >
                {mode === 'engraved' ? 'New Poem' : 'Dissolve'}
              </button>
            )}
          </div>
        </div>
      </main>

      {/* Layer 3: Full-Viewport Glyph Particle Dissolution Canvas */}
      <canvas
        ref={particleCanvasRef}
        aria-hidden="true"
        className="fixed inset-0 z-30 w-full h-full pointer-events-none"
      />

      {/* Layer 4: Slide-over Gradient Stories Archive Drawer */}
      <ArchiveDrawer
        isOpen={isArchiveOpen}
        poems={savedPoems}
        activePoemId={activePoemId}
        onClose={() => setIsArchiveOpen(false)}
        onSelectPoem={handleSelectArchivedPoem}
        onDeletePoem={handleDeleteArchivedPoem}
      />
    </div>
  );
};

export default App;

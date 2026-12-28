import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArchiveDrawer } from './components/ArchiveDrawer';
import { GuideModal } from './components/GuideModal';
import { ShareModal } from './components/ShareModal';
import { DissolveParticleSystem, type GlyphSnapshot } from './engine/dissolveParticles';
import { lookupLexiconFamily, PHRASE_FAMILIES, type ConceptualFamilyId } from './engine/lexicon';
import { NebulaRenderer, type HoveredBranchInfo } from './engine/nebulaRenderer';
import { extractHaikuVisualState } from './engine/semantics';
import {
  clearShareHashFromUrl,
  parseSharedHaikuFromHash,
} from './engine/share';
import {
  installMobileAudioUnlock,
  playBranchDing,
  playBranchHoverHum,
  playPreserveSequence,
  PRESERVE_STEP_MS,
  unlockAudioOnGesture,
} from './engine/sound';
import {
  deleteHaikuFromArchive,
  loadSavedHaikus,
  saveHaikuToArchive,
} from './engine/storage';
import { evaluateHaikuSyllables, HAIKU_TARGETS } from './engine/syllables';
import type { HaikuLines, NebulaCloudSeed, SavedHaiku } from './types';

type AppMode = 'drafting' | 'engraved';

const PLACEHOLDERS: readonly [string, string, string] = [
  'The night sky...',
  'shines with quiet drifting stars...',
  'gold dissolves to dawn...',
];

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
  const [isShareOpen, setIsShareOpen] = useState<boolean>(false);
  const [isGuideOpen, setIsGuideOpen] = useState<boolean>(false);
  const [isDissolving, setIsDissolving] = useState<boolean>(false);
  const [hoveredBranch, setHoveredBranch] = useState<HoveredBranchInfo | null>(null);
  const [restoredSeeds, setRestoredSeeds] = useState<NebulaCloudSeed[] | null>(null);

  // Canvas & engine refs
  const nebulaCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const particleCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const rendererRef = useRef<NebulaRenderer | null>(null);
  const particleSystemRef = useRef<DissolveParticleSystem | null>(null);

  // Input, mirror & engraved glyph refs
  const inputRefs = useRef<Array<HTMLInputElement | null>>([null, null, null]);
  const mirrorRefs = useRef<Array<HTMLDivElement | null>>([null, null, null]);
  const engravedGlyphElementsRef = useRef<Map<string, HTMLElement>>(new Map());

  // Track previous category branch counts so we play a low hum + highlight pulse whenever a word sprouts/expands a branch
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

  // Unlock Web Audio on the very first touch/pointer/key gesture for iOS Safari & mobile Chrome
  useEffect(() => {
    return installMobileAudioUnlock();
  }, []);

  // Initialize Arrival Ink Renderer & DissolveParticleSystem
  useEffect(() => {
    const nebulaCanvas = nebulaCanvasRef.current;
    const particleCanvas = particleCanvasRef.current;
    if (!nebulaCanvas || !particleCanvas) return;

    const renderer = new NebulaRenderer(nebulaCanvas);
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
    };
    window.addEventListener('resize', handleResize);
    window.visualViewport?.addEventListener('resize', handleResize);

    return () => {
      window.removeEventListener('resize', handleResize);
      window.visualViewport?.removeEventListener('resize', handleResize);
      renderer.destroy();
      particles.stop();
    };
  }, []);

  // Forward global pointer coordinates (hover on desktop, tap-to-preview on touchscreens)
  useEffect(() => {
    const handlePointerMove = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      if (isArchiveOpen || isShareOpen || isGuideOpen || isDissolving) {
        rendererRef.current?.setPointerPosition(null, null);
        return;
      }
      rendererRef.current?.setPointerPosition(e.clientX, e.clientY);
    };
    const handlePointerDown = (e: PointerEvent) => {
      if (e.pointerType !== 'touch') return;
      unlockAudioOnGesture();
      if (isArchiveOpen || isShareOpen || isGuideOpen || isDissolving) {
        rendererRef.current?.clearTouchPin();
        return;
      }
      const target = e.target as HTMLElement | null;
      if (target && target.closest('input, button, aside')) {
        rendererRef.current?.clearTouchPin();
        return;
      }
      // On mobile touch, tapping a branch highlights it, glows its words & plays its hum synchronously;
      // tapping the same branch again or empty space clears the highlight cleanly
      rendererRef.current?.handleTouchTap(e.clientX, e.clientY);
    };
    const handlePointerLeave = () => {
      rendererRef.current?.setPointerPosition(null, null);
    };

    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    window.addEventListener('pointerdown', handlePointerDown, { passive: true });
    document.addEventListener('mouseleave', handlePointerLeave);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('mouseleave', handlePointerLeave);
    };
  }, [isArchiveOpen, isShareOpen, isGuideOpen, isDissolving]);

  // Sync ring seeds to renderer (using stored snapshot when viewing an archived poem)
  // and signal new/expanded category branches with low hum + highlight ripple
  useEffect(() => {
    if (isDissolving) return;
    const renderer = rendererRef.current;
    const activeSeeds = restoredSeeds ?? visualState.seeds;
    renderer?.syncSeeds(activeSeeds);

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
  }, [visualState, restoredSeeds, isDissolving, mode]);

  // Load shared haiku if opened via `#haiko=...` link, otherwise focus first line
  useEffect(() => {
    const loadFromHash = (): boolean => {
      const shared = parseSharedHaikuFromHash(window.location.hash);
      if (!shared) return false;

      const sharedVisual = extractHaikuVisualState(shared.lines, {
        includeActiveWord: true,
        masterSeed: shared.masterSeed,
        isCommitted: true,
      });

      setIsArchiveOpen(false);
      setIsShareOpen(false);
      setMasterSeed(shared.masterSeed);
      setRestoredSeeds(sharedVisual.seeds);
      setLines(shared.lines);
      setEngravedTimestamp(shared.createdAt);
      setActivePoemId(null);
      setMode('engraved');

      const renderer = rendererRef.current;
      if (renderer) {
        renderer.resetToCleanWhite();
        renderer.setSafeZone(false, false);
        renderer.syncSeeds(sharedVisual.seeds, false);
      }
      return true;
    };

    if (!loadFromHash()) {
      inputRefs.current[0]?.focus();
    }

    const handleHashChange = () => {
      loadFromHash();
    };
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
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
    unlockAudioOnGesture();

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
    setRestoredSeeds(fullVisual.seeds);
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
   * Reopens any archived haiku directly in its Engraved state, faithfully regenerating its stored seeds.
   */
  const handleSelectArchivedPoem = (poem: SavedHaiku) => {
    if (isDissolving) return;

    const seedsToRestore =
      poem.cloudSeeds && poem.cloudSeeds.length > 0
        ? poem.cloudSeeds
        : extractHaikuVisualState(poem.lines, {
            includeActiveWord: true,
            masterSeed: poem.masterSeed,
            isCommitted: true,
          }).seeds;

    clearShareHashFromUrl();
    setIsArchiveOpen(false);
    setIsShareOpen(false);
    setMasterSeed(poem.masterSeed);
    setRestoredSeeds(seedsToRestore);
    setLines([...poem.lines] as HaikuLines);
    setEngravedTimestamp(poem.createdAt);
    setActivePoemId(poem.id);
    setMode('engraved');

    const renderer = rendererRef.current;
    if (renderer) {
      renderer.resetToCleanWhite();
      renderer.setSafeZone(false, false);
      renderer.syncSeeds(seedsToRestore, false);
    }
  };

  const handleShareArchivedPoem = (poem: SavedHaiku) => {
    if (isDissolving) return;

    const seedsToRestore =
      poem.cloudSeeds && poem.cloudSeeds.length > 0
        ? poem.cloudSeeds
        : extractHaikuVisualState(poem.lines, {
            includeActiveWord: true,
            masterSeed: poem.masterSeed,
            isCommitted: true,
          }).seeds;

    clearShareHashFromUrl();
    setIsArchiveOpen(false);
    setMasterSeed(poem.masterSeed);
    setRestoredSeeds(seedsToRestore);
    setLines([...poem.lines] as HaikuLines);
    setEngravedTimestamp(poem.createdAt);
    setActivePoemId(poem.id);
    setMode('engraved');

    const renderer = rendererRef.current;
    if (renderer) {
      renderer.resetToCleanWhite();
      renderer.setSafeZone(false, true);
      renderer.syncSeeds(seedsToRestore, true);
    }

    setIsShareOpen(true);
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
    clearShareHashFromUrl();
    setIsShareOpen(false);
    setHoveredBranch(null);
    setIsDissolving(true);

    const dissolveSeconds = 1.55;
    rendererRef.current?.triggerDissolve(dissolveSeconds);

    const finishReset = () => {
      rendererRef.current?.resetToCleanWhite();
      prevBranchCountsRef.current.clear();
      engravedGlyphElementsRef.current.clear();
      setRestoredSeeds(null);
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

  const syncMirrorScroll = (idx: number, scrollLeft: number) => {
    const mirror = mirrorRefs.current[idx];
    if (mirror) {
      mirror.scrollLeft = scrollLeft;
    }
  };

  return (
    <div
      className={`relative w-full h-[100dvh] overflow-hidden select-none bg-white ${
        hoveredBranch ? 'cursor-pointer' : ''
      }`}
    >
      {/* Layer 0: 60fps Arrival Liquid-Ink Canvas */}
      <canvas
        ref={nebulaCanvasRef}
        aria-hidden="true"
        className="fixed inset-0 w-full h-full pointer-events-none"
      />

      {/* Layer 1: Top-bar minimal logo & Living Branches Archive toggle (safe-area aware) */}
      <header
        style={{ paddingTop: 'max(1.15rem, env(safe-area-inset-top))' }}
        className="fixed top-0 left-0 right-0 z-20 flex items-center justify-between px-4 sm:px-10 pb-4 pointer-events-none"
      >
        <div
          aria-label="haiko"
          className="flex items-center px-1.5 sm:px-2.5 py-1.5 rounded-full text-[#919191] transition-colors duration-300"
        >
          {/* Crisp vector SVG rendition of the haiko open-circle wordmark */}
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

        <div className="flex items-center gap-1.5 sm:gap-2 pointer-events-auto">
          <button
            type="button"
            onClick={() => {
              rendererRef.current?.clearTouchPin();
              setIsGuideOpen(true);
            }}
            aria-label="A Note on Haiko"
            data-testid="guide-button"
            className="whitespace-nowrap px-2.5 sm:px-3.5 py-2 sm:py-1.5 rounded-full text-[10px] sm:text-xs tracking-[0.1em] sm:tracking-[0.12em] uppercase text-neutral-500 hover:text-neutral-800 bg-white/75 backdrop-blur-md border border-neutral-900/10 hover:border-neutral-900/25 transition-all duration-300 cursor-pointer"
          >
            A Note on Haiko
          </button>

          <button
            type="button"
            onClick={() => setIsArchiveOpen(true)}
            aria-label="Open Living Branches archive"
            className="whitespace-nowrap group flex items-center gap-1.5 sm:gap-2.5 px-2.5 sm:px-3.5 py-2 sm:py-1.5 rounded-full text-[10px] sm:text-xs tracking-[0.1em] sm:tracking-[0.12em] uppercase text-neutral-600 bg-white/75 backdrop-blur-md border border-neutral-900/10 hover:border-neutral-900/25 transition-all duration-300 cursor-pointer"
          >
            <span className="w-2 h-2 rounded-full bg-gradient-to-tr from-indigo-900 via-amber-400 to-cyan-400 opacity-80 group-hover:scale-110 transition-transform" />
            <span>Living Branches</span>
            {savedPoems.length > 0 && (
              <span className="font-mono-num text-[10px] opacity-65">
                {savedPoems.length}
              </span>
            )}
          </button>
        </div>
      </header>

      {/* Layer 2: Centered Haiku Writing & Engraved Presentation Stage */}
      <main className="relative z-10 w-full h-full flex flex-col items-center justify-center px-4 sm:px-6">
        <div
          className={`w-full max-w-[215px] sm:max-w-2xl flex flex-col items-center transition-opacity duration-300 ${
            isDissolving ? 'opacity-0 pointer-events-none' : 'opacity-100'
          }`}
        >
          {mode === 'drafting' ? (
            /* DRAFTING STATE: 16px native input scaled to 0.84 on mobile so iOS Safari never auto-zooms on focus */
            <div className="w-[256px] sm:w-full sm:max-w-2xl scale-[0.84] sm:scale-100 origin-center flex flex-col items-center space-y-3 sm:space-y-6">
              {[0, 1, 2].map((idx) => {
                const info = syllableInfos[idx];
                const lineHasText = lines[idx].trim().length > 0;

                return (
                  <div
                    key={idx}
                    className="relative w-full sm:max-w-xl flex items-center justify-center group"
                  >
                    {/* Always-mounted pixel-aligned text layer synced with input scrollLeft */}
                    {lines[idx] && (
                      <div
                        ref={(el) => {
                          mirrorRefs.current[idx] = el;
                        }}
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0 flex items-center justify-center font-poetic text-[16px] sm:text-[24px] leading-snug tracking-[0.005em] sm:tracking-[0.015em] py-1 px-1 sm:px-20 whitespace-pre overflow-hidden"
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
                      onBlur={() => {
                        window.scrollTo(0, 0);
                        window.requestAnimationFrame(() => rendererRef.current?.resize());
                      }}
                      onChange={(e) => {
                        handleLineChange(idx, e.target.value);
                        syncMirrorScroll(idx, e.currentTarget.scrollLeft);
                      }}
                      onScroll={(e) => syncMirrorScroll(idx, e.currentTarget.scrollLeft)}
                      onSelect={(e) => syncMirrorScroll(idx, e.currentTarget.scrollLeft)}
                      onKeyDown={(e) => handleKeyDown(idx, e)}
                      placeholder={PLACEHOLDERS[idx]}
                      spellCheck={false}
                      autoComplete="off"
                      autoCorrect="off"
                      enterKeyHint={idx < 2 ? 'next' : 'done'}
                      aria-label={`Haiku line ${idx + 1} (${HAIKU_TARGETS[idx]} syllables)`}
                      className="relative w-full bg-transparent text-center font-poetic text-[16px] sm:text-[24px] leading-snug tracking-[0.005em] sm:tracking-[0.015em] text-transparent caret-[#2D2D2D] placeholder:text-neutral-300/80 placeholder:italic focus:outline-none selection:bg-neutral-900/10 py-1 px-1 sm:px-20"
                    />

                    {/* Desktop: subtle low-contrast syllable counter beside each line */}
                    <div
                      aria-live="polite"
                      data-testid={`syllable-indicator-${idx}`}
                      className={`hidden sm:flex absolute right-1 items-center gap-1.5 font-mono-num text-[11px] tracking-wider px-1.5 py-0.5 transition-all duration-500 select-none ${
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

              {/* Mobile: compact centered syllable row cleanly below the 3 lines (zero horizontal collision) */}
              <div
                aria-live="polite"
                className="flex sm:hidden items-center justify-center gap-3 pt-1 font-mono-num text-[10.5px] tracking-wider select-none"
              >
                {syllableInfos.map((info, idx) => (
                  <span
                    key={idx}
                    className={`inline-flex items-center gap-1 transition-colors duration-500 ${
                      info.isComplete
                        ? 'text-emerald-900/85'
                        : info.isOver
                          ? 'text-amber-900/75'
                          : activeLine === idx
                            ? 'text-neutral-500/90'
                            : 'text-neutral-300/80'
                    }`}
                  >
                    {info.isComplete && (
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-600/75" />
                    )}
                    <span>
                      {info.count}/{info.target}
                    </span>
                  </span>
                ))}
              </div>
            </div>
          ) : (
            /* ENGRAVED STATE: Read-only presentation with per-character adaptive luminance contrast */
            <div
              data-testid="engraved-poem"
              className="w-full flex flex-col items-center select-text"
            >
              <div className="flex flex-col items-center space-y-2.5 sm:space-y-5 text-center">
                {lines.map((_, lineIdx) => {
                  let runningCharIdx = 0;
                  return (
                    <p
                      key={lineIdx}
                      className="font-poetic text-[14px] sm:text-[25px] leading-snug tracking-[0.005em] sm:tracking-[0.015em] min-h-[1.35em]"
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

              {/* Minimal date stamp beneath engraved haiku (compact so it stays cleanly inside the circle) */}
              <div
                data-testid="engraved-datestamp"
                className="mt-5 sm:mt-8 flex items-center gap-1 sm:gap-1.5 font-mono-num text-[7.5px] sm:text-[8.5px] tracking-[0.16em] sm:tracking-[0.22em] uppercase"
              >
                {Array.from(formattedDate).map((ch, idx) => {
                  const key = `meta-${idx}`;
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

          {/* Subtle Tactile Action Controls: below the circle on mobile, centered beneath poem on desktop */}
          <div
            style={{ paddingBottom: 'max(1.5rem, env(safe-area-inset-bottom))' }}
            className="fixed bottom-4 left-0 right-0 z-20 flex items-center justify-center gap-3 sm:static sm:bottom-auto sm:mt-12 sm:pb-0 sm:gap-3.5"
          >
            {mode === 'drafting' && (
              <button
                type="button"
                onClick={handleCommit}
                disabled={!hasAnyContent}
                data-testid="commit-button"
                className={`group relative flex items-center gap-2.5 px-5 py-2.5 sm:py-2 rounded-full text-[11px] sm:text-xs uppercase tracking-[0.18em] transition-all duration-500 ${
                  !hasAnyContent
                    ? 'text-neutral-300 bg-white/80 border border-neutral-200/70 cursor-not-allowed opacity-60'
                    : is575Complete
                      ? 'text-neutral-800 bg-white/90 border border-emerald-700/30 shadow-sm shadow-emerald-950/8 hover:border-emerald-700/55 hover:shadow-md cursor-pointer'
                      : 'text-neutral-600 bg-white/85 border border-neutral-900/14 hover:text-neutral-900 hover:border-neutral-900/30 cursor-pointer'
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

            {mode === 'engraved' && (
              <button
                type="button"
                onClick={() => {
                  rendererRef.current?.clearTouchPin();
                  setIsShareOpen(true);
                }}
                data-testid="share-button"
                className="flex items-center gap-2 px-4.5 py-2.5 sm:py-2 rounded-full text-[11px] sm:text-xs uppercase tracking-[0.18em] text-neutral-600 hover:text-neutral-900 bg-white/85 backdrop-blur-md border border-neutral-900/14 hover:border-neutral-900/30 transition-all duration-300 cursor-pointer"
              >
                <svg
                  width="12"
                  height="12"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8" />
                  <polyline points="16 6 12 2 8 6" />
                  <line x1="12" y1="2" x2="12" y2="15" />
                </svg>
                <span>Share</span>
              </button>
            )}

            {(hasAnyContent || mode === 'engraved') && (
              <button
                type="button"
                onClick={handleDissolve}
                data-testid="dissolve-button"
                className="px-4.5 py-2.5 sm:py-2 rounded-full text-[11px] sm:text-xs uppercase tracking-[0.18em] text-neutral-500 hover:text-neutral-800 bg-white/85 backdrop-blur-md border border-neutral-900/10 hover:border-neutral-900/25 transition-all duration-300 cursor-pointer"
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

      {/* Layer 4: Slide-over Living Branches Archive Drawer */}
      <ArchiveDrawer
        isOpen={isArchiveOpen}
        poems={savedPoems}
        activePoemId={activePoemId}
        onClose={() => setIsArchiveOpen(false)}
        onSelectPoem={handleSelectArchivedPoem}
        onSharePoem={handleShareArchivedPoem}
        onDeletePoem={handleDeleteArchivedPoem}
      />

      {/* Layer 5: Minimal Share & 300 DPI Print Modal */}
      <ShareModal
        isOpen={isShareOpen}
        lines={lines}
        formattedDate={formattedDate}
        masterSeed={masterSeed}
        createdAt={engravedTimestamp}
        renderer={rendererRef.current}
        onClose={() => setIsShareOpen(false)}
      />

      {/* Layer 6: Minimal How-It-Works Guide Modal */}
      <GuideModal
        isOpen={isGuideOpen}
        onClose={() => setIsGuideOpen(false)}
      />
    </div>
  );
};

export default App;

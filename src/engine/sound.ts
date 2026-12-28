import type { ConceptualFamilyId } from './lexicon';

interface CategoryHumMotif {
  /** Low-register melodic note sequence in Hz (all in warm C2–B3 hum spectrum) */
  notes: number[];
  /** Soft harmonic drone ratio beneath the melody (e.g. 0.5 octave below or 1.5 soft fifth) */
  droneRatio: number;
  /** Low-pass filter cutoff (Hz) shaping the timbre from deep velvet to airy hum */
  cutoffHz: number;
  /** Primary oscillator waveform */
  wave: OscillatorType;
  /** Spacing between melodic notes in seconds */
  noteStepSec: number;
}

/**
 * 8 distinct, warm low-register melodic hum motifs tailored to each category's character.
 * Every voice stays strictly in the soothing low-hum spectrum (low-passed <= 420 Hz).
 */
const CATEGORY_MOTIFS: Record<ConceptualFamilyId, CategoryHumMotif> = {
  // Deep nocturnal cello sigh (C3 -> B2 -> G2)
  cosmos: {
    notes: [130.81, 123.47, 98.0],
    droneRatio: 0.5, // deep C2 sub-hum
    cutoffHz: 260,
    wave: 'sine',
    noteStepSec: 0.24,
  },
  // Smooth flowing wave (D3 -> E3 -> A2)
  water: {
    notes: [146.83, 164.81, 110.0],
    droneRatio: 0.75, // warm fourth below
    cutoffHz: 320,
    wave: 'sine',
    noteStepSec: 0.2,
  },
  // Warm sunlit golden swell (E3 -> F#3 -> A3)
  light: {
    notes: [164.81, 185.0, 220.0],
    droneRatio: 0.5,
    cutoffHz: 390,
    wave: 'triangle',
    noteStepSec: 0.19,
  },
  // Grounded organic wooden step (F2 -> G2 -> A2)
  nature: {
    notes: [130.81, 146.83, 164.81],
    droneRatio: 0.667, // warm fifth below
    cutoffHz: 310,
    wave: 'triangle',
    noteStepSec: 0.22,
  },
  // Tender wistful heart sigh (G2 -> Bb2 -> A2)
  emotion: {
    notes: [146.83, 174.61, 164.81],
    droneRatio: 0.5,
    cutoffHz: 300,
    wave: 'sine',
    noteStepSec: 0.25,
  },
  // Deep ancient resonant stone (A2 -> E2 -> A2)
  stone: {
    notes: [110.0, 82.41, 110.0],
    droneRatio: 0.5,
    cutoffHz: 230,
    wave: 'triangle',
    noteStepSec: 0.26,
  },
  // Soft airy floating suspension (A2 -> B2 -> D3)
  air: {
    notes: [174.61, 196.0, 220.0],
    droneRatio: 0.75,
    cutoffHz: 360,
    wave: 'sine',
    noteStepSec: 0.21,
  },
  // Calm cool winter glass fourth (C3 -> D3 -> G2)
  frost: {
    notes: [196.0, 220.0, 146.83],
    droneRatio: 0.5,
    cutoffHz: 380,
    wave: 'sine',
    noteStepSec: 0.2,
  },
};

const VOLUME_STORAGE_KEY = 'nebula_haiku_volume_v1';

let masterVolume = (() => {
  try {
    if (typeof window === 'undefined') return 0.75;
    const saved = window.localStorage.getItem(VOLUME_STORAGE_KEY);
    if (saved !== null) {
      const parsed = parseFloat(saved);
      if (!Number.isNaN(parsed)) return Math.max(0, Math.min(1, parsed));
    }
  } catch {
    // Ignore storage errors
  }
  return 0.75;
})();

export function getMasterVolume(): number {
  return masterVolume;
}

export function setMasterVolume(value: number): number {
  masterVolume = Math.max(0, Math.min(1, value));
  try {
    window.localStorage.setItem(VOLUME_STORAGE_KEY, String(masterVolume));
  } catch {
    // Ignore storage errors
  }
  return masterVolume;
}

let sharedAudioCtx: AudioContext | null = null;
let audioUnlockInstalled = false;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;
  if (!sharedAudioCtx) {
    sharedAudioCtx = new AudioCtx();
  }
  if (sharedAudioCtx.state === 'suspended') {
    sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

/**
 * Unlocks Web Audio synchronously inside the first mobile touch/key user gesture
 * (required by iOS Safari & mobile Chrome so subsequent debounced hums play reliably).
 */
export function unlockAudioOnGesture(): void {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    // Play a 1-sample silent buffer to satisfy iOS Safari hardware audio unlock
    const buffer = ctx.createBuffer(1, 1, 22050);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(ctx.destination);
    source.start(0);
    source.onended = () => {
      try {
        source.disconnect();
      } catch {
        // ignore
      }
    };
  } catch {
    // ignore
  }
}

export function installMobileAudioUnlock(): () => void {
  if (typeof window === 'undefined' || audioUnlockInstalled) return () => {};
  audioUnlockInstalled = true;

  const onGesture = () => {
    unlockAudioOnGesture();
    if (sharedAudioCtx && sharedAudioCtx.state === 'running') {
      cleanup();
    }
  };

  const cleanup = () => {
    window.removeEventListener('touchstart', onGesture, true);
    window.removeEventListener('pointerdown', onGesture, true);
    window.removeEventListener('keydown', onGesture, true);
    audioUnlockInstalled = false;
  };

  window.addEventListener('touchstart', onGesture, { capture: true, passive: true });
  window.addEventListener('pointerdown', onGesture, { capture: true, passive: true });
  window.addEventListener('keydown', onGesture, { capture: true, passive: true });
  return cleanup;
}

/**
 * Schedules a single category's soft, melodic low-register hum starting at `startTime`.
 */
function scheduleCategoryHum(
  ctx: AudioContext,
  familyId: ConceptualFamilyId,
  startTime: number,
  options: {
    noteCount?: number;
    pitchScale?: number;
    gainScale?: number;
    sustainTailSec?: number;
  } = {},
): void {
  const motif = CATEGORY_MOTIFS[familyId] ?? CATEGORY_MOTIFS.water;
  const {
    noteCount = 2,
    pitchScale = 1.0,
    gainScale = 1.0,
    sustainTailSec = 1.45,
  } = options;

  const effectiveGain = gainScale * masterVolume;
  if (effectiveGain <= 0.002) return;

  const activeNotes = motif.notes.slice(0, Math.max(1, Math.min(motif.notes.length, noteCount)));

  // Detect small mobile speakers which physically roll off sub-220Hz sines;
  // add warm psychoacoustic 2x/3x cello formants so the low hum reads clearly on phones too.
  const isCompactDevice = typeof window !== 'undefined' && window.innerWidth < 640;
  const filterCutoff = isCompactDevice
    ? Math.min(980, motif.cutoffHz * 2.55)
    : Math.min(720, motif.cutoffHz * 1.75);

  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(filterCutoff, startTime);
  filter.Q.setValueAtTime(0.6, startTime);
  filter.connect(ctx.destination);

  const totalMelodyDur = (activeNotes.length - 1) * motif.noteStepSec + sustainTailSec;

  // 1. Warm legato melodic hum voice
  const melGain = ctx.createGain();
  melGain.gain.setValueAtTime(0.0001, startTime);
  melGain.gain.linearRampToValueAtTime((isCompactDevice ? 0.3 : 0.24) * effectiveGain, startTime + 0.16);
  melGain.gain.setValueAtTime(
    (isCompactDevice ? 0.26 : 0.21) * effectiveGain,
    startTime + (activeNotes.length - 1) * motif.noteStepSec + 0.22,
  );
  melGain.gain.exponentialRampToValueAtTime(0.0001, startTime + totalMelodyDur);
  melGain.connect(filter);

  const melOsc = ctx.createOscillator();
  melOsc.type = motif.wave;
  melOsc.frequency.setValueAtTime(activeNotes[0] * pitchScale, startTime);

  for (let i = 1; i < activeNotes.length; i++) {
    const tNote = startTime + i * motif.noteStepSec;
    melOsc.frequency.linearRampToValueAtTime(activeNotes[i] * pitchScale, tNote + 0.08);
  }
  melOsc.connect(melGain);

  // 2. Warm octave harmonic body (critical for smartphone micro-speaker audibility via missing-fundamental perception)
  const bodyGain = ctx.createGain();
  bodyGain.gain.setValueAtTime(0.0001, startTime);
  bodyGain.gain.linearRampToValueAtTime((isCompactDevice ? 0.22 : 0.095) * effectiveGain, startTime + 0.18);
  bodyGain.gain.exponentialRampToValueAtTime(0.0001, startTime + totalMelodyDur * 0.92);
  bodyGain.connect(filter);

  const bodyOsc = ctx.createOscillator();
  bodyOsc.type = isCompactDevice ? 'triangle' : 'sine';
  bodyOsc.frequency.setValueAtTime(activeNotes[0] * 2.0 * pitchScale, startTime);
  for (let i = 1; i < activeNotes.length; i++) {
    const tNote = startTime + i * motif.noteStepSec;
    bodyOsc.frequency.linearRampToValueAtTime(activeNotes[i] * 2.0 * pitchScale, tNote + 0.08);
  }
  bodyOsc.connect(bodyGain);

  // 3. Soft low grounding drone beneath the motif
  const droneGain = ctx.createGain();
  droneGain.gain.setValueAtTime(0.0001, startTime);
  droneGain.gain.linearRampToValueAtTime((isCompactDevice ? 0.18 : 0.14) * effectiveGain, startTime + 0.22);
  droneGain.gain.exponentialRampToValueAtTime(0.0001, startTime + totalMelodyDur + 0.18);
  droneGain.connect(filter);

  const droneOsc = ctx.createOscillator();
  droneOsc.type = 'sine';
  // On phone speakers, pitch the drone up one octave (droneRatio * 2) so it remains warm & audible instead of sub-100Hz inaudible rumble
  const droneMult = isCompactDevice ? motif.droneRatio * 2.0 : motif.droneRatio;
  droneOsc.frequency.setValueAtTime(activeNotes[0] * droneMult * pitchScale, startTime);
  droneOsc.connect(droneGain);

  melOsc.start(startTime);
  bodyOsc.start(startTime);
  droneOsc.start(startTime);
  melOsc.stop(startTime + totalMelodyDur + 0.08);
  bodyOsc.stop(startTime + totalMelodyDur + 0.08);
  droneOsc.stop(startTime + totalMelodyDur + 0.22);

  // Deterministically disconnect audio graph nodes once playback completes
  droneOsc.onended = () => {
    try {
      melOsc.disconnect();
      bodyOsc.disconnect();
      droneOsc.disconnect();
      melGain.disconnect();
      bodyGain.disconnect();
      droneGain.disconnect();
      filter.disconnect();
    } catch {
      // Ignore if already disconnected
    }
  };
}

/**
 * Plays a category's signature melodic low hum when a word creates or extends a branch.
 * - 2 words: 2-note soft melodic hum
 * - 3+ words: full 3-note melodic phrase
 */
export function playBranchDing(familyId: ConceptualFamilyId, occurrenceCount = 2): void {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    scheduleCategoryHum(ctx, familyId, ctx.currentTime, {
      noteCount: occurrenceCount >= 3 ? 3 : 2,
      pitchScale: 1.0,
      gainScale: 1.0,
      sustainTailSec: 1.4,
    });
  } catch {
    // Gracefully ignore audio restrictions in headless/muted environments
  }
}

export const PRESERVE_STEP_MS = 680;

const lastHoverPlayMs = new Map<string, number>();

/**
 * Plays a gentle, whisper-soft preview of a category's melodic low hum when hovering over its branch.
 */
export function playBranchHoverHum(familyId: ConceptualFamilyId): void {
  try {
    const nowMs = performance.now();
    const prev = lastHoverPlayMs.get(familyId) ?? 0;
    if (nowMs - prev < 420) return;
    lastHoverPlayMs.set(familyId, nowMs);

    const ctx = getAudioContext();
    if (!ctx) return;
    scheduleCategoryHum(ctx, familyId, ctx.currentTime, {
      noteCount: 2,
      pitchScale: 1.0,
      gainScale: 0.72,
      sustainTailSec: 1.2,
    });
  } catch {
    // Gracefully ignore audio restrictions
  }
}

/**
 * Plays a serene, lower-register melodic sequence of all categories present in the poem
 * one after the other when the user clicks Preserve.
 */
export function playPreserveSequence(familyIds: ConceptualFamilyId[]): void {
  if (!familyIds || familyIds.length === 0) return;
  try {
    const ctx = getAudioContext();
    if (!ctx) return;

    const baseTime = ctx.currentTime + 0.04;
    const stepSec = PRESERVE_STEP_MS / 1000;

    familyIds.forEach((fid, idx) => {
      const isLast = idx === familyIds.length - 1;
      scheduleCategoryHum(ctx, fid, baseTime + idx * stepSec, {
        noteCount: isLast ? 3 : 2,
        // Slightly lower register (0.88x) for a warm, grounded ceremonial preserve hum
        pitchScale: 0.88,
        gainScale: isLast ? 1.05 : 0.92,
        sustainTailSec: isLast ? 2.1 : 1.15,
      });
    });
  } catch {
    // Gracefully ignore audio restrictions in headless/muted environments
  }
}

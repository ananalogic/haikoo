import type { ConceptualFamilyId } from './lexicon';

/**
 * Pentatonic bell frequencies (Hz) mapped to the 8 conceptual color families
 * so each category's outward branch speaks with its own subtle harmonic chime.
 */
const FAMILY_FREQUENCIES: Record<ConceptualFamilyId, number> = {
  cosmos: 392.0, // G4 — deep nocturnal bell
  stone: 440.0, // A4 — grounded warm tone
  water: 523.25, // C5 — clear liquid bell
  nature: 587.33, // D5 — organic bright chime
  emotion: 659.25, // E5 — resonant heart tone
  light: 783.99, // G5 — radiant solar bell
  air: 880.0, // A5 — airy silver chime
  frost: 1046.5, // C6 — crystalline glass ping
};

let sharedAudioCtx: AudioContext | null = null;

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
 * Plays a gentle, 100% offline synthesized singing-bowl / glass chime ("ding")
 * whenever a word triggers or expands an outward category branch.
 */
export function playBranchDing(familyId: ConceptualFamilyId, occurrenceCount = 2): void {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    // Slight harmonic lift when a branch expands to 3rd+ tier
    const tierMultiplier = occurrenceCount >= 3 ? 1.12246 : 1.0; // subtle whole-tone lift
    const baseFreq = (FAMILY_FREQUENCIES[familyId] ?? 523.25) * tierMultiplier;

    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(0.0001, now);
    masterGain.gain.linearRampToValueAtTime(0.11, now + 0.012);
    masterGain.gain.exponentialRampToValueAtTime(0.0001, now + 1.15);
    masterGain.connect(ctx.destination);

    // Fundamental pure sine tone
    const osc1 = ctx.createOscillator();
    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(baseFreq, now);
    osc1.connect(masterGain);

    // Delicate bell overtone (2.0x + slight 3.01x glass shimmer)
    const overtoneGain = ctx.createGain();
    overtoneGain.gain.setValueAtTime(0.0001, now);
    overtoneGain.gain.linearRampToValueAtTime(0.036, now + 0.008);
    overtoneGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.52);
    overtoneGain.connect(ctx.destination);

    const osc2 = ctx.createOscillator();
    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(baseFreq * 2.0, now);
    osc2.connect(overtoneGain);

    const shimmerGain = ctx.createGain();
    shimmerGain.gain.setValueAtTime(0.0001, now);
    shimmerGain.gain.linearRampToValueAtTime(0.014, now + 0.006);
    shimmerGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.28);
    shimmerGain.connect(ctx.destination);

    const osc3 = ctx.createOscillator();
    osc3.type = 'sine';
    osc3.frequency.setValueAtTime(baseFreq * 3.01, now);
    osc3.connect(shimmerGain);

    osc1.start(now);
    osc2.start(now);
    osc3.start(now);

    osc1.stop(now + 1.2);
    osc2.stop(now + 0.56);
    osc3.stop(now + 0.32);
  } catch {
    // Gracefully ignore audio restrictions in headless/muted environments
  }
}

import type { ConceptualFamilyId } from './lexicon';

/**
 * Warm, low-register pentatonic root frequencies (Hz, C3–C4 range)
 * for a gentle, meditative ambient hum rather than a sharp high ding.
 */
const FAMILY_HUM_FREQUENCIES: Record<ConceptualFamilyId, number> = {
  cosmos: 130.81, // C3 — deep nocturnal cello hum
  stone: 146.83, // D3 — warm earthen hum
  water: 164.81, // E3 — smooth flowing hum
  nature: 174.61, // F3 — grounded organic hum
  emotion: 196.0, // G3 — warm resonant fifth
  light: 220.0, // A3 — soft golden hum
  air: 246.94, // B3 — gentle airy hum
  frost: 261.63, // C4 — soft crystal hum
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
 * Plays a soft, warm low-register ambient hum chord (fundamental + gentle fifth through a low-pass filter)
 * whenever a word creates or extends an outward category branch.
 */
export function playBranchDing(familyId: ConceptualFamilyId, occurrenceCount = 2): void {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const baseFreq = FAMILY_HUM_FREQUENCIES[familyId] ?? 164.81;
    // On 3rd+ word extension, add a warm subtle harmonic interval instead of sharp pitch jump
    const fifthRatio = occurrenceCount >= 3 ? 1.498 : 1.004;

    // Warm low-pass filter removes any harshness so it feels like a velvet hum
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(340, now);
    filter.Q.setValueAtTime(0.7, now);
    filter.connect(ctx.destination);

    // Slow, gentle breathing envelope (240ms fade-in, 1.9s soft fade-out)
    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(0.0001, now);
    masterGain.gain.linearRampToValueAtTime(0.068, now + 0.24);
    masterGain.gain.exponentialRampToValueAtTime(0.0001, now + 2.15);
    masterGain.connect(filter);

    // Warm low fundamental sine hum
    const osc1 = ctx.createOscillator();
    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(baseFreq, now);
    osc1.connect(masterGain);

    // Soft companion harmonic voice (gentle unison warmth on Gen 1, warm fifth on Gen 2+)
    const companionGain = ctx.createGain();
    companionGain.gain.setValueAtTime(0.0001, now);
    companionGain.gain.linearRampToValueAtTime(0.032, now + 0.34);
    companionGain.gain.exponentialRampToValueAtTime(0.0001, now + 2.05);
    companionGain.connect(filter);

    const osc2 = ctx.createOscillator();
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(baseFreq * fifthRatio, now);
    osc2.connect(companionGain);

    osc1.start(now);
    osc2.start(now);

    osc1.stop(now + 2.25);
    osc2.stop(now + 2.15);
  } catch {
    // Gracefully ignore audio restrictions in headless/muted environments
  }
}

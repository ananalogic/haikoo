import type {
  HaikuLines,
  NebulaCloudSeed,
  WordVisualProfile,
} from '../types';
import {
  hashLexiconString,
  lookupLexiconFamily,
  PHRASE_FAMILIES,
  type ConceptualFamilyId,
} from './lexicon';
import { countLineSyllables } from './syllables';

/**
 * Heptapod Open Semicircle Geometry (Screen coordinates: +X right, +Y down)
 * - 12 o'clock (top opening center) = -PI/2 (-90 deg)
 * - 1 o'clock (start, top-right)    = -PI/3 (-60 deg)
 * - 3 o'clock (right)               = 0
 * - 6 o'clock (bottom)              = +PI/2 (+90 deg)
 * - 9 o'clock (left)                = +PI   (+180 deg)
 * - 11 o'clock (end, top-left)      = +4*PI/3 (+240 deg)
 */
export const HEPTA_START_ANGLE = -Math.PI / 3; // 1 o'clock
export const HEPTA_END_ANGLE = (4 * Math.PI) / 3; // 11 o'clock
export const HEPTA_SWEEP_ANGLE = HEPTA_END_ANGLE - HEPTA_START_ANGLE; // 300 deg clockwise
export const HEPTA_RING_RADIUS = 0.326; // Spacious inner sanctuary for poem + generous outer room for branches

export function hashString(input: string): number {
  return hashLexiconString(input);
}

function seededUnit(seed: number, salt: number): number {
  let x = (seed ^ Math.imul(salt + 1, 0x9e3779b9)) >>> 0;
  x ^= x >>> 16;
  x = Math.imul(x, 0x7feb352d);
  x ^= x >>> 15;
  x = Math.imul(x, 0x846ca68b);
  x ^= x >>> 16;
  return (x >>> 0) / 4294967295;
}

/**
 * Classifies a single word or multi-word phrase using the modular offline 8-family lexicon.js.
 */
export function classifyToken(rawToken: string, positionSalt = 0): WordVisualProfile {
  const lookup = lookupLexiconFamily(rawToken);
  const seed = hashString(`${lookup.stem || rawToken.toLowerCase()}#${positionSalt}`);
  const { family, familyId, stem, isConnector, isFallback } = lookup;

  // Gentle per-word harmonic variance within the conceptual family so neighboring words stay rich and alive
  const hueJitter = (seededUnit(seed, 1) - 0.5) * 14;
  const secHueJitter = (seededUnit(seed, 2) - 0.5) * 14;
  const lumJitter = (seededUnit(seed, 3) - 0.5) * 0.06;

  if (isConnector) {
    return {
      token: rawToken,
      lemma: stem,
      familyId,
      category: 'function',
      hue: (family.hue + hueJitter + 360) % 360,
      secondaryHue: (family.secondaryHue + secHueJitter + 360) % 360,
      saturation: Math.max(0.24, family.saturation * 0.8),
      luminance: Math.min(0.74, family.luminance + 0.06),
      bloom: 0.24,
      swirlVelocity: 0.52,
      weight: 0.44,
      seed,
    };
  }

  const lengthBoost = Math.min(0.22, Math.max(-0.08, (stem.length - 4) * 0.035));

  return {
    token: rawToken,
    lemma: stem,
    familyId,
    category: isFallback ? 'fallback' : familyId,
    hue: (family.hue + hueJitter + 360) % 360,
    secondaryHue: (family.secondaryHue + secHueJitter + 360) % 360,
    saturation: Math.min(0.92, family.saturation + (seededUnit(seed, 4) - 0.5) * 0.08),
    luminance: Math.max(0.11, Math.min(0.76, family.luminance + lumJitter)),
    bloom: family.bloom,
    swirlVelocity: family.swirlVelocity,
    weight: Math.max(0.78, Math.min(1.22, (isFallback ? 0.9 : 1.06) + lengthBoost)),
    seed,
  };
}

export interface ActiveBranchSummary {
  familyId: ConceptualFamilyId;
  count: number;
  rootAngle: number;
  outerOffset: number;
  hue: number;
  saturation: number;
  luminance: number;
}

export interface ExtractedNebulaTokens {
  profiles: WordVisualProfile[];
  seeds: NebulaCloudSeed[];
  branches: ActiveBranchSummary[];
}

interface RawExtractedToken {
  surface: string;
  lineIndex: number;
  tokenIndex: number;
  syllables: number;
  profile: WordVisualProfile;
}

/**
 * Extracts completed semantic words & multi-word phrases from the 3 haiku lines
 * and maps them clockwise along the invisible Heptapod circle from 1 o'clock (-PI/3)
 * to 11 o'clock (+4PI/3), leaving the top gap open around 12 o'clock.
 *
 * - While drafting (`isCommitted = false`), progress grows clockwise proportionally
 *   to the haiku's 17-syllable arc (5 + 7 + 5), so the semicircle completes right
 *   as the final word is added.
 * - When committed (`isCommitted = true`), tokens span the full 1-to-11 o'clock arc
 *   cleanly regardless of exact syllable count.
 */
export function extractHaikuVisualState(
  lines: HaikuLines,
  options: {
    activeLine?: number;
    includeActiveWord?: boolean;
    masterSeed?: number;
    isCommitted?: boolean;
  } = {},
): ExtractedNebulaTokens {
  const {
    activeLine = -1,
    includeActiveWord = true,
    masterSeed = 101,
    isCommitted = false,
  } = options;

  const extracted: RawExtractedToken[] = [];

  for (let lineIdx = 0; lineIdx < 3; lineIdx++) {
    const line = lines[lineIdx] ?? '';
    if (!line.trim()) continue;

    const endsWithSpace = /\s$/.test(line);
    const rawWords = line
      .trim()
      .split(/\s+/)
      .map((w) => w.replace(/^[^a-zA-Z0-9']+|[^a-zA-Z0-9']+$/g, ''))
      .filter(Boolean);

    const effectiveWords =
      !includeActiveWord && lineIdx === activeLine && !endsWithSpace
        ? rawWords.slice(0, -1)
        : rawWords;

    let i = 0;
    let tokenIdx = 0;
    while (i < effectiveWords.length) {
      let matchedPhrase: string | null = null;
      if (i + 1 < effectiveWords.length) {
        const pair = `${effectiveWords[i].toLowerCase()} ${effectiveWords[i + 1].toLowerCase()}`;
        if (PHRASE_FAMILIES[pair]) {
          matchedPhrase = `${effectiveWords[i]} ${effectiveWords[i + 1]}`;
        }
      }

      const surface = matchedPhrase ?? effectiveWords[i];
      const posSalt = lineIdx * 31 + tokenIdx;
      const profile = classifyToken(surface, posSalt);
      const syllables = Math.max(1, countLineSyllables(surface));

      extracted.push({
        surface,
        lineIndex: lineIdx,
        tokenIndex: tokenIdx,
        syllables,
        profile,
      });

      i += matchedPhrase ? 2 : 1;
      tokenIdx += 1;
    }
  }

  // Blend connector words gently toward their nearest semantic neighbor so the ring flows organically
  for (let idx = 0; idx < extracted.length; idx++) {
    if (extracted[idx].profile.category !== 'function') continue;
    const neighbor =
      (idx > 0 && extracted[idx - 1].profile.category !== 'function'
        ? extracted[idx - 1].profile
        : null) ||
      (idx + 1 < extracted.length && extracted[idx + 1].profile.category !== 'function'
        ? extracted[idx + 1].profile
        : null);
    if (neighbor) {
      extracted[idx].profile = {
        ...extracted[idx].profile,
        familyId: neighbor.familyId,
        hue: neighbor.hue,
        secondaryHue: neighbor.secondaryHue,
        saturation: Math.max(0.28, neighbor.saturation * 0.72),
        luminance: Math.min(0.72, neighbor.luminance + 0.14),
        weight: 0.46,
      };
    }
  }

  const profiles: WordVisualProfile[] = [];
  const seeds: NebulaCloudSeed[] = [];

  if (extracted.length === 0) {
    return { profiles, seeds, branches: [] };
  }

  // Compute cumulative syllable midpoints so words grow clockwise from 1 o'clock -> 11 o'clock
  const totalSyllables = extracted.reduce((acc, item) => acc + item.syllables, 0);
  const firstMid = extracted[0].syllables * 0.5;
  const lastMid = totalSyllables - extracted[extracted.length - 1].syllables * 0.5;

  // During drafting, scale against a 17-syllable haiku arc (so typing grows clockwise and finishes at 11 o'clock);
  // when committed (or once >= 16 syllables are written), span cleanly all the way to 11 o'clock (u = 1.0)
  const targetSpan =
    isCommitted || totalSyllables >= 16
      ? Math.max(1, lastMid - firstMid)
      : Math.max(15.5, totalSyllables - firstMid);

  const familyCounts = new Map<ConceptualFamilyId, number>();
  const familyRootInfo = new Map<
    ConceptualFamilyId,
    { angle: number; profile: WordVisualProfile; seed: number; lineIndex: number }
  >();

  let cumSyllables = 0;
  for (let idx = 0; idx < extracted.length; idx++) {
    const item = extracted[idx];
    const midSyl = cumSyllables + item.syllables * 0.5;
    cumSyllables += item.syllables;

    const u =
      extracted.length === 1
        ? 0
        : Math.max(0, Math.min(1, (midSyl - firstMid) / targetSpan));

    const angle = HEPTA_START_ANGLE + u * HEPTA_SWEEP_ANGLE;
    const h = hashString(`${item.profile.lemma}:${item.lineIndex}:${item.tokenIndex}:${masterSeed}`);

    // Subtle organic displacement off the mathematical line so it feels fluid, never mechanical
    const radialJitter = (seededUnit(h, 2) - 0.5) * 0.022;

    const isSemanticWord = item.profile.category !== 'function';
    let familyOccurrence = 1;
    if (isSemanticWord) {
      const prevCount = familyCounts.get(item.profile.familyId) ?? 0;
      familyOccurrence = prevCount + 1;
      familyCounts.set(item.profile.familyId, familyOccurrence);
      // Anchor the family's branch at the 2nd word (the word that actually triggers branching)
      // so branches distribute naturally around the entire 1-to-11 circle instead of piling up on Line 1!
      if (familyOccurrence === 2 || !familyRootInfo.has(item.profile.familyId)) {
        familyRootInfo.set(item.profile.familyId, {
          angle,
          profile: item.profile,
          seed: h,
          lineIndex: item.lineIndex,
        });
      }
    }

    // Compact splash radius hugging the invisible circular ring
    const baseRadius =
      (0.062 + seededUnit(h, 3) * 0.022) * Math.sqrt(Math.max(0.45, item.profile.weight));

    const anchorX = 0.5 + Math.cos(angle) * (HEPTA_RING_RADIUS + radialJitter);
    const anchorY = 0.5 + Math.sin(angle) * (HEPTA_RING_RADIUS + radialJitter);

    profiles.push(item.profile);
    seeds.push({
      id: `${item.lineIndex}-${item.tokenIndex}-${item.profile.lemma}`,
      lineIndex: item.lineIndex,
      tokenIndex: item.tokenIndex,
      profile: item.profile,
      angle,
      arcProgress: u,
      radialJitter,
      branchTier: 0,
      branchRadialOffset: 0,
      familyOccurrence,
      anchorX,
      anchorY,
      radius: baseRadius,
    });
  }

  // OUTWARD CATEGORY SUB-BRANCHING:
  // When 2+ words share a conceptual family, that family's branch expands outward like a tree
  // in harmonious shades of the same family (2 words -> 2-tier forked branch; 3+ words -> 3-tier crown).
  const clampBranchAngle = (ang: number) =>
    Math.max(HEPTA_START_ANGLE + 0.04, Math.min(HEPTA_END_ANGLE - 0.04, ang));

  const branches: ActiveBranchSummary[] = [];

  for (const [familyId, count] of familyCounts.entries()) {
    if (count < 2) continue;
    const root = familyRootInfo.get(familyId);
    if (!root) continue;

    const bSeed = hashString(`branch:${familyId}:${masterSeed}`);
    const trunkBend = (seededUnit(bSeed, 1) - 0.5) * 0.045;
    const rootAng = clampBranchAngle(root.angle);

    // Helper to create a harmonic same-family pigment variant for each outward branch tier
    const makeBranchProfile = (tier: number, forkIdx: number): WordVisualProfile => {
      const salt = tier * 17 + forkIdx * 7;
      const hueShift = (seededUnit(bSeed, 10 + salt) - 0.5) * 16;
      const lumShift =
        root.profile.luminance < 0.25
          ? tier * 0.04
          : (forkIdx % 2 === 0 ? 0.025 : -0.035) * tier;

      return {
        ...root.profile,
        token: `${familyId}-branch-${tier}-${forkIdx}`,
        lemma: `${familyId}-b${tier}-${forkIdx}`,
        hue: (root.profile.hue + hueShift + 360) % 360,
        secondaryHue: (root.profile.secondaryHue - hueShift * 0.8 + 360) % 360,
        saturation: Math.min(0.92, root.profile.saturation * (1.04 - tier * 0.02)),
        luminance: Math.max(0.12, Math.min(0.75, root.profile.luminance + lumShift)),
        bloom: Math.min(0.95, root.profile.bloom * (1.0 + tier * 0.08)),
        swirlVelocity: root.profile.swirlVelocity * (1.04 + tier * 0.1),
        weight: Math.max(0.78, 1.06 - tier * 0.08),
        seed: hashString(`${familyId}:${tier}:${forkIdx}:${masterSeed}`),
      };
    };

    const pushBranchNode = (
      tier: number,
      forkIdx: number,
      angleOffset: number,
      radialOffset: number,
      radius: number,
    ) => {
      const ang = clampBranchAngle(rootAng + angleOffset);
      const prof = makeBranchProfile(tier, forkIdx);
      const totalR = HEPTA_RING_RADIUS + radialOffset;
      seeds.push({
        id: `branch-${familyId}-t${tier}-f${forkIdx}`,
        lineIndex: root.lineIndex,
        tokenIndex: 100 + tier * 10 + forkIdx,
        profile: prof,
        angle: ang,
        arcProgress: (ang - HEPTA_START_ANGLE) / HEPTA_SWEEP_ANGLE,
        radialJitter: 0,
        branchTier: tier,
        branchRadialOffset: radialOffset,
        familyOccurrence: count,
        anchorX: 0.5 + Math.cos(ang) * totalR,
        anchorY: 0.5 + Math.sin(ang) * totalR,
        radius,
      });
    };

    // Tier 1: Distinct outward watercolor stem trunk growing cleanly off the circle
    pushBranchNode(1, 0, trunkBend, 0.068, 0.044);

    // Tier 2 (2+ words): Clear forked outward watercolor splashes (expands twice outward!)
    const spread2 = 0.13 + seededUnit(bSeed, 2) * 0.032;
    pushBranchNode(2, 0, trunkBend - spread2, 0.124, 0.041);
    pushBranchNode(2, 1, trunkBend + spread2 * 1.05, 0.13, 0.039);

    let outerOffset = 0.124;

    // Tier 3 (3+ words): Deeper outer crown watercolor sub-forks
    if (count >= 3) {
      const spread3 = 0.205 + seededUnit(bSeed, 3) * 0.038;
      pushBranchNode(3, 0, trunkBend - spread3, 0.178, 0.034);
      pushBranchNode(3, 1, trunkBend + (seededUnit(bSeed, 4) - 0.5) * 0.045, 0.186, 0.036);
      if (count >= 4) {
        pushBranchNode(3, 2, trunkBend + spread3, 0.182, 0.033);
      }
      outerOffset = 0.178;
    }

    branches.push({
      familyId,
      count,
      rootAngle: rootAng,
      outerOffset,
      hue: root.profile.hue,
      saturation: root.profile.saturation,
      luminance: root.profile.luminance,
    });
  }

  return { profiles, seeds, branches };
}

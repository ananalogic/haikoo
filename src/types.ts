import type { ConceptualFamilyId } from './engine/lexicon';

export type HaikuLines = [string, string, string];

export type SemanticCategory =
  | ConceptualFamilyId
  | 'function'
  | 'fallback';

export interface WordVisualProfile {
  /** Original surface word or multi-word phrase */
  token: string;
  /** Normalized or lemmatized key */
  lemma: string;
  /** Matched conceptual family from lexicon.js (ready for future category sub-branching) */
  familyId: ConceptualFamilyId;
  category: SemanticCategory;
  /** Primary hue in degrees [0, 360) */
  hue: number;
  /** Secondary harmonic hue in degrees [0, 360) for multi-tone swirls */
  secondaryHue: number;
  /** Saturation [0, 1] */
  saturation: number;
  /** Target perceptual lightness [0, 1] */
  luminance: number;
  /** Glow / bloom intensity [0, 1] */
  bloom: number;
  /** Rotational / curl noise speed multiplier [0.25, 1.8] */
  swirlVelocity: number;
  /** Cloud presence / density weight [0.15, 1.25] */
  weight: number;
  /** Deterministic seed derived from token + position */
  seed: number;
}

export interface NebulaCloudSeed {
  id: string;
  lineIndex: number;
  tokenIndex: number;
  profile: WordVisualProfile;
  /** Clockwise polar angle along the Heptapod circle: 1 o'clock (-PI/3) -> 11 o'clock (+4PI/3) */
  angle: number;
  /** Normalized progress [0..1] along the 1-to-11 o'clock arc */
  arcProgress: number;
  /** Subtle organic radial offset from the invisible circle line */
  radialJitter: number;
  /** Outward branch tier: 0 = main circle ring, 1 = trunk, 2 = first fork, 3 = outer crown */
  branchTier?: number;
  /** Radial expansion distance beyond the main circle radius (0 for ring nodes) */
  branchRadialOffset?: number;
  /** Count of how many times this conceptual family has appeared in this poem (1, 2, 3...) */
  familyOccurrence: number;
  /** Fallback normalized viewport coords (used for legacy archive compatibility) */
  anchorX: number;
  anchorY: number;
  /** Base splash radius in viewport-height units */
  radius: number;
}

export interface LineSyllableInfo {
  count: number;
  target: number;
  isComplete: boolean;
  isOver: boolean;
}

export interface SavedHaiku {
  id: string;
  lines: HaikuLines;
  syllables: [number, number, number];
  createdAt: number;
  /** Full generative visual state so reopening faithfully recreates the bound Heptapod gradient ring */
  tokens: WordVisualProfile[];
  cloudSeeds: NebulaCloudSeed[];
  masterSeed: number;
}

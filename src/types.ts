export type HaikuLines = [string, string, string];

export type SemanticCategory =
  | 'luminance'
  | 'nocturnal'
  | 'earth'
  | 'water'
  | 'fire'
  | 'flora'
  | 'emotion'
  | 'function'
  | 'fallback';

export interface WordVisualProfile {
  /** Original surface word or multi-word phrase */
  token: string;
  /** Normalized or lemmatized key */
  lemma: string;
  category: SemanticCategory;
  /** Primary hue in degrees [0, 360) */
  hue: number;
  /** Secondary harmonic hue in degrees [0, 360) for multi-tone swirls */
  secondaryHue: number;
  /** Saturation [0, 1] */
  saturation: number;
  /** Target perceptual lightness [0, 1] — low (<0.3) paints deep dark pigments; high (>0.68) paints radiant glow */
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
  /** Normalized anchor position [0.15..0.85] */
  anchorX: number;
  anchorY: number;
  /** Base cloud radius in normalized viewport units */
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
  /** Full generative visual state so reopening faithfully recreates the poem's nebula */
  tokens: WordVisualProfile[];
  cloudSeeds: NebulaCloudSeed[];
  masterSeed: number;
}

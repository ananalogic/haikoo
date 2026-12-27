export type ConceptualFamilyId =
  | 'cosmos'
  | 'water'
  | 'light'
  | 'nature'
  | 'emotion'
  | 'stone'
  | 'air'
  | 'frost';

export interface ConceptualFamilyDef {
  id: ConceptualFamilyId;
  label: string;
  hue: number;
  secondaryHue: number;
  saturation: number;
  luminance: number;
  bloom: number;
  swirlVelocity: number;
  words: string[];
}

export interface LexiconLookupResult {
  familyId: ConceptualFamilyId;
  family: ConceptualFamilyDef;
  stem: string;
  isConnector: boolean;
  isFallback: boolean;
}

export const CONCEPTUAL_FAMILIES: Record<ConceptualFamilyId, ConceptualFamilyDef>;
export const PHRASE_FAMILIES: Record<string, ConceptualFamilyId>;
export const CONNECTOR_WORDS: Set<string>;

export function hashLexiconString(str: string): number;
export function stemLexiconWord(clean: string): string;
export function phoneticFallbackFamily(clean: string): ConceptualFamilyId;
export function lookupLexiconFamily(rawToken: string): LexiconLookupResult;

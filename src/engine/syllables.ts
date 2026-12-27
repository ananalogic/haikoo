import type { HaikuLines, LineSyllableInfo } from '../types';

export const HAIKU_TARGETS: readonly [number, number, number] = [5, 7, 5];

/**
 * Curated phonetic exception dictionary for irregular English & poetic vocabulary
 * where vowel-cluster heuristics frequently miscount.
 */
const SYLLABLE_EXCEPTIONS: Record<string, number> = {
  // Poetic & nature essentials
  haiku: 2,
  haikus: 2,
  nebula: 3,
  nebulae: 3,
  nebulas: 3,
  poem: 2,
  poems: 2,
  poet: 2,
  poetry: 3,
  quiet: 2,
  quietly: 3,
  silence: 2,
  silent: 2,
  fire: 1,
  fires: 1,
  fiery: 3,
  hour: 1,
  hours: 1,
  our: 1,
  ours: 1,
  flour: 1,
  sour: 1,
  flower: 2,
  flowers: 2,
  power: 2,
  powers: 2,
  tower: 2,
  towers: 2,
  shower: 2,
  showers: 2,
  ocean: 2,
  oceans: 2,
  heaven: 2,
  heavens: 2,
  heavenly: 3,
  evening: 2,
  evenings: 2,
  every: 2,
  everything: 3,
  everywhere: 3,
  everyone: 3,
  chaos: 2,
  chaotic: 3,
  oasis: 3,
  horizon: 3,
  horizons: 3,
  violet: 3,
  violets: 3,
  violent: 3,
  diamond: 2,
  diamonds: 2,
  rhythm: 2,
  rhythms: 2,
  chasm: 2,
  prism: 2,
  island: 2,
  islands: 2,
  aisle: 1,
  aisles: 1,
  isle: 1,
  isles: 1,
  subtle: 2,
  subtly: 2,
  breath: 1,
  breathe: 1,
  breathes: 1,
  breathed: 1,
  breathing: 2,
  wreath: 1,
  clothes: 1,
  clothed: 1,
  echo: 2,
  echoes: 2,
  echoed: 2,
  echoing: 3,
  halo: 2,
  haloes: 2,
  halos: 2,
  hero: 2,
  heroes: 2,
  zero: 2,
  shadows: 2,
  shadow: 2,
  meadow: 2,
  meadows: 2,
  window: 2,
  windows: 2,
  willow: 2,
  willows: 2,
  hollow: 2,
  swallow: 2,
  sorrow: 2,
  tomorrow: 3,
  aurora: 3,
  ethereal: 4,
  celestial: 4,
  ephemeral: 4,
  luminescent: 4,
  iridescent: 4,
  constellation: 4,
  constellations: 4,
  dandelion: 4,
  chrysanthemum: 4,
  wandering: 3,
  flickering: 3,
  shimmering: 3,
  whispering: 3,
  glistening: 3,
  listening: 3,
  awakening: 4,
  memory: 3,
  memories: 3,
  mystery: 3,
  mysteries: 3,
  history: 3,
  victory: 3,
  ivory: 3,
  reverie: 3,
  melody: 3,
  melodies: 3,
  harmony: 3,
  symphony: 3,
  infinite: 3,
  infinity: 4,

  // Hiatus & vowel-pair irregulars
  real: 1,
  really: 2,
  reality: 4,
  create: 2,
  creates: 2,
  created: 3,
  creating: 3,
  creation: 3,
  creature: 2,
  creatures: 2,
  idea: 3,
  ideas: 3,
  ideal: 3,
  area: 3,
  areas: 3,
  aerial: 3,
  meteor: 3,
  meteors: 3,
  neon: 2,
  aeon: 2,
  eon: 2,
  eons: 2,
  lion: 2,
  lions: 2,
  giant: 2,
  giants: 2,
  client: 2,
  science: 2,
  triumph: 2,
  diary: 3,
  dial: 2,
  trial: 2,
  vial: 2,
  denial: 3,
  royal: 2,
  loyal: 2,
  voyage: 2,
  ruin: 2,
  ruins: 2,
  ruined: 2,
  fluid: 2,
  fluent: 2,
  cruel: 2,
  fuel: 2,
  jewel: 2,
  jewels: 2,
  duel: 2,
  dual: 2,
  ritual: 3,
  usual: 3,
  usually: 4,
  visual: 3,
  gradual: 3,
  mutual: 3,
  annual: 3,
  spirit: 2,
  spirits: 2,
  spiritual: 4,
  being: 2,
  seeing: 2,
  fleeing: 2,
  freeing: 2,
  going: 2,
  doing: 2,
  dying: 2,
  lying: 2,
  flying: 2,
  crying: 2,
  trying: 2,
  skies: 1,
  flies: 1,
  cries: 1,
  dies: 1,
  lies: 1,
  ties: 1,
  pies: 1,
  eyes: 1,
  eye: 1,
  bye: 1,
  dye: 1,
  rye: 1,

  // Common irregular everyday words
  the: 1,
  a: 1,
  an: 1,
  are: 1,
  were: 1,
  where: 1,
  there: 1,
  here: 1,
  one: 1,
  once: 1,
  done: 1,
  none: 1,
  gone: 1,
  some: 1,
  come: 1,
  comes: 1,
  love: 1,
  loves: 1,
  loved: 1,
  dove: 1,
  doves: 1,
  above: 2,
  glove: 1,
  move: 1,
  moves: 1,
  moved: 1,
  prove: 1,
  give: 1,
  gives: 1,
  live: 1,
  lives: 1,
  lived: 1,
  alive: 2,
  have: 1,
  has: 1,
  had: 1,
  make: 1,
  makes: 1,
  made: 1,
  take: 1,
  takes: 1,
  wake: 1,
  wakes: 1,
  shines: 1,
  shine: 1,
  shone: 1,
  stars: 1,
  star: 1,
  leaves: 1,
  leaf: 1,
  stones: 1,
  stone: 1,
  waves: 1,
  wave: 1,
  flames: 1,
  flame: 1,
  trees: 1,
  tree: 1,
  breeze: 1,
  breezes: 2,
  freeze: 1,
  freezes: 2,
  change: 1,
  changes: 2,
  strange: 1,
  orange: 2,
  purple: 2,
  circle: 2,
  circles: 2,
  sparkle: 2,
  sparkles: 2,
  sparkled: 2,
  gentle: 2,
  gently: 2,
  little: 2,
  simple: 2,
  ripple: 2,
  ripples: 2,
  rippled: 2,
  cradle: 2,
  cradles: 2,
  cradled: 2,
  candle: 2,
  candles: 2,
  needle: 2,
  needles: 2,
  people: 2,
  water: 2,
  waters: 2,
  firefly: 3,
  fireflies: 3,
  butterfly: 3,
  butterflies: 3,
  dragonfly: 3,
  dragonflies: 3,
  moonlight: 2,
  starlight: 2,
  sunlight: 2,
  twilight: 2,
  midnight: 2,
  daylight: 2,
  nightfall: 2,
  rainfall: 2,
  snowfall: 2,
  waterfall: 3,
  evergreen: 3,
  alone: 2,
  lonely: 2,
  only: 2,
  truly: 2,
  wholly: 2,
  holy: 2,
  sure: 1,
  surely: 2,
  pure: 1,
  purely: 2,
  world: 1,
  worlds: 1,
  earth: 1,
  heart: 1,
  hearts: 1,
  soul: 1,
  souls: 1,
  though: 1,
  through: 1,
  thought: 1,
  thoughts: 1,
  enough: 2,
  laugh: 1,
  laughed: 1,
  cough: 1,
  ached: 1,
  aches: 1,
  ache: 1,
  winged: 1,
  blessed: 1,
  cursed: 1,
  naked: 2,
  sacred: 2,
  wicked: 2,
  jagged: 2,
  rugged: 2,
  beloved: 3,
  business: 2,
  wednesday: 2,
  chocolate: 2,
  camera: 3,
  different: 2,
  separate: 3,
  favorite: 2,
  beautiful: 3,
  beauty: 2,

  // Contractions (normalized with apostrophe retained)
  "don't": 1,
  "can't": 1,
  "won't": 1,
  "shan't": 1,
  "aren't": 1,
  "weren't": 1,
  "isn't": 2,
  "wasn't": 2,
  "doesn't": 2,
  "didn't": 2,
  "hasn't": 2,
  "haven't": 2,
  "hadn't": 2,
  "couldn't": 2,
  "wouldn't": 2,
  "shouldn't": 2,
  "mustn't": 2,
  "i'm": 1,
  "i've": 1,
  "i'll": 1,
  "i'd": 1,
  "you're": 1,
  "you've": 1,
  "you'll": 1,
  "you'd": 1,
  "we're": 1,
  "we've": 1,
  "we'll": 1,
  "we'd": 1,
  "they're": 1,
  "they've": 1,
  "they'll": 1,
  "they'd": 1,
  "it's": 1,
  "that's": 1,
  "what's": 1,
  "who's": 1,
  "where's": 1,
  "there's": 1,
  "here's": 1,
  "let's": 1,
  "he's": 1,
  "she's": 1,
  "o'er": 1,
  "ne'er": 1,
  "e'er": 1,
  "'tis": 1,
  "'twas": 1,
};

const DIGIT_SYLLABLES: Record<string, number> = {
  '0': 2, // zero
  '1': 1, // one
  '2': 1, // two
  '3': 1, // three
  '4': 1, // four
  '5': 1, // five
  '6': 1, // six
  '7': 2, // seven
  '8': 1, // eight
  '9': 1, // nine
  '10': 1,
  '11': 3,
  '12': 1,
  '13': 2,
  '14': 2,
  '15': 2,
  '16': 2,
  '17': 3,
  '18': 2,
  '19': 2,
  '20': 2,
  '30': 2,
  '40': 2,
  '50': 2,
  '60': 2,
  '70': 3,
  '80': 2,
  '90': 2,
  '100': 2,
};

function countNumericSyllables(numStr: string): number {
  if (DIGIT_SYLLABLES[numStr] !== undefined) {
    return DIGIT_SYLLABLES[numStr];
  }
  const n = parseInt(numStr, 10);
  if (!Number.isNaN(n) && n > 20 && n < 100) {
    const tens = String(Math.floor(n / 10) * 10);
    const ones = String(n % 10);
    return (DIGIT_SYLLABLES[tens] ?? 2) + (ones !== '0' ? (DIGIT_SYLLABLES[ones] ?? 1) : 0);
  }
  // Fallback: sum digit pronunciation
  let sum = 0;
  for (const ch of numStr) {
    sum += DIGIT_SYLLABLES[ch] ?? 1;
  }
  return Math.max(1, sum);
}

/**
 * Counts syllables for a single normalized English word token.
 */
export function countWordSyllables(rawWord: string): number {
  const trimmed = rawWord
    .toLowerCase()
    .replace(/[\u2018\u2019`]/g, "'")
    .replace(/^[^a-z0-9']+|[^a-z0-9']+$/g, '');

  if (!trimmed) return 0;

  // Pure number token
  if (/^\d+$/.test(trimmed)) {
    return countNumericSyllables(trimmed);
  }

  // Exact exception dictionary hit (including contractions)
  if (SYLLABLE_EXCEPTIONS[trimmed] !== undefined) {
    return SYLLABLE_EXCEPTIONS[trimmed];
  }

  // Handle English possessive `'s` accurately (e.g. "night's" -> 1, "rose's" -> 2)
  if (trimmed.endsWith("'s") && trimmed.length > 2) {
    const stem = trimmed.slice(0, -2);
    const baseCount = countWordSyllables(stem);
    const addsSyllable = /(s|z|x|ch|sh|ce|ge|se|ze)$/.test(stem);
    return Math.max(1, baseCount + (addsSyllable ? 1 : 0));
  }

  // Strip remaining internal apostrophes
  const word = trimmed.replace(/'/g, '');
  if (!word) return 0;

  if (SYLLABLE_EXCEPTIONS[word] !== undefined) {
    return SYLLABLE_EXCEPTIONS[word];
  }

  if (word.length <= 3) {
    // 1-3 letter words are almost universally 1 syllable unless hiatus like "via", "duo", "ego", "era", "icy"
    if (/^(via|duo|ego|era|icy|ion|eon|ova|ahu)$/.test(word)) {
      return 2;
    }
    return 1;
  }

  // Phonological vowel-cluster heuristic
  // Treat leading 'y' before a vowel as a consonant (e.g., "year", "yellow", "youth", "beyond")
  let phonetic = word.replace(/^y([aeiou])/, 'c$1');
  phonetic = phonetic.replace(/([aeiou])y([aeiou])/g, '$1c$2');
  // 'qu' acts as single consonant cluster ('queen' -> 'qeen', 'quiet' is in dictionary)
  phonetic = phonetic.replace(/qu/g, 'qw');

  const vowelGroups = phonetic.match(/[aeiouy]+/g);
  if (!vowelGroups) return 1;

  let count = vowelGroups.length;

  // 1. Silent trailing '-e' (excluding syllabic consonant + 'le' like "gentle", "sparkle", "cradle")
  if (
    phonetic.endsWith('e') &&
    !phonetic.endsWith('ee') &&
    !phonetic.endsWith('oe') &&
    !phonetic.endsWith('ie') &&
    !phonetic.endsWith('ye')
  ) {
    const isSyllabicLe = /[^aeiouy]le$/.test(phonetic);
    if (!isSyllabicLe) {
      count -= 1;
    }
  }

  // 2. Silent '-es' plural/verb ending when not following a vowel, sibilant, or syllabic '-le'
  if (
    /[^aeiouysxz]es$/.test(phonetic) &&
    !/(ch|sh|ce|ge|se|ze)s$/.test(phonetic) &&
    !/[^aeiouyl]les$/.test(phonetic)
  ) {
    count -= 1;
  }

  // 3. Silent '-ed' past-tense ending when not preceded by 't', 'd', or syllabic consonant + 'l'
  if (
    /[^aeiouytd]ed$/.test(phonetic) &&
    !/[^aeiouyl]led$/.test(phonetic)
  ) {
    count -= 1;
  }

  // 4. Silent internal '-e-' before common suffixes (-ely, -eful, -eless, -ement, -eness)
  if (
    /[^aeiouy]e(ly|ful|less|ment|ness)$/.test(phonetic) &&
    !/[^aeiouyl]le(ly|ful|less|ment|ness)$/.test(phonetic)
  ) {
    count -= 1;
  }

  // 5. Hiatus vowel pairs that belong to two distinct syllables (merged into one [aeiouy]+ cluster)
  // Careful with common diphthongs: 'oi' (coin, voice, void, soil) and 'oa' (road, boat) are 1 syllable.
  let hiatusBonus = 0;

  // i + a/o/u when not after t/s/c/g/x (radiant, atrium, violet, pioneer)
  const iaMatches = phonetic.match(/(?<![tscgx])i[aou]/g);
  if (iaMatches) hiatusBonus += iaMatches.length;

  // -iet, -ier (quiet,rier, happier, earlier)
  if (/[^aeiou]ie(r|st|t)$/.test(phonetic)) hiatusBonus += 1;

  // u + a/o after consonant (actual, ritual, duo) - note qu became qw
  const uaMatches = phonetic.match(/(?<!q)(?<!g)u[ao]/g);
  if (uaMatches) hiatusBonus += uaMatches.length;

  // vowel + 'ing' (flowing, glowing, crying, echoing, seeing)
  if (/[aeiouy]ing$/.test(phonetic)) hiatusBonus += 1;

  // e + o (neon, meteor, geometry)
  if (/eo/.test(phonetic) && !/geon|cheon/.test(phonetic)) hiatusBonus += 1;

  // 'mc' prefix (e.g., McCartney) or syllabic '-ism' (where 'm' forms its own syllable without vowel!)
  if (/ism$/.test(phonetic)) hiatusBonus += 1;

  count += hiatusBonus;

  return Math.max(1, count);
}

/**
 * Counts total syllables in a line of text.
 */
export function countLineSyllables(line: string): number {
  if (!line || !line.trim()) return 0;

  // Split on whitespace, slashes, em-dashes, and hyphens so compound words sum cleanly
  const rawTokens = line
    .trim()
    .split(/[\s/\-\u2013\u2014]+/)
    .filter(Boolean);

  let total = 0;
  for (const token of rawTokens) {
    total += countWordSyllables(token);
  }
  return total;
}

/**
 * Evaluates all 3 haiku lines against standard 5-7-5 targets.
 */
export function evaluateHaikuSyllables(lines: HaikuLines): [
  LineSyllableInfo,
  LineSyllableInfo,
  LineSyllableInfo,
] {
  return [0, 1, 2].map((idx) => {
    const count = countLineSyllables(lines[idx]);
    const target = HAIKU_TARGETS[idx];
    return {
      count,
      target,
      isComplete: count === target,
      isOver: count > target,
    };
  }) as [LineSyllableInfo, LineSyllableInfo, LineSyllableInfo];
}

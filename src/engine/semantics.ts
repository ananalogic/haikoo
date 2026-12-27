import type {
  HaikuLines,
  NebulaCloudSeed,
  SemanticCategory,
  WordVisualProfile,
} from '../types';

interface LexiconEntry {
  category: SemanticCategory;
  hue: number;
  secondaryHue: number;
  saturation: number;
  luminance: number;
  bloom: number;
  swirlVelocity: number;
  weight?: number;
}

/**
 * Deterministic 32-bit FNV-1a string hash.
 */
export function hashString(input: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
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
 * Lightweight offline English stemmer / lemmatizer for matching word variants
 * (e.g. "shines" -> "shine", "stars" -> "star", "glowing" -> "glow", "skies" -> "sky", "leaves" -> "leaf").
 */
const IRREGULAR_LEMMAS: Record<string, string> = {
  shines: 'shine',
  shone: 'shine',
  shining: 'shine',
  skies: 'sky',
  leaves: 'leaf',
  wolves: 'wolf',
  lives: 'life',
  knives: 'knife',
  selves: 'self',
  echoes: 'echo',
  haloes: 'halo',
  heroes: 'hero',
  ashes: 'ash',
  flashes: 'flash',
  branches: 'branch',
  breezes: 'breeze',
  freezes: 'freeze',
  froze: 'freeze',
  frozen: 'freeze',
  fallen: 'fall',
  fell: 'fall',
  risen: 'rise',
  rose: 'rose', // keep floral "rose" distinct!
  woke: 'wake',
  woken: 'wake',
  broken: 'break',
  broke: 'break',
  spoken: 'speak',
  spoke: 'speak',
  woven: 'weave',
  wove: 'weave',
  sang: 'sing',
  sung: 'sing',
  blew: 'blow',
  blown: 'blow',
  grew: 'grow',
  grown: 'grow',
  flew: 'fly',
  flown: 'fly',
  flies: 'fly',
  cries: 'cry',
  dies: 'die',
  dying: 'die',
  lying: 'lie',
  golden: 'gold',
  wooden: 'wood',
  silken: 'silk',
  earthen: 'earth',
  molten: 'melt',
  starry: 'star',
  sunny: 'sun',
  cloudy: 'cloud',
  misty: 'mist',
  foggy: 'fog',
  rainy: 'rain',
  windy: 'wind',
  snowy: 'snow',
  icy: 'ice',
  fiery: 'fire',
  shadowy: 'shadow',
  gloomy: 'gloom',
  dreamy: 'dream',
  sleepy: 'sleep',
  peaceful: 'peace',
  joyful: 'joy',
  sorrowful: 'sorrow',
  mournful: 'mourn',
  hopeful: 'hope',
  endless: 'infinite',
  timeless: 'eternal',
  weightless: 'float',
  darkness: 'dark',
  brightness: 'bright',
  stillness: 'still',
  softly: 'soft',
  gently: 'gentle',
  quietly: 'quiet',
  silently: 'silence',
  deeply: 'deep',
  slowly: 'slow',
  brightly: 'bright',
};

export function lemmatizeWord(word: string, lexiconCheck: (w: string) => boolean): string {
  const clean = word.toLowerCase().replace(/^[^a-z]+|[^a-z]+$/g, '');
  if (!clean) return '';
  if (lexiconCheck(clean)) return clean;
  if (IRREGULAR_LEMMAS[clean]) {
    const mapped = IRREGULAR_LEMMAS[clean];
    if (lexiconCheck(mapped)) return mapped;
  }

  const candidates: string[] = [];

  // -ies -> -y (skies -> sky, memories -> memory, berries -> berry)
  if (clean.endsWith('ies') && clean.length > 4) {
    candidates.push(clean.slice(0, -3) + 'y');
  }
  // -ves -> -f / -fe (leaves -> leaf, waves -> wave)
  if (clean.endsWith('ves') && clean.length > 4) {
    candidates.push(clean.slice(0, -3) + 'f');
    candidates.push(clean.slice(0, -3) + 'fe');
    candidates.push(clean.slice(0, -1)); // waves -> wave
  }
  // -ing -> base, base + e, undoubled consonant (glowing -> glow, shining -> shine, running -> run)
  if (clean.endsWith('ing') && clean.length > 4) {
    const base = clean.slice(0, -3);
    candidates.push(base);
    candidates.push(base + 'e');
    if (base.length > 2 && base[base.length - 1] === base[base.length - 2]) {
      candidates.push(base.slice(0, -1));
    }
  }
  // -ed -> base, base + e, -ied -> -y, undoubled consonant
  if (clean.endsWith('ied') && clean.length > 4) {
    candidates.push(clean.slice(0, -3) + 'y');
  } else if (clean.endsWith('ed') && clean.length > 3) {
    const base = clean.slice(0, -2);
    candidates.push(base);
    candidates.push(clean.slice(0, -1)); // faded -> fade
    candidates.push(base + 'e');
    if (base.length > 2 && base[base.length - 1] === base[base.length - 2]) {
      candidates.push(base.slice(0, -1));
    }
  }
  // -es / -s plurals & 3rd-person singular
  if (clean.endsWith('es') && clean.length > 3) {
    candidates.push(clean.slice(0, -1)); // shines -> shine, stones -> stone
    candidates.push(clean.slice(0, -2)); // wishes -> wish, echoes -> echo
  }
  if (clean.endsWith('s') && !clean.endsWith('ss') && clean.length > 3) {
    candidates.push(clean.slice(0, -1)); // stars -> star, clouds -> cloud
  }
  // -ly, -ness, -er, -est, -ful
  for (const suffix of ['ness', 'less', 'ful', 'est', 'ly', 'er']) {
    if (clean.endsWith(suffix) && clean.length > suffix.length + 2) {
      const base = clean.slice(0, -suffix.length);
      candidates.push(base);
      candidates.push(base + 'e');
      if (base.endsWith('i')) candidates.push(base.slice(0, -1) + 'y');
    }
  }

  for (const cand of candidates) {
    if (lexiconCheck(cand)) return cand;
    if (IRREGULAR_LEMMAS[cand] && lexiconCheck(IRREGULAR_LEMMAS[cand])) {
      return IRREGULAR_LEMMAS[cand];
    }
  }

  return candidates[0] ?? clean;
}

/**
 * Multi-word poetic phrases matched greedily before single-word tokenization.
 */
const PHRASE_LEXICON: Record<string, LexiconEntry> = {
  'night sky': {
    category: 'nocturnal',
    hue: 234,
    secondaryHue: 268,
    saturation: 0.78,
    luminance: 0.13,
    bloom: 0.25,
    swirlVelocity: 0.52,
    weight: 1.24,
  },
  'midnight sky': {
    category: 'nocturnal',
    hue: 238,
    secondaryHue: 274,
    saturation: 0.82,
    luminance: 0.11,
    bloom: 0.22,
    swirlVelocity: 0.46,
    weight: 1.25,
  },
  'black hole': {
    category: 'nocturnal',
    hue: 256,
    secondaryHue: 222,
    saturation: 0.65,
    luminance: 0.08,
    bloom: 0.18,
    swirlVelocity: 1.35,
    weight: 1.25,
  },
  'deep sea': {
    category: 'water',
    hue: 208,
    secondaryHue: 186,
    saturation: 0.82,
    luminance: 0.19,
    bloom: 0.35,
    swirlVelocity: 0.55,
    weight: 1.18,
  },
  'shooting star': {
    category: 'luminance',
    hue: 46,
    secondaryHue: 192,
    saturation: 0.94,
    luminance: 0.85,
    bloom: 1.0,
    swirlVelocity: 1.45,
    weight: 1.2,
  },
  'falling star': {
    category: 'luminance',
    hue: 44,
    secondaryHue: 196,
    saturation: 0.92,
    luminance: 0.84,
    bloom: 0.98,
    swirlVelocity: 1.35,
    weight: 1.2,
  },
  'morning star': {
    category: 'luminance',
    hue: 48,
    secondaryHue: 188,
    saturation: 0.88,
    luminance: 0.82,
    bloom: 0.95,
    swirlVelocity: 0.92,
    weight: 1.15,
  },
  'golden hour': {
    category: 'luminance',
    hue: 36,
    secondaryHue: 18,
    saturation: 0.92,
    luminance: 0.72,
    bloom: 0.88,
    swirlVelocity: 0.68,
    weight: 1.2,
  },
  'pale moon': {
    category: 'luminance',
    hue: 204,
    secondaryHue: 52,
    saturation: 0.42,
    luminance: 0.82,
    bloom: 0.82,
    swirlVelocity: 0.48,
    weight: 1.12,
  },
  'new moon': {
    category: 'nocturnal',
    hue: 242,
    secondaryHue: 215,
    saturation: 0.58,
    luminance: 0.16,
    bloom: 0.25,
    swirlVelocity: 0.45,
    weight: 1.14,
  },
  'full moon': {
    category: 'luminance',
    hue: 48,
    secondaryHue: 206,
    saturation: 0.54,
    luminance: 0.84,
    bloom: 0.92,
    swirlVelocity: 0.55,
    weight: 1.18,
  },
  'blood moon': {
    category: 'fire',
    hue: 8,
    secondaryHue: 342,
    saturation: 0.86,
    luminance: 0.36,
    bloom: 0.68,
    swirlVelocity: 0.62,
    weight: 1.2,
  },
  'cherry blossom': {
    category: 'flora',
    hue: 342,
    secondaryHue: 318,
    saturation: 0.72,
    luminance: 0.76,
    bloom: 0.72,
    swirlVelocity: 0.78,
    weight: 1.18,
  },
  'cherry blossoms': {
    category: 'flora',
    hue: 342,
    secondaryHue: 318,
    saturation: 0.74,
    luminance: 0.76,
    bloom: 0.74,
    swirlVelocity: 0.82,
    weight: 1.2,
  },
  'morning dew': {
    category: 'water',
    hue: 176,
    secondaryHue: 198,
    saturation: 0.66,
    luminance: 0.76,
    bloom: 0.75,
    swirlVelocity: 0.58,
    weight: 1.1,
  },
  'silver mist': {
    category: 'water',
    hue: 204,
    secondaryHue: 226,
    saturation: 0.32,
    luminance: 0.72,
    bloom: 0.55,
    swirlVelocity: 0.52,
    weight: 1.08,
  },
  'cold wind': {
    category: 'water',
    hue: 198,
    secondaryHue: 218,
    saturation: 0.52,
    luminance: 0.64,
    bloom: 0.45,
    swirlVelocity: 1.32,
    weight: 1.08,
  },
  'wild fire': {
    category: 'fire',
    hue: 16,
    secondaryHue: 42,
    saturation: 0.95,
    luminance: 0.58,
    bloom: 0.92,
    swirlVelocity: 1.42,
    weight: 1.22,
  },
  'milky way': {
    category: 'luminance',
    hue: 258,
    secondaryHue: 192,
    saturation: 0.68,
    luminance: 0.68,
    bloom: 0.92,
    swirlVelocity: 0.74,
    weight: 1.22,
  },
  'northern lights': {
    category: 'luminance',
    hue: 162,
    secondaryHue: 282,
    saturation: 0.88,
    luminance: 0.66,
    bloom: 0.94,
    swirlVelocity: 1.05,
    weight: 1.24,
  },
};

/**
 * Helper to build compact thematic groups into the master single-word lexicon.
 */
function buildWordLexicon(): Record<string, LexiconEntry> {
  const map: Record<string, LexiconEntry> = {};

  const register = (words: string[], base: LexiconEntry, jitter = 10) => {
    for (const w of words) {
      const h = hashString(w);
      const dH1 = (seededUnit(h, 1) - 0.5) * jitter * 2;
      const dH2 = (seededUnit(h, 2) - 0.5) * jitter * 2;
      const dL = (seededUnit(h, 3) - 0.5) * 0.05;
      map[w] = {
        ...base,
        hue: (base.hue + dH1 + 360) % 360,
        secondaryHue: (base.secondaryHue + dH2 + 360) % 360,
        luminance: Math.max(0.06, Math.min(0.92, base.luminance + dL)),
      };
    }
  };

  // 1. LUMINANCE & CELESTIAL (Radiant golds, starlight cyans, warm glows)
  register(
    [
      'light',
      'shine',
      'gold',
      'sun',
      'sunlight',
      'sunbeam',
      'sunrise',
      'dawn',
      'daybreak',
      'radiant',
      'radiance',
      'glow',
      'gleam',
      'glimmer',
      'glisten',
      'bright',
      'brilliant',
      'halo',
      'beam',
      'ray',
      'amber',
      'lantern',
      'candle',
      'lamp',
      'illuminated',
      'luminous',
      'luster',
      'crown',
      'noon',
      'day',
      'daylight',
    ],
    {
      category: 'luminance',
      hue: 43,
      secondaryHue: 28,
      saturation: 0.92,
      luminance: 0.77,
      bloom: 0.94,
      swirlVelocity: 0.95,
      weight: 1.08,
    },
    8,
  );

  // Starlight & cosmic cyan-gold celestial
  register(
    [
      'star',
      'starlight',
      'constellation',
      'cosmos',
      'cosmic',
      'comet',
      'meteor',
      'nebula',
      'galaxy',
      'astral',
      'celestial',
      'sparkle',
      'shimmer',
      'twinkle',
      'diamond',
      'crystal',
      'prism',
      'aurora',
      'silver',
      'moonlight',
      'moonbeam',
      'ethereal',
      'heaven',
      'angel',
      'miracle',
    ],
    {
      category: 'luminance',
      hue: 190,
      secondaryHue: 47,
      saturation: 0.88,
      luminance: 0.81,
      bloom: 0.98,
      swirlVelocity: 1.08,
      weight: 1.12,
    },
    10,
  );

  // 2. SHADOW & NOCTURNAL (Deep indigos, obsidian, midnight violet)
  register(
    [
      'night',
      'dark',
      'midnight',
      'void',
      'shadow',
      'obsidian',
      'abyss',
      'eclipse',
      'pitch',
      'black',
      'ink',
      'raven',
      'crow',
      'coal',
      'cinder',
      'cave',
      'cavern',
      'crypt',
      'blind',
      'oblivion',
      'nothing',
      'nothingness',
      'empty',
      'hollow',
      'chasm',
      'depth',
      'deep',
    ],
    {
      category: 'nocturnal',
      hue: 235,
      secondaryHue: 266,
      saturation: 0.74,
      luminance: 0.14,
      bloom: 0.2,
      swirlVelocity: 0.5,
      weight: 1.16,
    },
    9,
  );

  // Twilight, Dusk & Lunar Nocturnal (Midnight violet, indigo-plum)
  register(
    [
      'dusk',
      'twilight',
      'evening',
      'nightfall',
      'moon',
      'crescent',
      'lunar',
      'slumber',
      'sleep',
      'nocturne',
      'velvet',
      'indigo',
      'umbrage',
      'shade',
      'gloom',
      'mystery',
      'secret',
      'hidden',
      'hush',
      'veil',
      'shroud',
    ],
    {
      category: 'nocturnal',
      hue: 262,
      secondaryHue: 228,
      saturation: 0.68,
      luminance: 0.21,
      bloom: 0.32,
      swirlVelocity: 0.56,
      weight: 1.08,
    },
    10,
  );

  // 3. NATURE & EARTH (Sage, emerald moss, raw umber, terracotta)
  register(
    [
      'forest',
      'moss',
      'pine',
      'fern',
      'leaf',
      'tree',
      'woods',
      'grove',
      'canopy',
      'meadow',
      'grass',
      'reed',
      'bamboo',
      'willow',
      'ivy',
      'vine',
      'herb',
      'sage',
      'jade',
      'emerald',
      'green',
      'evergreen',
      'sprout',
      'seed',
      'garden',
      'field',
      'valley',
      'hill',
    ],
    {
      category: 'earth',
      hue: 144,
      secondaryHue: 112,
      saturation: 0.58,
      luminance: 0.41,
      bloom: 0.35,
      swirlVelocity: 0.54,
      weight: 1.02,
    },
    12,
  );

  // Stone, Terracotta, Soil, Autumn Earth
  register(
    [
      'stone',
      'earth',
      'rock',
      'mountain',
      'cliff',
      'canyon',
      'clay',
      'terracotta',
      'soil',
      'mud',
      'root',
      'bark',
      'wood',
      'branch',
      'twig',
      'trunk',
      'sand',
      'desert',
      'dune',
      'dust',
      'rust',
      'autumn',
      'harvest',
      'bronze',
      'copper',
      'ochre',
      'umber',
      'path',
      'road',
      'ground',
    ],
    {
      category: 'earth',
      hue: 24,
      secondaryHue: 38,
      saturation: 0.62,
      luminance: 0.42,
      bloom: 0.3,
      swirlVelocity: 0.45,
      weight: 1.02,
    },
    10,
  );

  // 4. WATER & AIR (Cerulean, seafoam teal, glacier mist, sky azure)
  register(
    [
      'water',
      'ocean',
      'sea',
      'river',
      'stream',
      'brook',
      'creek',
      'lake',
      'pond',
      'pool',
      'wave',
      'tide',
      'current',
      'ripple',
      'rain',
      'rainfall',
      'raindrop',
      'drop',
      'drip',
      'shower',
      'storm',
      'tempest',
      'flood',
      'waterfall',
      'cascade',
      'lagoon',
      'coral',
      'blue',
      'azure',
      'teal',
      'cyan',
      'aqua',
      'island',
      'shore',
      'coast',
      'harbor',
      'drift',
      'float',
      'swim',
      'dive',
      'flow',
    ],
    {
      category: 'water',
      hue: 198,
      secondaryHue: 174,
      saturation: 0.76,
      luminance: 0.52,
      bloom: 0.55,
      swirlVelocity: 0.88,
      weight: 1.04,
    },
    12,
  );

  // Air, Sky, Mist, Frost, Snow
  register(
    [
      'sky',
      'air',
      'wind',
      'breeze',
      'gust',
      'gale',
      'breath',
      'breathe',
      'sigh',
      'cloud',
      'mist',
      'fog',
      'haze',
      'vapor',
      'dew',
      'frost',
      'ice',
      'snow',
      'snowfall',
      'snowflake',
      'winter',
      'glacier',
      'cold',
      'chill',
      'crisp',
      'pale',
      'feather',
      'wing',
      'bird',
      'swallow',
      'crane',
      'heron',
      'gull',
      'fly',
      'soar',
      'horizon',
    ],
    {
      category: 'water',
      hue: 206,
      secondaryHue: 186,
      saturation: 0.52,
      luminance: 0.68,
      bloom: 0.62,
      swirlVelocity: 0.96,
      weight: 0.98,
    },
    10,
  );

  // 5. FIRE & WARMTH (Vermilion, molten coral, ember rose, sunset)
  register(
    [
      'fire',
      'flame',
      'ember',
      'spark',
      'burn',
      'blaze',
      'inferno',
      'ash',
      'smoke',
      'hearth',
      'forge',
      'molten',
      'lava',
      'volcano',
      'heat',
      'warm',
      'warmth',
      'summer',
      'sunset',
      'sundown',
      'crimson',
      'scarlet',
      'vermilion',
      'red',
      'ruby',
      'blood',
      'pulse',
      'fever',
      'passion',
      'fierce',
      'wild',
      'lightning',
      'thunder',
    ],
    {
      category: 'fire',
      hue: 14,
      secondaryHue: 38,
      saturation: 0.9,
      luminance: 0.54,
      bloom: 0.85,
      swirlVelocity: 1.25,
      weight: 1.12,
    },
    10,
  );

  // 6. FLORA & BLOSSOM (Sakura blush, orchid magenta, violet-plum)
  register(
    [
      'flower',
      'blossom',
      'petal',
      'bloom',
      'rose',
      'cherry',
      'sakura',
      'lotus',
      'lily',
      'orchid',
      'iris',
      'violet',
      'lavender',
      'lilac',
      'plum',
      'peony',
      'poppy',
      'jasmine',
      'magnolia',
      'nectar',
      'pollen',
      'fragrance',
      'scent',
      'perfume',
      'spring',
      'butterfly',
      'firefly',
      'pink',
      'blush',
      'magenta',
      'purple',
      'sweet',
      'tender',
    ],
    {
      category: 'flora',
      hue: 332,
      secondaryHue: 292,
      saturation: 0.72,
      luminance: 0.66,
      bloom: 0.68,
      swirlVelocity: 0.78,
      weight: 1.05,
    },
    14,
  );

  // 7. EMOTION, TIME & ABSTRACT (Amethyst, opal mauve, wistful ultramarine)
  register(
    [
      'dream',
      'memory',
      'silence',
      'quiet',
      'still',
      'calm',
      'peace',
      'serene',
      'gentle',
      'soft',
      'whisper',
      'echo',
      'ghost',
      'spirit',
      'soul',
      'mind',
      'thought',
      'time',
      'moment',
      'eternal',
      'infinite',
      'forever',
      'ancient',
      'old',
      'young',
      'new',
      'fade',
      'vanish',
      'dissolve',
      'drift',
      'wander',
      'wait',
      'alone',
      'lonely',
      'solitude',
      'sorrow',
      'grief',
      'tear',
      'cry',
      'mourn',
      'ache',
      'longing',
      'yearn',
      'wish',
      'hope',
      'love',
      'heart',
      'joy',
      'laugh',
      'smile',
      'grace',
      'beauty',
      'poem',
      'haiku',
      'verse',
      'song',
      'melody',
      'rhythm',
    ],
    {
      category: 'emotion',
      hue: 278,
      secondaryHue: 214,
      saturation: 0.58,
      luminance: 0.56,
      bloom: 0.58,
      swirlVelocity: 0.64,
      weight: 0.98,
    },
    18,
  );

  return map;
}

const WORD_LEXICON = buildWordLexicon();

const FUNCTION_WORDS = new Set([
  'the',
  'a',
  'an',
  'of',
  'in',
  'on',
  'at',
  'to',
  'for',
  'with',
  'by',
  'from',
  'into',
  'onto',
  'upon',
  'over',
  'under',
  'through',
  'across',
  'between',
  'among',
  'within',
  'without',
  'and',
  'or',
  'but',
  'nor',
  'so',
  'yet',
  'as',
  'if',
  'than',
  'that',
  'this',
  'these',
  'those',
  'it',
  'its',
  'is',
  'am',
  'are',
  'was',
  'were',
  'be',
  'been',
  'has',
  'have',
  'had',
  'do',
  'does',
  'did',
  'will',
  'would',
  'shall',
  'should',
  'can',
  'could',
  'may',
  'might',
  'must',
  'i',
  'me',
  'my',
  'mine',
  'you',
  'your',
  'we',
  'us',
  'our',
  'they',
  'them',
  'their',
  'he',
  'him',
  'his',
  'she',
  'her',
  'who',
  'whom',
  'whose',
  'which',
  'what',
  'where',
  'when',
  'why',
  'how',
  'no',
  'not',
]);

/**
 * Tier 2 — Deterministic Phonosemantic + Hash Fallback
 * Analyzes vowel openness, sonorant/liquid smoothness, and plosive/sibilant energy
 * so any arbitrary English word maps to an evocative, harmonious nebula tone.
 */
function computeFallbackProfile(word: string, seed: number): LexiconEntry {
  const lower = word.toLowerCase();
  const len = Math.max(1, lower.length);

  // Phonosemantic character weights
  let brightFront = 0; // i, e, y -> brighter, cooler/crisper
  let deepBack = 0; // o, u, w -> deeper, warmer/nocturnal
  let openWarm = 0; // a, r -> open warm tones
  let sharpKinetic = 0; // k, t, p, x, z, s, v -> higher swirl & bloom
  let softSonorant = 0; // m, n, l, h -> smooth laminar drift

  for (const ch of lower) {
    if ('iey'.includes(ch)) brightFront += 1;
    else if ('ouw'.includes(ch)) deepBack += 1;
    else if ('ar'.includes(ch)) openWarm += 1;

    if ('ktpxzsvjf'.includes(ch)) sharpKinetic += 1;
    else if ('mnlh'.includes(ch)) softSonorant += 1;
  }

  // Curated harmonious palette anchors (avoiding muddy yellow-greens)
  const paletteHues = [196, 224, 262, 326, 18, 38, 152, 178, 288, 208];
  const baseIdx = seed % paletteHues.length;
  const hueOffset = (seededUnit(seed, 11) - 0.5) * 24;
  const hue = (paletteHues[baseIdx] + hueOffset + 360) % 360;
  const secondaryHue = (hue + 28 + seededUnit(seed, 12) * 38) % 360;

  const brightnessBias = (brightFront * 0.08 + openWarm * 0.04 - deepBack * 0.09) / Math.sqrt(len);
  const luminance = Math.max(
    0.26,
    Math.min(0.76, 0.52 + brightnessBias + (seededUnit(seed, 13) - 0.5) * 0.18),
  );

  const saturation = Math.max(
    0.44,
    Math.min(0.78, 0.58 + (sharpKinetic - softSonorant) * 0.03 + (seededUnit(seed, 14) - 0.5) * 0.14),
  );

  const swirlVelocity = Math.max(
    0.45,
    Math.min(1.25, 0.68 + (sharpKinetic - softSonorant) * 0.08 + (seededUnit(seed, 15) - 0.5) * 0.2),
  );

  const bloom = Math.max(0.28, Math.min(0.78, luminance * 0.8 + seededUnit(seed, 16) * 0.2));

  return {
    category: 'fallback',
    hue,
    secondaryHue,
    saturation,
    luminance,
    bloom,
    swirlVelocity,
    weight: 0.88,
  };
}

/**
 * Classifies a single word or matched multi-word phrase into a complete visual profile.
 */
export function classifyToken(rawToken: string, positionSalt = 0): WordVisualProfile {
  const normalized = rawToken
    .toLowerCase()
    .replace(/[\u2018\u2019`]/g, "'")
    .replace(/^[^a-z0-9']+|[^a-z0-9']+$/g, '')
    .replace(/\s+/g, ' ');

  const seed = hashString(`${normalized}#${positionSalt}`);

  // 1. Multi-word phrase hit
  if (PHRASE_LEXICON[normalized]) {
    const entry = PHRASE_LEXICON[normalized];
    return {
      token: rawToken,
      lemma: normalized,
      category: entry.category,
      hue: entry.hue,
      secondaryHue: entry.secondaryHue,
      saturation: entry.saturation,
      luminance: entry.luminance,
      bloom: entry.bloom,
      swirlVelocity: entry.swirlVelocity,
      weight: entry.weight ?? 1.15,
      seed,
    };
  }

  // 2. Function words / articles emit subtle atmospheric wisps so every word participates gently
  if (FUNCTION_WORDS.has(normalized)) {
    const subtleHue = (205 + (seededUnit(seed, 5) - 0.5) * 55 + 360) % 360;
    return {
      token: rawToken,
      lemma: normalized,
      category: 'function',
      hue: subtleHue,
      secondaryHue: (subtleHue + 24) % 360,
      saturation: 0.28,
      luminance: 0.68,
      bloom: 0.25,
      swirlVelocity: 0.45,
      weight: 0.26,
      seed,
    };
  }

  // 3. Single-word Tier 1 semantic lexicon via lemmatizer
  const lemma = lemmatizeWord(normalized, (candidate) => WORD_LEXICON[candidate] !== undefined);
  if (WORD_LEXICON[lemma]) {
    const entry = WORD_LEXICON[lemma];
    return {
      token: rawToken,
      lemma,
      category: entry.category,
      hue: entry.hue,
      secondaryHue: entry.secondaryHue,
      saturation: entry.saturation,
      luminance: entry.luminance,
      bloom: entry.bloom,
      swirlVelocity: entry.swirlVelocity,
      weight: entry.weight ?? 1.0,
      seed,
    };
  }

  // 4. Tier 2 deterministic fallback
  const fallback = computeFallbackProfile(normalized, seed);
  return {
    token: rawToken,
    lemma: lemma || normalized,
    category: fallback.category,
    hue: fallback.hue,
    secondaryHue: fallback.secondaryHue,
    saturation: fallback.saturation,
    luminance: fallback.luminance,
    bloom: fallback.bloom,
    swirlVelocity: fallback.swirlVelocity,
    weight: fallback.weight ?? 0.88,
    seed,
  };
}

export interface ExtractedNebulaTokens {
  profiles: WordVisualProfile[];
  seeds: NebulaCloudSeed[];
}

/**
 * Extracts completed semantic words & multi-word phrases from the 3 haiku lines.
 * If `includeActiveWord` is false, a trailing word currently mid-keystroke (no trailing space)
 * on `activeLine` is held until space, newline, or brief typing pause.
 */
export function extractHaikuVisualState(
  lines: HaikuLines,
  options: {
    activeLine?: number;
    includeActiveWord?: boolean;
    masterSeed?: number;
  } = {},
): ExtractedNebulaTokens {
  const { activeLine = -1, includeActiveWord = true, masterSeed = 101 } = options;

  const profiles: WordVisualProfile[] = [];
  const seeds: NebulaCloudSeed[] = [];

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
      // Greedy 2-word phrase lookahead (e.g., "night sky", "golden hour", "shooting star")
      let matchedPhrase: string | null = null;
      if (i + 1 < effectiveWords.length) {
        const pair = `${effectiveWords[i].toLowerCase()} ${effectiveWords[i + 1].toLowerCase()}`;
        if (PHRASE_LEXICON[pair]) {
          matchedPhrase = `${effectiveWords[i]} ${effectiveWords[i + 1]}`;
        }
      }

      const surface = matchedPhrase ?? effectiveWords[i];
      const posSalt = lineIdx * 31 + tokenIdx;
      const profile = classifyToken(surface, posSalt);
      profiles.push(profile);

      // Position clouds organically around a perimeter halo that flows inward when engraved
      const h = hashString(`${profile.lemma}:${lineIdx}:${tokenIdx}:${masterSeed}`);
      const angleBase =
        ((lineIdx * 2.094395 + tokenIdx * 1.17 + seededUnit(h, 1) * 0.75) % (Math.PI * 2));
      const ringRadius = 0.23 + seededUnit(h, 2) * 0.19;
      const anchorX = 0.5 + Math.cos(angleBase) * (ringRadius * 1.18);
      const anchorY = 0.5 + Math.sin(angleBase) * (ringRadius * 0.92) + (lineIdx - 1) * 0.06;

      const baseRadius =
        (0.24 + seededUnit(h, 3) * 0.14) * Math.sqrt(Math.max(0.35, profile.weight));

      seeds.push({
        id: `${lineIdx}-${tokenIdx}-${profile.lemma}`,
        lineIndex: lineIdx,
        tokenIndex: tokenIdx,
        profile,
        anchorX: Math.max(0.12, Math.min(0.88, anchorX)),
        anchorY: Math.max(0.14, Math.min(0.86, anchorY)),
        radius: baseRadius,
      });

      i += matchedPhrase ? 2 : 1;
      tokenIdx += 1;
    }
  }

  return { profiles, seeds };
}

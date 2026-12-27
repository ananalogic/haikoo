/**
 * Modular Offline Semantic Lexicon (lexicon.js)
 *
 * Self-contained, 100% offline local dictionary designed to scale effortlessly
 * to 10,000+ words without modifying the WebGL rendering engine.
 *
 * 8 Conceptual Color Families (~100 root stems each, ~800 total):
 * 1. Cosmos & Night    — deep indigo, charcoal
 * 2. Water & Flow      — slate teal, muted cyan
 * 3. Light & Heat      — warm ochre, amber, terracotta
 * 4. Nature & Growth   — muted sage, pine, olive
 * 5. Emotion & Memory  — muted plum, dusty rose
 * 6. Stone & Form      — warm umber, slate charcoal
 * 7. Air & Silence     — pale silver-blue, pearl gray
 * 8. Frost & Glass     — ice blue, chalk gray
 */

export const CONCEPTUAL_FAMILIES = {
  cosmos: {
    id: 'cosmos',
    label: 'Cosmos & Night',
    hue: 234,
    secondaryHue: 258,
    saturation: 0.68,
    luminance: 0.16,
    bloom: 0.22,
    swirlVelocity: 0.56,
    words: [
      'moon', 'star', 'night', 'dusk', 'sky', 'void', 'space', 'dark', 'eclipse', 'galaxy',
      'nebula', 'cosmos', 'cosmic', 'orbit', 'planet', 'comet', 'meteor', 'asteroid', 'constellation', 'astral',
      'lunar', 'midnight', 'twilight', 'abyss', 'horizon', 'zenith', 'nadir', 'infinity', 'infinite', 'universe',
      'celestial', 'nocturne', 'nocturnal', 'crescent', 'gibbous', 'corona', 'supernova', 'nova', 'pulsar', 'quasar',
      'gravity', 'black', 'pitch', 'obsidian', 'velvet', 'slumber', 'evening', 'nightfall', 'starlight', 'moonlight',
      'stellar', 'milky', 'saturn', 'venus', 'mars', 'jupiter', 'mercury', 'neptune', 'solstice', 'equinox',
      'heavens', 'heaven', 'firmament', 'aether', 'ether', 'darkness', 'blackness', 'umbra', 'penumbra', 'starry',
      'moonless', 'sunless', 'planetarium', 'zodiac', 'orion', 'pleiades', 'polaris', 'sirius', 'andromeda', 'vortex',
      'singularity', 'wormhole', 'expanse', 'vastness', 'outer', 'interstellar', 'nebular', 'sidereal', 'equator', 'hemisphere',
      'axis', 'phase', 'wane', 'wax', 'astrology', 'astronomy', 'telescope', 'nighttime', 'stardust', 'darkened',
    ],
  },

  water: {
    id: 'water',
    label: 'Water & Flow',
    hue: 194,
    secondaryHue: 176,
    saturation: 0.56,
    luminance: 0.42,
    bloom: 0.46,
    swirlVelocity: 0.86,
    words: [
      'ocean', 'rain', 'wave', 'mist', 'river', 'dissolve', 'tide', 'tear', 'drift', 'sea',
      'water', 'stream', 'brook', 'creek', 'lake', 'pond', 'pool', 'current', 'ripple', 'drop',
      'drip', 'droplet', 'shower', 'storm', 'tempest', 'flood', 'cascade', 'waterfall', 'lagoon', 'bay',
      'harbor', 'shore', 'coast', 'beach', 'surf', 'foam', 'spray', 'spume', 'dew', 'dewdrop',
      'damp', 'wet', 'soak', 'drench', 'pour', 'flow', 'float', 'swim', 'dive', 'plunge',
      'sink', 'drown', 'submerge', 'depth', 'deep', 'marine', 'maritime', 'aqua', 'aquatic', 'turquoise',
      'teal', 'cyan', 'cerulean', 'channel', 'canal', 'delta', 'estuary', 'fjord', 'fountain', 'well',
      'splash', 'wash', 'rinse', 'cleanse', 'melt', 'thaw', 'ooze', 'seep', 'trickle', 'gush',
      'surge', 'swell', 'billow', 'eddy', 'whirlpool', 'undertow', 'monsoon', 'typhoon', 'raindrop', 'rainfall',
      'puddle', 'marsh', 'swamp', 'wetland', 'brine', 'saltwater', 'coral', 'reef', 'kelp', 'pearl',
    ],
  },

  light: {
    id: 'light',
    label: 'Light & Heat',
    hue: 32,
    secondaryHue: 16,
    saturation: 0.78,
    luminance: 0.55,
    bloom: 0.88,
    swirlVelocity: 1.08,
    words: [
      'sun', 'fire', 'dawn', 'glow', 'ember', 'gold', 'golden', 'light', 'burn', 'warm',
      'warmth', 'flame', 'spark', 'blaze', 'inferno', 'bonfire', 'hearth', 'forge', 'furnace', 'kiln',
      'lantern', 'candle', 'lamp', 'torch', 'beacon', 'beam', 'ray', 'shaft', 'shine', 'gleam',
      'glimmer', 'glisten', 'shimmer', 'glint', 'sparkle', 'bright', 'brilliant', 'radiant', 'radiance', 'luminous',
      'noon', 'midday', 'day', 'daylight', 'daybreak', 'sunrise', 'sunset', 'sundown', 'summer', 'heat',
      'hot', 'fever', 'molten', 'lava', 'magma', 'volcano', 'flare', 'flash', 'lightning', 'amber',
      'ochre', 'sienna', 'terracotta', 'copper', 'bronze', 'brass', 'cinnabar', 'vermilion', 'crimson', 'scarlet',
      'coral', 'rust', 'kindle', 'ignite', 'scorch', 'sear', 'char', 'smolder', 'flicker', 'waver',
      'halo', 'aura', 'aurora', 'mirage', 'desert', 'arid', 'parch', 'thirst', 'sunbeam', 'sunlight',
      'sunflower', 'marigold', 'saffron', 'honey', 'nectar', 'citrus', 'hearthfire', 'wildfire', 'ash', 'cinder',
    ],
  },

  nature: {
    id: 'nature',
    label: 'Nature & Growth',
    hue: 132,
    secondaryHue: 96,
    saturation: 0.42,
    luminance: 0.41,
    bloom: 0.34,
    swirlVelocity: 0.62,
    words: [
      'tree', 'leaf', 'root', 'bloom', 'forest', 'crow', 'wing', 'seed', 'earth', 'moss',
      'pine', 'fern', 'wood', 'woods', 'grove', 'thicket', 'canopy', 'underbrush', 'meadow', 'grass',
      'reed', 'sedge', 'bamboo', 'willow', 'oak', 'cedar', 'birch', 'maple', 'cypress', 'redwood',
      'elm', 'ivy', 'vine', 'lichen', 'fungi', 'mushroom', 'herb', 'sage', 'olive', 'jade',
      'emerald', 'green', 'evergreen', 'sprout', 'shoot', 'bud', 'blossom', 'flower', 'petal', 'pollen',
      'stem', 'stalk', 'thorn', 'briar', 'bark', 'branch', 'bough', 'twig', 'limb', 'trunk',
      'garden', 'orchard', 'field', 'pasture', 'harvest', 'crop', 'grain', 'wheat', 'fruit', 'apple',
      'plum', 'cherry', 'berry', 'fig', 'lotus', 'lily', 'rose', 'orchid', 'iris', 'soil',
      'loam', 'bird', 'sparrow', 'robin', 'wren', 'heron', 'crane', 'swallow', 'raven', 'owl',
      'hawk', 'falcon', 'deer', 'fox', 'wolf', 'hare', 'bee', 'butterfly', 'moth', 'cicada',
      'cricket', 'firefly', 'nest', 'feather', 'wild', 'grow', 'ripen', 'spring', 'botanical', 'foliage',
    ],
  },

  emotion: {
    id: 'emotion',
    label: 'Emotion & Memory',
    hue: 334,
    secondaryHue: 302,
    saturation: 0.44,
    luminance: 0.48,
    bloom: 0.45,
    swirlVelocity: 0.68,
    words: [
      'love', 'heart', 'memory', 'time', 'grief', 'longing', 'name', 'dream', 'sorrow', 'joy',
      'hope', 'fear', 'ache', 'pain', 'grace', 'peace', 'soul', 'spirit', 'mind', 'thought',
      'wish', 'yearn', 'crave', 'mourn', 'lament', 'weep', 'cry', 'sob', 'laugh', 'smile',
      'kiss', 'touch', 'caress', 'hold', 'embrace', 'cling', 'part', 'farewell', 'goodbye', 'alone',
      'lonely', 'solitude', 'tender', 'gentle', 'sweet', 'bitter', 'bittersweet', 'regret', 'remorse', 'forgive',
      'forget', 'remember', 'recall', 'recollect', 'nostalgia', 'wistful', 'melancholy', 'fragile', 'frail', 'broken',
      'heal', 'mend', 'wound', 'scar', 'blood', 'pulse', 'heartbeat', 'vein', 'desire', 'passion',
      'devotion', 'faith', 'trust', 'promise', 'vow', 'secret', 'confess', 'ghost', 'phantom', 'specter',
      'echo', 'past', 'future', 'yesterday', 'tomorrow', 'moment', 'instant', 'forever', 'eternal', 'eternity',
      'youth', 'age', 'child', 'mother', 'father', 'friend', 'stranger', 'lover', 'beloved', 'mercy',
    ],
  },

  stone: {
    id: 'stone',
    label: 'Stone & Form',
    hue: 28,
    secondaryHue: 220,
    saturation: 0.24,
    luminance: 0.30,
    bloom: 0.20,
    swirlVelocity: 0.44,
    words: [
      'stone', 'mountain', 'ridge', 'bone', 'wall', 'dust', 'shadow', 'ink', 'rock', 'cliff',
      'crag', 'bluff', 'canyon', 'gorge', 'ravine', 'peak', 'summit', 'crest', 'boulder', 'cobble',
      'pebble', 'gravel', 'shingle', 'sand', 'dune', 'clay', 'mud', 'silt', 'slate', 'shale',
      'granite', 'basalt', 'marble', 'limestone', 'flint', 'iron', 'steel', 'lead', 'tin', 'ore',
      'anvil', 'hammer', 'cave', 'cavern', 'grotto', 'chasm', 'valley', 'basin', 'plateau', 'road',
      'street', 'lane', 'path', 'trail', 'bridge', 'arch', 'pillar', 'column', 'tower', 'castle',
      'fortress', 'gate', 'threshold', 'door', 'window', 'roof', 'eave', 'step', 'stair', 'ruin',
      'relic', 'monument', 'statue', 'temple', 'shrine', 'altar', 'grave', 'tomb', 'crypt', 'form',
      'shape', 'structure', 'frame', 'line', 'angle', 'edge', 'corner', 'border', 'boundary', 'weight',
      'mass', 'heavy', 'solid', 'dense', 'hard', 'carve', 'chisel', 'engrave', 'etch', 'umber',
    ],
  },

  air: {
    id: 'air',
    label: 'Air & Silence',
    hue: 210,
    secondaryHue: 224,
    saturation: 0.28,
    luminance: 0.62,
    bloom: 0.48,
    swirlVelocity: 0.88,
    words: [
      'wind', 'breath', 'exhale', 'cloud', 'quiet', 'stillness', 'whisper', 'air', 'breeze', 'gust',
      'gale', 'zephyr', 'draft', 'sigh', 'inhale', 'pant', 'gasp', 'breathe', 'hush', 'silence',
      'silent', 'calm', 'tranquil', 'serene', 'placid', 'still', 'mute', 'speechless', 'voiceless', 'faint',
      'subtle', 'soft', 'lightness', 'weightless', 'buoyant', 'hover', 'glide', 'soar', 'sail', 'fly',
      'flight', 'aloft', 'skyward', 'upward', 'ascend', 'rise', 'lift', 'levitate', 'vapor', 'steam',
      'haze', 'fog', 'plume', 'wisp', 'curl', 'swirl', 'spiral', 'thread', 'filament', 'strand',
      'silk', 'gossamer', 'veil', 'gauze', 'lace', 'sheer', 'clear', 'transparent', 'invisible', 'unseen',
      'empty', 'emptiness', 'vacant', 'hollow', 'open', 'wide', 'broad', 'spacious', 'distance', 'distant',
      'far', 'remote', 'yonder', 'vanish', 'fade', 'dissipate', 'evaporate', 'disappear', 'pause', 'hesitate',
      'linger', 'wait', 'rest', 'repose', 'listen', 'hear', 'murmur', 'rustle', 'driftwood', 'breezy',
    ],
  },

  frost: {
    id: 'frost',
    label: 'Frost & Glass',
    hue: 200,
    secondaryHue: 214,
    saturation: 0.44,
    luminance: 0.66,
    bloom: 0.64,
    swirlVelocity: 0.72,
    words: [
      'snow', 'cold', 'winter', 'frost', 'silver', 'pale', 'freeze', 'crystal', 'ice', 'glacier',
      'iceberg', 'icicle', 'blizzard', 'flurry', 'sleet', 'hail', 'snowflake', 'snowfall', 'snowdrift', 'chill',
      'chilly', 'cool', 'shiver', 'tremble', 'numb', 'frozen', 'frostbite', 'crisp', 'brisk', 'bleak',
      'barren', 'stark', 'austere', 'bare', 'naked', 'glass', 'glassy', 'mirror', 'reflection', 'lens',
      'prism', 'windowpane', 'pane', 'quartz', 'diamond', 'opal', 'alabaster', 'porcelain', 'ceramic', 'ivory',
      'chalk', 'white', 'whitened', 'bleached', 'milk', 'cream', 'linen', 'paper', 'salt', 'rime',
      'hoarfrost', 'permafrost', 'tundra', 'arctic', 'antarctic', 'polar', 'north', 'northern', 'january', 'december',
      'february', 'sharp', 'keen', 'blade', 'knife', 'dagger', 'needle', 'pin', 'splinter', 'sliver',
      'shard', 'fragment', 'fracture', 'crack', 'shatter', 'brittle', 'sheen', 'glaze', 'enamel', 'lacquer',
      'polish', 'sleek', 'smooth', 'clean', 'pure', 'immaculate', 'glacial', 'icy', 'wintry', 'frosted',
    ],
  },
};

export const PHRASE_FAMILIES = {
  'night sky': 'cosmos',
  'midnight sky': 'cosmos',
  'black hole': 'cosmos',
  'new moon': 'cosmos',
  'shooting star': 'light',
  'falling star': 'light',
  'golden hour': 'light',
  'wild fire': 'light',
  'deep sea': 'water',
  'morning dew': 'water',
  'silver mist': 'air',
  'cold wind': 'frost',
  'cherry blossom': 'nature',
  'cherry blossoms': 'nature',
};

export const CONNECTOR_WORDS = new Set([
  'the', 'a', 'an', 'in', 'to', 'of', 'and', 'its', 'through', 'with',
  'on', 'at', 'by', 'for', 'from', 'into', 'onto', 'upon', 'over', 'under',
  'between', 'among', 'within', 'without', 'across', 'along', 'around', 'as',
  'is', 'am', 'are', 'was', 'were', 'be', 'been', 'being', 'has', 'have', 'had',
  'do', 'does', 'did', 'will', 'would', 'shall', 'should', 'can', 'could', 'may', 'might', 'must',
  'or', 'but', 'nor', 'so', 'yet', 'if', 'than', 'that', 'this', 'these', 'those', 'it',
  'i', 'me', 'my', 'mine', 'you', 'your', 'we', 'us', 'our', 'they', 'them', 'their',
  'he', 'him', 'his', 'she', 'her', 'who', 'whom', 'whose', 'which', 'what', 'where', 'when',
  'no', 'not',
]);

const IRREGULAR_STEMS = {
  leaves: 'leaf',
  skies: 'sky',
  wolves: 'wolf',
  lives: 'life',
  knives: 'knife',
  echoes: 'echo',
  ashes: 'ash',
  flashes: 'flash',
  branches: 'branch',
  breezes: 'breeze',
  freezes: 'freeze',
  froze: 'freeze',
  frozen: 'freeze',
  shines: 'shine',
  shone: 'shine',
  shining: 'shine',
  fell: 'fall',
  fallen: 'fall',
  risen: 'rise',
  woke: 'wake',
  woken: 'wake',
  broke: 'break',
  broken: 'break',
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
  memories: 'memory',
  shadows: 'shadow',
  tears: 'tear',
  waters: 'water',
  winds: 'wind',
  stars: 'star',
  lights: 'light',
  stones: 'stone',
  waves: 'wave',
};

const WORD_TO_FAMILY = new Map();
for (const [familyId, def] of Object.entries(CONCEPTUAL_FAMILIES)) {
  for (const w of def.words) {
    if (!WORD_TO_FAMILY.has(w)) {
      WORD_TO_FAMILY.set(w, familyId);
    }
  }
}

export function hashLexiconString(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

export function stemLexiconWord(clean) {
  if (!clean) return '';
  if (WORD_TO_FAMILY.has(clean)) return clean;
  if (IRREGULAR_STEMS[clean] && WORD_TO_FAMILY.has(IRREGULAR_STEMS[clean])) {
    return IRREGULAR_STEMS[clean];
  }

  const candidates = [];
  if (clean.endsWith('ies') && clean.length > 4) candidates.push(clean.slice(0, -3) + 'y');
  if (clean.endsWith('ves') && clean.length > 4) {
    candidates.push(clean.slice(0, -3) + 'f');
    candidates.push(clean.slice(0, -3) + 'fe');
    candidates.push(clean.slice(0, -1));
  }
  if (clean.endsWith('ing') && clean.length > 4) {
    const base = clean.slice(0, -3);
    candidates.push(base, base + 'e');
    if (base.length > 2 && base[base.length - 1] === base[base.length - 2]) {
      candidates.push(base.slice(0, -1));
    }
  }
  if (clean.endsWith('ied') && clean.length > 4) {
    candidates.push(clean.slice(0, -3) + 'y');
  } else if (clean.endsWith('ed') && clean.length > 3) {
    const base = clean.slice(0, -2);
    candidates.push(base, clean.slice(0, -1), base + 'e');
    if (base.length > 2 && base[base.length - 1] === base[base.length - 2]) {
      candidates.push(base.slice(0, -1));
    }
  }
  for (const suffix of ['ness', 'less', 'ful', 'est', 'ly', 'er', 'es', 's']) {
    if (clean.endsWith(suffix) && clean.length > suffix.length + 2) {
      if (suffix === 's' && clean.endsWith('ss')) continue;
      const base = clean.slice(0, -suffix.length);
      candidates.push(base, base + 'e');
      if (suffix === 'es') candidates.push(clean.slice(0, -1));
    }
  }

  for (const cand of candidates) {
    if (WORD_TO_FAMILY.has(cand)) return cand;
    if (IRREGULAR_STEMS[cand] && WORD_TO_FAMILY.has(IRREGULAR_STEMS[cand])) {
      return IRREGULAR_STEMS[cand];
    }
  }
  return candidates[0] || clean;
}

/**
 * Deterministic phonetic/character-weight fallback across the 8 conceptual families
 * so 100% of English words and proper nouns produce a repeatable color splash.
 */
export function phoneticFallbackFamily(clean) {
  const w = clean || 'haiku';
  const h = hashLexiconString(w);

  let softCool = 0;
  let sharpDeep = 0;
  let warmOpen = 0;

  for (let i = 0; i < w.length; i++) {
    const ch = w[i];
    if ('lmnswhf'.includes(ch)) softCool += 1.2;
    if ('ktrxzgdpcb'.includes(ch)) sharpDeep += 1.2;
    if ('aou'.includes(ch)) warmOpen += 0.85;
  }

  if (softCool >= sharpDeep + 1.0) {
    const pool = ['air', 'frost', 'water'];
    return pool[h % pool.length];
  }
  if (sharpDeep >= softCool + 1.0) {
    const pool = ['stone', 'light', 'cosmos'];
    return pool[h % pool.length];
  }
  if (warmOpen > 1.2) {
    const pool = ['nature', 'light', 'emotion'];
    return pool[h % pool.length];
  }
  const all = ['cosmos', 'water', 'light', 'nature', 'emotion', 'stone', 'air', 'frost'];
  return all[h % all.length];
}

/**
 * Looks up a single word or matched phrase in the offline 8-family lexicon.
 */
export function lookupLexiconFamily(rawToken) {
  const normalized = String(rawToken || '')
    .toLowerCase()
    .replace(/[\u2018\u2019`]/g, "'")
    .replace(/^[^a-z0-9']+|[^a-z0-9']+$/g, '')
    .replace(/\s+/g, ' ');

  if (PHRASE_FAMILIES[normalized]) {
    const fid = PHRASE_FAMILIES[normalized];
    return {
      familyId: fid,
      family: CONCEPTUAL_FAMILIES[fid],
      stem: normalized,
      isConnector: false,
      isFallback: false,
    };
  }

  const clean = normalized.replace(/'s$/g, '').replace(/'/g, '');
  if (CONNECTOR_WORDS.has(clean)) {
    return {
      familyId: 'air',
      family: CONCEPTUAL_FAMILIES.air,
      stem: clean,
      isConnector: true,
      isFallback: false,
    };
  }

  const stem = stemLexiconWord(clean);
  const direct = WORD_TO_FAMILY.get(clean) || WORD_TO_FAMILY.get(stem);
  if (direct) {
    return {
      familyId: direct,
      family: CONCEPTUAL_FAMILIES[direct],
      stem,
      isConnector: false,
      isFallback: false,
    };
  }

  const fallbackId = phoneticFallbackFamily(stem || clean);
  return {
    familyId: fallbackId,
    family: CONCEPTUAL_FAMILIES[fallbackId],
    stem,
    isConnector: false,
    isFallback: true,
  };
}

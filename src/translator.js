// Name lookup between English and Japanese, for Pokémon and Animal Crossing.
// Accepts English, katakana, hiragana, Hepburn romaji, trademarked romaji, or (Pokémon) a dex number.
const path = require('path');
const load = (file) => require(path.join(__dirname, '..', 'data', file));

// Hiragana → katakana (ぁ-ゖ is U+3041–U+3096, katakana is +0x60).
const toKatakana = (s) => s.replace(/[ぁ-ゖ]/g, (c) => String.fromCharCode(c.charCodeAt(0) + 0x60));

function normalize(s) {
  return toKatakana(String(s).normalize('NFKC'))
    .replace(/♀/g, 'f').replace(/♂/g, 'm')
    .normalize('NFD').replace(/[̀-ͯ]/g, '') // drop macrons/accents: Pikachū → Pikachu
    .normalize('NFC')
    .toLowerCase()
    .replace(/[\s.'’"“”\-:_・ー]/g, (c) => (c === 'ー' ? 'ー' : '')); // keep the katakana long-vowel mark
}

// Romaji variants: "Pikachū" can be typed as pikachu / pikachuu / pikachou.
function romajiVariants(s) {
  const v = new Set();
  const base = String(s || '');
  if (!base) return [];
  v.add(normalize(base));
  const map = { 'ā': 'aa', 'ī': 'ii', 'ū': 'uu', 'ē': 'ee', 'ō': 'ou' };
  v.add(normalize(base.replace(/[āīūēō]/gi, (c) => map[c.toLowerCase()])));
  v.add(normalize(base.replace(/ō/gi, 'oo')));
  return [...v];
}

function levenshtein(a, b) {
  if (Math.abs(a.length - b.length) > 3) return 99;
  const row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = row[0]; row[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = row[j];
      row[j] = Math.min(row[j] + 1, row[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = tmp;
    }
  }
  return row[b.length];
}

const isJapanese = (s) => /[぀-ヿ一-鿿]/.test(String(s).normalize('NFKC'));

/**
 * Builds a translator over a list of { en, ja, romaji?, trademark?, aliases? } entries.
 *  describeJa(entry)  text after the Japanese name, e.g. "(Pikachū) #0025"
 *  describeEn(entry)  text after the English name, e.g. "#0025"
 *  byNumber(n)        entry for a number query, or null (Pokémon dex numbers)
 */
function createTranslator(data, { describeJa, describeEn, byNumber = () => null }) {
  const index = new Map(); // normalized key → [entries]; earlier entries rank first
  const add = (key, entry) => {
    if (!key) return;
    const list = index.get(key);
    if (!list) index.set(key, [entry]);
    else if (!list.includes(entry)) list.push(entry);
  };
  // Names first, then romaji, so a romaji spelling never outranks another entry's real name.
  for (const e of data) {
    add(normalize(e.en), e);
    add(normalize(e.ja), e);
    for (const a of e.aliases || []) add(normalize(a), e);
  }
  for (const e of data) {
    if (e.trademark) add(normalize(e.trademark), e);
    for (const r of romajiVariants(e.romaji)) add(r, e);
  }
  const keys = [...index.keys()];

  /** Returns { entry, matches, exact } or null. matches lists every entry sharing that exact name. */
  function lookup(query) {
    const q = String(query || '').trim().replace(/^#/, '');
    if (!q) return null;
    if (/^\d{1,4}$/.test(q)) {
      const e = byNumber(Number(q));
      if (e) return { entry: e, matches: [e], exact: true };
    }
    const n = normalize(q);
    if (index.has(n)) {
      const matches = index.get(n);
      return { entry: matches[0], matches, exact: true };
    }
    // Fuzzy fallback for typos: allow ~1 edit per 4 characters, max 3.
    const limit = Math.min(3, Math.max(1, Math.floor(n.length / 4)));
    let best = null, bestD = limit + 1;
    for (const k of keys) {
      const d = levenshtein(n, k);
      if (d < bestD) { best = k; bestD = d; }
    }
    if (!best) return null;
    const e = index.get(best)[0];
    return { entry: e, matches: [e], exact: false };
  }

  /**
   * direction: 'auto' | 'en' | 'jp'
   *  'jp'   → always answer with the Japanese name
   *  'en'   → always answer with the English name
   *  'auto' → Japanese input gets English back, anything else gets Japanese back
   */
  function translateDetailed(query, direction = 'auto') {
    const r = lookup(query);
    if (!r) return null;
    let dir = direction;
    if (dir === 'auto') dir = isJapanese(query) ? 'en' : 'jp';
    const fuzzy = r.exact ? '' : ' (did you mean this?)';
    const e = r.entry;
    let text;
    if (dir === 'en') {
      // One Japanese name can belong to several things (マグロ is the villager Freckles and the tuna).
      const sameJa = r.matches.filter((m) => m.ja === e.ja).slice(0, 3);
      text = `${e.ja} → ${sameJa.map((m) => `${m.en} ${describeEn(m)}`.trim()).join(' / ')}${fuzzy}`;
    } else {
      text = `${e.en} → ${e.ja} ${describeJa(e)}`.trim() + fuzzy;
    }
    return { entry: { ...e }, matches: r.matches.map((m) => ({ ...m })), exact: r.exact, direction: dir, text };
  }

  /** Same as translateDetailed, but returns only the chat-ready text (or null). */
  const translate = (query, direction = 'auto') => translateDetailed(query, direction)?.text ?? null;

  return { lookup, translate, translateDetailed, count: data.length };
}

// --- Pokémon ---------------------------------------------------------------
const POKEMON = load('pokemon.json');
const dex = (p) => `#${String(p.id).padStart(4, '0')}`;
const pokemon = createTranslator(POKEMON, {
  describeJa: (p) => {
    const tm = normalize(p.trademark) === normalize(p.romaji) ? '' : ` / ${p.trademark}`;
    return `(${p.romaji}${tm}) ${dex(p)}`;
  },
  describeEn: dex,
  byNumber: (n) => POKEMON.find((p) => p.id === n) || null,
});

// --- Animal Crossing -------------------------------------------------------
const AC = load('animal-crossing.json');
// "chicken villager", "fish", "furniture"
const acLabel = (e) => {
  if (e.kind === 'villager' && e.species) return `${e.species} villager`;
  if (e.kind === 'item') return e.category || 'item';
  return e.kind;
};
const animalCrossing = createTranslator(AC, {
  describeJa: (e) => `${e.romaji ? `(${e.romaji}) ` : ''}· ${acLabel(e)}`,
  describeEn: (e) => `(${acLabel(e)})`,
});

/** Translators by set name: pokemon, ac. */
const sets = { pokemon, ac: animalCrossing };

// The top-level functions stay Pokémon-only and keep their `pokemon` result field, as before.
module.exports = {
  lookup: (q) => {
    const r = pokemon.lookup(q);
    return r && { pokemon: r.entry, exact: r.exact };
  },
  translate: pokemon.translate,
  translateDetailed: (q, d) => {
    const r = pokemon.translateDetailed(q, d);
    return r && { ...r, pokemon: r.entry };
  },
  normalize,
  count: pokemon.count,
  createTranslator,
  sets,
};

// Pokémon name lookup between English and Japanese.
// Accepts English, katakana, hiragana, Hepburn romaji, trademarked romaji, or a dex number.
const path = require('path');
const DATA = require(path.join(__dirname, '..', 'data', 'pokemon.json'));

// Hiragana → katakana (ぁ-ゖ is U+3041–U+3096, katakana is +0x60).
const toKatakana = (s) => s.replace(/[ぁ-ゖ]/g, (c) => String.fromCharCode(c.charCodeAt(0) + 0x60));

function normalize(s) {
  return toKatakana(String(s).normalize('NFKC'))
    .replace(/♀/g, 'f').replace(/♂/g, 'm')
    .normalize('NFD').replace(/[̀-ͯ]/g, '') // drop macrons/accents: Pikachū → Pikachu
    .normalize('NFC')
    .toLowerCase()
    .replace(/[\s.'’\-:_・ー]/g, (c) => (c === 'ー' ? 'ー' : '')); // keep the katakana long-vowel mark
}

// Romaji variants: "Pikachū" can be typed as pikachu / pikachuu / pikachou.
function romajiVariants(s) {
  const v = new Set();
  const base = String(s);
  v.add(normalize(base));
  const map = { 'ā': 'aa', 'ī': 'ii', 'ū': 'uu', 'ē': 'ee', 'ō': 'ou' };
  v.add(normalize(base.replace(/[āīūēō]/gi, (c) => map[c.toLowerCase()])));
  v.add(normalize(base.replace(/ō/gi, 'oo')));
  return [...v];
}

const index = new Map(); // normalized key → entry
const add = (key, entry) => { if (key && !index.has(key)) index.set(key, entry); };
for (const p of DATA) {
  add(normalize(p.en), p);
  add(normalize(p.ja), p);
  add(normalize(p.trademark), p);
  for (const r of romajiVariants(p.romaji)) add(r, p);
}
const keys = [...index.keys()];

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

/** Returns { pokemon, exact } or null. */
function lookup(query) {
  const q = String(query || '').trim().replace(/^#/, '');
  if (!q) return null;
  if (/^\d{1,4}$/.test(q)) {
    const p = DATA.find((x) => x.id === Number(q));
    return p ? { pokemon: p, exact: true } : null;
  }
  const n = normalize(q);
  if (index.has(n)) return { pokemon: index.get(n), exact: true };
  // Fuzzy fallback for typos: allow ~1 edit per 4 characters, max 3.
  const limit = Math.min(3, Math.max(1, Math.floor(n.length / 4)));
  let best = null, bestD = limit + 1;
  for (const k of keys) {
    const d = levenshtein(n, k);
    if (d < bestD) { best = k; bestD = d; }
  }
  return best ? { pokemon: index.get(best), exact: false } : null;
}

const isJapanese = (s) => /[\u3040-\u30ff\u4e00-\u9fff]/.test(String(s).normalize('NFKC'));
const dex = (p) => `#${String(p.id).padStart(4, '0')}`;

/**
 * direction: 'auto' | 'en' | 'jp'
 *  'jp'   → always answer with the Japanese name
 *  'en'   → always answer with the English name
 *  'auto' → Japanese input gets English back, anything else gets Japanese back
 */
function translateDetailed(query, direction = 'auto') {
  const r = lookup(query);
  if (!r) return null;
  const p = r.pokemon;
  let dir = direction;
  if (dir === 'auto') dir = isJapanese(query) ? 'en' : 'jp';
  const fuzzy = r.exact ? '' : ' (did you mean this?)';
  let text;
  if (dir === 'en') {
    text = `${p.ja} → ${p.en} ${dex(p)}${fuzzy}`;
  } else {
    const tm = normalize(p.trademark) === normalize(p.romaji) ? '' : ` / ${p.trademark}`;
    text = `${p.en} → ${p.ja} (${p.romaji}${tm}) ${dex(p)}${fuzzy}`;
  }
  return { pokemon: { ...p }, exact: r.exact, direction: dir, text };
}

/** Same as translateDetailed, but returns only the chat-ready text (or null). */
function translate(query, direction = 'auto') {
  return translateDetailed(query, direction)?.text ?? null;
}

module.exports = { lookup, translate, translateDetailed, normalize, count: DATA.length };

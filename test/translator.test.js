const test = require('node:test');
const assert = require('node:assert');
const { lookup, translate, count } = require('../src/translator');

const en = (q) => lookup(q)?.pokemon.en;

test('all 1025 Pokémon loaded', () => assert.strictEqual(count, 1025));
test('English → Japanese', () => assert.match(translate('Pikachu'), /ピカチュウ/));
test('katakana/hiragana/half-width → English', () => {
  assert.strictEqual(translate('ピカチュウ'), 'ピカチュウ → Pikachu #0025');
  assert.strictEqual(en('ぴかちゅう'), 'Pikachu');
  assert.match(translate('ﾋﾟｶﾁｭｳ'), /→ Pikachu/);
});
test('romaji and trademark romaji', () => {
  assert.strictEqual(en('Rizadon'), 'Charizard');
  assert.strictEqual(en('Lizardon'), 'Charizard');
  assert.strictEqual(en('pikachuu'), 'Pikachu');
});
test('dex numbers', () => { assert.strictEqual(en('6'), 'Charizard'); assert.strictEqual(en('#0025'), 'Pikachu'); });
test('punctuation and symbols', () => {
  assert.strictEqual(en('mr mime'), 'Mr. Mime');
  assert.strictEqual(en('flabebe'), 'Flabébé');
  assert.strictEqual(en('Nidoran♂'), 'Nidoran♂');
  assert.strictEqual(en('typenull'), 'Type: Null');
});
test('typos are fuzzy-matched and flagged', () => {
  assert.strictEqual(en('charzard'), 'Charizard');
  assert.match(translate('charzard'), /did you mean/);
});
test('unknown returns null', () => assert.strictEqual(translate('notapokemon'), null));
test('forced direction', () => {
  assert.match(translate('ヒトカゲ', 'jp'), /^Charmander → ヒトカゲ/);
  assert.match(translate('Pikachu', 'en'), /→ Pikachu/);
});

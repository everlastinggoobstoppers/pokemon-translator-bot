const test = require('node:test');
const assert = require('node:assert');
const { createApp, cleanForChat } = require('../src/server');

let base;
let server;
test.before(async () => {
  server = createApp({ rateLimitPerMinute: 0 });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${server.address().port}`;
});
test.after(() => server.close());

const get = (path) => fetch(base + path);

test('text: Japanese → English', async () => {
  const res = await get(`/translate?q=${encodeURIComponent('ピカチュウ')}`);
  assert.strictEqual(res.status, 200);
  assert.match(res.headers.get('content-type'), /text\/plain/);
  assert.strictEqual(await res.text(), 'ピカチュウ → Pikachu #0025');
});

test('text: English → Japanese, forced direction and aliases', async () => {
  assert.match(await (await get('/translate?q=charizard')).text(), /リザードン/);
  assert.match(await (await get(`/translate?q=${encodeURIComponent('ヒトカゲ')}&dir=ja`)).text(), /^Charmander → ヒトカゲ/);
  assert.match(await (await get('/translate?q=pikachu&dir=en')).text(), /→ Pikachu/);
});

test('StreamElements/Nightbot style encoding: + or %20 for spaces, UTF-8 kana', async () => {
  assert.match(await (await get('/translate?q=mr+mime')).text(), /^Mr\. Mime → バリヤード/);
  assert.match(await (await get('/translate?q=mr%20mime')).text(), /^Mr\. Mime/);
  assert.match(await (await get('/translate?q=%E3%81%B5%E3%81%97%E3%81%8E%E3%81%A0%E3%81%AD')).text(), /Bulbasaur/);
});

test('json: found and not found', async () => {
  const ok = await get('/translate?q=25&format=json');
  assert.strictEqual(ok.status, 200);
  const body = await ok.json();
  assert.strictEqual(body.found, true);
  assert.strictEqual(body.pokemon.en, 'Pikachu');
  assert.strictEqual(body.pokemon.ja, 'ピカチュウ');
  assert.strictEqual(body.direction, 'jp');

  const missing = await get('/translate?q=notapokemon&format=json');
  assert.strictEqual(missing.status, 404);
  assert.strictEqual((await missing.json()).found, false);
});

test('text replies stay 200 so chat bots post them', async () => {
  const notFound = await get('/translate?q=notapokemon');
  assert.strictEqual(notFound.status, 200);
  assert.match(await notFound.text(), /^No Pokémon found/);
  const empty = await get('/translate');
  assert.strictEqual(empty.status, 200);
  assert.match(await empty.text(), /^Usage/);
});

test('bad input is rejected or cleaned', async () => {
  assert.strictEqual((await get('/translate?q=pikachu&dir=fr')).status, 400);
  assert.strictEqual((await get('/nope')).status, 404);
  assert.strictEqual((await fetch(`${base}/translate?q=x`, { method: 'POST' })).status, 405);
  // Leading "/" or "." could make a bot run a Twitch command, and newlines could split messages.
  assert.strictEqual(cleanForChat('/ban someone'), 'ban someone');
  assert.strictEqual(cleanForChat('.timeout\nx'), 'timeout x');
  const reply = await (await get(`/translate?q=${encodeURIComponent('/ban\nfoo')}`)).text();
  assert.ok(!reply.startsWith('/') && !reply.includes('\n'));
});

test('CORS header and health check', async () => {
  const res = await get('/health');
  assert.strictEqual(res.headers.get('access-control-allow-origin'), '*');
  const health = await res.json();
  assert.strictEqual(health.ok, true);
  assert.strictEqual(health.pokemon, 1025);
  assert.ok(health.ac > 5000);
});

test('set=ac translates Animal Crossing names; bad set is rejected', async () => {
  assert.strictEqual(await (await get('/translate?set=ac&q=tom+nook')).text(), 'Tom Nook → たぬきち (Tanukichi) · character');
  assert.strictEqual(await (await get(`/translate?set=acnh&q=${encodeURIComponent('マグロ')}`)).text(),
    'マグロ → Freckles (duck villager) / tuna (fish)');
  const body = await (await get('/translate?set=ac&q=sea%20bass&format=json')).json();
  assert.strictEqual(body.set, 'ac');
  assert.strictEqual(body.entry.ja, 'スズキ');
  assert.strictEqual(body.pokemon, undefined);
  assert.match(await (await get('/translate?set=ac')).text(), /^Usage: !ac/);
  assert.match(await (await get('/translate?set=ac&q=notathingatall')).text(), /^No Animal Crossing name found/);
  // Pokémon stays the default, and Pokémon names don't leak into Animal Crossing.
  assert.match(await (await get('/translate?q=pikachu')).text(), /ピカチュウ/);
  assert.strictEqual((await get('/translate?set=zelda&q=link')).status, 400);
});

test('rate limit returns 429 after the per-minute limit', async () => {
  const limited = createApp({ rateLimitPerMinute: 2 });
  await new Promise((r) => limited.listen(0, '127.0.0.1', r));
  const url = `http://127.0.0.1:${limited.address().port}/translate?q=pikachu`;
  const codes = [];
  for (let i = 0; i < 3; i++) codes.push((await fetch(url)).status);
  limited.close();
  assert.deepStrictEqual(codes, [200, 200, 429]);
});

// --- API keys ---------------------------------------------------------------
const { loadApiKeys } = require('../src/server');
const SE_KEY = 'se-test-key-0123456789abcdef';
const BOT_KEY = 'bot-test-key-0123456789abcdef';

test('loadApiKeys reads API_KEY_* and ignores short keys', () => {
  const keys = loadApiKeys({ API_KEY_STREAMELEMENTS: SE_KEY, API_KEY_COLLAB_BOT: BOT_KEY, API_KEY_SHORT: 'abc', OTHER: 'x' });
  assert.deepStrictEqual(keys.map((k) => k.client).sort(), ['collab_bot', 'streamelements']);
});

test('with keys set, /translate needs a valid key; /health stays open', async () => {
  const keyed = createApp({ rateLimitPerMinute: 0, apiKeys: loadApiKeys({ API_KEY_STREAMELEMENTS: SE_KEY, API_KEY_COLLAB_BOT: BOT_KEY }) });
  await new Promise((r) => keyed.listen(0, '127.0.0.1', r));
  const b = `http://127.0.0.1:${keyed.address().port}`;
  try {
    const none = await fetch(`${b}/translate?q=pikachu`);
    assert.strictEqual(none.status, 401);
    assert.match(await none.text(), /Unauthorized/);
    assert.strictEqual((await fetch(`${b}/translate?q=pikachu&key=wrong-key-0123456789`)).status, 401);
    assert.strictEqual((await fetch(`${b}/translate?q=pikachu&format=json`)).status, 401);

    // StreamElements style: key in the URL
    const viaQuery = await fetch(`${b}/translate?key=${SE_KEY}&q=pikachu`);
    assert.strictEqual(viaQuery.status, 200);
    assert.match(await viaQuery.text(), /ピカチュウ/);
    // Custom bot style: key in a header
    assert.strictEqual((await fetch(`${b}/translate?q=pikachu`, { headers: { Authorization: `Bearer ${BOT_KEY}` } })).status, 200);
    assert.strictEqual((await fetch(`${b}/translate?q=pikachu`, { headers: { 'X-API-Key': BOT_KEY } })).status, 200);

    assert.strictEqual((await fetch(`${b}/health`)).status, 200);
  } finally {
    keyed.close();
  }
});

test('rate limits apply per key, and failed attempts per IP', async () => {
  const keyed = createApp({ rateLimitPerMinute: 2, apiKeys: loadApiKeys({ API_KEY_A: SE_KEY, API_KEY_B: BOT_KEY }) });
  await new Promise((r) => keyed.listen(0, '127.0.0.1', r));
  const b = `http://127.0.0.1:${keyed.address().port}/translate?q=pikachu`;
  const status = async (k) => (await fetch(k ? `${b}&key=${k}` : b)).status;
  try {
    assert.deepStrictEqual([await status(SE_KEY), await status(SE_KEY), await status(SE_KEY)], [200, 200, 429]);
    assert.strictEqual(await status(BOT_KEY), 200); // a different key has its own limit
    assert.deepStrictEqual([await status(), await status(), await status()], [401, 401, 429]);
  } finally {
    keyed.close();
  }
});

test('clientIp: proxy headers only when trusted; last X-Forwarded-For entry wins', () => {
  const { clientIp } = require('../src/server');
  const req = (headers) => ({ headers, socket: { remoteAddress: '10.0.0.1' } });
  assert.strictEqual(clientIp(req({ 'x-forwarded-for': '1.1.1.1' }), false), '10.0.0.1');
  assert.strictEqual(clientIp(req({ 'x-forwarded-for': '6.6.6.6, 2.2.2.2' }), true), '2.2.2.2');
  assert.strictEqual(clientIp(req({ 'fly-client-ip': '3.3.3.3', 'x-forwarded-for': '2.2.2.2' }), true), '3.3.3.3');
  assert.strictEqual(clientIp(req({}), true), '10.0.0.1');
});

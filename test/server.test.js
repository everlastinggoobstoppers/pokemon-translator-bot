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
  assert.deepStrictEqual(await res.json(), { ok: true, pokemon: 1025 });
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

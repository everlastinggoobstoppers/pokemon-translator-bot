// HTTP API for Pokémon and Animal Crossing name translation, so any chat bot can use it without Twitch credentials.
//
//   GET /translate?q=<name>[&set=pokemon|ac][&dir=auto|jp|en][&format=text|json]
//   GET /health
//
// set picks the name list: pokemon (the default) or ac (Animal Crossing).
//
// Plain text (the default) is ready to post in chat, which suits Nightbot/StreamElements urlfetch.
// JSON gives structured data for custom bots.
//
// API keys: every environment variable named API_KEY_<CLIENT> holds one client's key, e.g.
// API_KEY_STREAMELEMENTS. When at least one is set, /translate requires a key, sent as
// "Authorization: Bearer <key>", an "X-API-Key" header, or a "key" query parameter (for bots
// like StreamElements that can only fetch a URL). With no keys set, the API is open.
const http = require('http');
const crypto = require('crypto');
const { sets } = require('./translator');

const sha256 = (s) => crypto.createHash('sha256').update(String(s)).digest();

/** Reads API_KEY_<CLIENT> variables into [{ client, hash }]. Keys shorter than 16 chars are ignored. */
function loadApiKeys(env = process.env) {
  const keys = [];
  for (const [name, value] of Object.entries(env)) {
    const m = /^API_KEY_([A-Z0-9_]+)$/.exec(name);
    if (!m || !value) continue;
    if (value.length < 16) {
      console.warn(`Ignoring ${name}: keys must be at least 16 characters.`);
      continue;
    }
    keys.push({ client: m[1].toLowerCase(), hash: sha256(value) });
  }
  return keys;
}

/** Returns the client name for a valid key, or null. Compares hashes in constant time. */
function findClient(keys, presented) {
  if (!presented) return null;
  const h = sha256(presented);
  let found = null;
  for (const k of keys) if (crypto.timingSafeEqual(h, k.hash)) found = k.client;
  return found;
}

function keyFromRequest(req, url) {
  const auth = req.headers.authorization || '';
  if (/^Bearer\s+/i.test(auth)) return auth.replace(/^Bearer\s+/i, '').trim();
  return req.headers['x-api-key'] || url.searchParams.get('key') || '';
}

const MAX_QUERY = 100;
const DIRECTIONS = new Set(['auto', 'jp', 'en']);
const ALIASES = { ja: 'jp', japanese: 'jp', english: 'en' };
const SET_ALIASES = {
  pokemon: 'pokemon', poke: 'pokemon', pkmn: 'pokemon',
  ac: 'ac', acnh: 'ac', animalcrossing: 'ac', 'animal-crossing': 'ac',
};
const SET_TEXT = {
  pokemon: { usage: 'Usage: !poke <Pokémon name>, e.g. !poke ピカチュウ or !poke Charizard', missing: 'No Pokémon found' },
  ac: { usage: 'Usage: !ac <Animal Crossing name>, e.g. !ac たぬきち or !ac sea bass', missing: 'No Animal Crossing name found' },
};

// Remove control characters and line breaks, and anything that could make a chat bot run a
// Twitch command (messages starting with "/" or "."), then trim to a safe length.
function cleanForChat(s, max = MAX_QUERY) {
  return String(s).replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/^[\s/.]+/, '').trim().slice(0, max);
}

/** Fixed-window rate limiter keyed by client IP. */
function createRateLimiter(limitPerMinute) {
  const hits = new Map();
  const sweep = setInterval(() => {
    const cutoff = Date.now() - 60_000;
    for (const [ip, w] of hits) if (w.start < cutoff) hits.delete(ip);
  }, 60_000);
  sweep.unref();
  return (ip) => {
    if (!limitPerMinute) return true;
    const now = Date.now();
    const w = hits.get(ip);
    if (!w || now - w.start >= 60_000) { hits.set(ip, { start: now, count: 1 }); return true; }
    w.count += 1;
    return w.count <= limitPerMinute;
  };
}

/**
 * The caller's IP for rate limiting. Behind a reverse proxy or hosting platform (TRUST_PROXY=1),
 * use the address the proxy reports: Fly-Client-IP on Fly.io, otherwise the last X-Forwarded-For
 * entry (the one the proxy itself added; earlier entries can be faked by the caller).
 */
function clientIp(req, trustProxy) {
  if (trustProxy) {
    if (req.headers['fly-client-ip']) return req.headers['fly-client-ip'];
    const xff = String(req.headers['x-forwarded-for'] || '').split(',').map((s) => s.trim()).filter(Boolean);
    if (xff.length) return xff[xff.length - 1];
  }
  return req.socket.remoteAddress || 'unknown';
}

function createApp({ rateLimitPerMinute = 120, trustProxy = false, apiKeys = [] } = {}) {
  const allow = createRateLimiter(rateLimitPerMinute);
  const usage = new Map(); // client → requests since start, logged hourly so you can see who uses it
  if (apiKeys.length) {
    const t = setInterval(() => {
      if (!usage.size) return;
      console.log('Requests in the last hour by client:', Object.fromEntries(usage));
      usage.clear();
    }, 60 * 60 * 1000);
    t.unref();
  }

  return http.createServer((req, res) => {
    const send = (status, body, type = 'text/plain; charset=utf-8') => {
      res.writeHead(status, {
        'Content-Type': type,
        'Access-Control-Allow-Origin': '*',
        'Cache-Control': status === 200 ? 'private, max-age=86400' : 'no-store',
        'X-Content-Type-Options': 'nosniff',
      });
      res.end(req.method === 'HEAD' ? undefined : body);
    };
    const sendJson = (status, obj) => send(status, JSON.stringify(obj), 'application/json; charset=utf-8');

    if (req.method === 'OPTIONS') {
      res.writeHead(204, { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS' });
      res.end();
      return;
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') return send(405, 'Method not allowed');

    let url;
    try { url = new URL(req.url, 'http://localhost'); } catch { return send(400, 'Bad request'); }

    if (url.pathname === '/health') return sendJson(200, { ok: true, pokemon: sets.pokemon.count, ac: sets.ac.count });
    if (url.pathname === '/') {
      return send(200, `Pokémon and Animal Crossing EN⇄JP translator API (${sets.pokemon.count} Pokémon, ${sets.ac.count} Animal Crossing names).\n`
        + 'GET /translate?q=<name>[&set=pokemon|ac][&dir=auto|jp|en][&format=text|json] (API key may be required)\n'
        + 'Source: https://github.com/everlastinggoobstoppers/pokemon-translator-bot\n');
    }
    if (url.pathname !== '/translate') return send(404, 'Not found. Try /translate?q=pikachu');

    const ip = clientIp(req, trustProxy);
    const json = url.searchParams.get('format') === 'json';
    const tooMany = () => {
      res.setHeader('Retry-After', '60');
      return json ? sendJson(429, { error: 'rate_limited' }) : send(429, 'Too many requests, try again in a minute.');
    };

    // With keys configured, valid clients are rate-limited per key (bots like StreamElements share
    // IPs between channels); failed attempts count against the caller's IP to slow guessing.
    let bucket = `ip:${ip}`;
    if (apiKeys.length) {
      const client = findClient(apiKeys, keyFromRequest(req, url));
      if (!client) {
        if (!allow(bucket)) return tooMany();
        return json ? sendJson(401, { error: 'unauthorized' }) : send(401, 'Unauthorized: missing or invalid API key');
      }
      bucket = `client:${client}`;
      usage.set(client, (usage.get(client) || 0) + 1);
    }
    if (!allow(bucket)) return tooMany();

    const q = cleanForChat(url.searchParams.get('q') || '');
    let dir = (url.searchParams.get('dir') || 'auto').toLowerCase();
    dir = ALIASES[dir] || dir;
    if (!DIRECTIONS.has(dir)) {
      return json ? sendJson(400, { error: 'bad_dir', allowed: [...DIRECTIONS] }) : send(400, 'dir must be auto, jp or en');
    }
    const set = SET_ALIASES[(url.searchParams.get('set') || 'pokemon').toLowerCase()];
    if (!set) {
      return json ? sendJson(400, { error: 'bad_set', allowed: Object.keys(sets) }) : send(400, 'set must be pokemon or ac');
    }
    if (!q) {
      // 200 for text so chat bots show the usage hint instead of an error.
      return json ? sendJson(400, { error: 'missing_q' }) : send(200, SET_TEXT[set].usage);
    }

    const result = sets[set].translateDetailed(q, dir);
    if (json) {
      if (!result) return sendJson(404, { query: q, set, found: false });
      const body = {
        query: q, set, found: true, exact: result.exact, direction: result.direction, text: result.text,
        entry: result.entry, matches: result.matches,
      };
      if (set === 'pokemon') body.pokemon = result.entry; // kept for clients written before set=ac
      return sendJson(200, body);
    }
    // Text replies always return 200 so urlfetch-style bots post the message.
    return send(200, result ? result.text : `${SET_TEXT[set].missing} for "${cleanForChat(q, 40)}" / 見つかりませんでした`);
  });
}

if (require.main === module) {
  const port = Number(process.env.PORT || 8080);
  const apiKeys = loadApiKeys();
  const app = createApp({
    rateLimitPerMinute: Number(process.env.RATE_LIMIT_PER_MIN ?? 120),
    trustProxy: Boolean(process.env.FLY_APP_NAME) || process.env.TRUST_PROXY === '1',
    apiKeys,
  });
  app.listen(port, () => {
    console.log(`Pokémon translator API listening on :${port}`);
    console.log(apiKeys.length
      ? `API keys required. Allowed clients: ${apiKeys.map((k) => k.client).join(', ')}`
      : 'WARNING: no API_KEY_* variables set, so /translate is open to anyone.');
  });
  const stop = () => app.close(() => process.exit(0));
  process.on('SIGTERM', stop);
  process.on('SIGINT', stop);
}

module.exports = { createApp, cleanForChat, loadApiKeys, clientIp };

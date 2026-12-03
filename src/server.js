// HTTP API for Pokémon name translation, so any chat bot can use it without Twitch credentials.
//
//   GET /translate?q=<name>[&dir=auto|jp|en][&format=text|json]
//   GET /health
//
// Plain text (the default) is ready to post in chat, which suits Nightbot/StreamElements urlfetch.
// JSON gives structured data for custom bots.
const http = require('http');
const { translateDetailed, count } = require('./translator');

const MAX_QUERY = 100;
const DIRECTIONS = new Set(['auto', 'jp', 'en']);
const ALIASES = { ja: 'jp', japanese: 'jp', english: 'en' };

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

function createApp({ rateLimitPerMinute = 120, trustProxy = false } = {}) {
  const allow = createRateLimiter(rateLimitPerMinute);

  return http.createServer((req, res) => {
    const send = (status, body, type = 'text/plain; charset=utf-8') => {
      res.writeHead(status, {
        'Content-Type': type,
        'Access-Control-Allow-Origin': '*',
        'Cache-Control': status === 200 ? 'public, max-age=86400' : 'no-store',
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

    if (url.pathname === '/health') return sendJson(200, { ok: true, pokemon: count });
    if (url.pathname === '/') {
      return send(200, `Pokémon EN⇄JP translator API (${count} Pokémon).\n`
        + 'GET /translate?q=<name>[&dir=auto|jp|en][&format=text|json]\n'
        + 'Source: https://github.com/everlastinggoobstoppers/pokemon-translator-bot\n');
    }
    if (url.pathname !== '/translate') return send(404, 'Not found. Try /translate?q=pikachu');

    // Behind Fly.io the real client IP is in Fly-Client-IP; elsewhere use the socket address.
    const ip = (trustProxy && req.headers['fly-client-ip']) || req.socket.remoteAddress || 'unknown';
    const json = url.searchParams.get('format') === 'json';
    if (!allow(ip)) {
      res.setHeader('Retry-After', '60');
      return json ? sendJson(429, { error: 'rate_limited' }) : send(429, 'Too many requests, try again in a minute.');
    }

    const q = cleanForChat(url.searchParams.get('q') || '');
    let dir = (url.searchParams.get('dir') || 'auto').toLowerCase();
    dir = ALIASES[dir] || dir;
    if (!DIRECTIONS.has(dir)) {
      return json ? sendJson(400, { error: 'bad_dir', allowed: [...DIRECTIONS] }) : send(400, 'dir must be auto, jp or en');
    }
    if (!q) {
      // 200 for text so chat bots show the usage hint instead of an error.
      return json ? sendJson(400, { error: 'missing_q' }) : send(200, 'Usage: !poke <Pokémon name>, e.g. !poke ピカチュウ or !poke Charizard');
    }

    const result = translateDetailed(q, dir);
    if (json) {
      return result
        ? sendJson(200, { query: q, found: true, exact: result.exact, direction: result.direction, text: result.text, pokemon: result.pokemon })
        : sendJson(404, { query: q, found: false });
    }
    // Text replies always return 200 so urlfetch-style bots post the message.
    return send(200, result ? result.text : `No Pokémon found for "${cleanForChat(q, 40)}" / 見つかりませんでした`);
  });
}

if (require.main === module) {
  const port = Number(process.env.PORT || 8080);
  const app = createApp({
    rateLimitPerMinute: Number(process.env.RATE_LIMIT_PER_MIN ?? 120),
    trustProxy: Boolean(process.env.FLY_APP_NAME) || process.env.TRUST_PROXY === '1',
  });
  app.listen(port, () => console.log(`Pokémon translator API listening on :${port}`));
  const stop = () => app.close(() => process.exit(0));
  process.on('SIGTERM', stop);
  process.on('SIGINT', stop);
}

module.exports = { createApp, cleanForChat };

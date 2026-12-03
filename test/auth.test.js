const test = require('node:test');
const assert = require('node:assert');
const http = require('node:http');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

// Fake Twitch token endpoint: rotates the refresh token on each call, rejects "revoked".
let calls = 0;
const server = http.createServer((req, res) => {
  let body = '';
  req.on('data', (c) => { body += c; });
  req.on('end', () => {
    const p = new URLSearchParams(body);
    calls++;
    res.setHeader('Content-Type', 'application/json');
    if (p.get('refresh_token') === 'revoked' || p.get('client_secret') !== 'secret') {
      res.statusCode = 400;
      res.end(JSON.stringify({ status: 400, message: 'Invalid refresh token' }));
      return;
    }
    setTimeout(() => res.end(JSON.stringify({
      access_token: `access-${calls}`, refresh_token: `refresh-${calls}`, expires_in: 14400,
    })), 20);
  });
});

let TokenManager;
let dir;
test.before(async () => {
  await new Promise((r) => server.listen(0, r));
  process.env.TWITCH_TOKEN_URL = `http://127.0.0.1:${server.address().port}/oauth2/token`;
  ({ TokenManager } = require('../src/auth'));
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tok-'));
});
test.after(() => server.close());
test.beforeEach(() => { calls = 0; });

const make = (file, refreshToken = 'start') => new TokenManager({ clientId: 'id', clientSecret: 'secret', refreshToken, file });

test('refreshes on first use, then reuses the cached token', async () => {
  const m = make(path.join(dir, 'a.json'));
  assert.strictEqual(await m.getToken(), 'access-1');
  assert.strictEqual(await m.getToken(), 'access-1');
  assert.strictEqual(calls, 1);
});

test('saves the rotated refresh token and loads it on restart', async () => {
  const file = path.join(dir, 'b.json');
  await make(file).getToken();
  const saved = JSON.parse(fs.readFileSync(file, 'utf8'));
  assert.strictEqual(saved.refreshToken, 'refresh-1');
  assert.strictEqual(fs.statSync(file).mode & 0o777, 0o600);
  const restarted = make(file, 'stale-env-token');
  assert.strictEqual(restarted.refreshToken, 'refresh-1');
  assert.strictEqual(await restarted.getToken(), 'access-1'); // still valid, no new request
  assert.strictEqual(calls, 1);
});

test('refreshes again when the token is about to expire', async () => {
  const m = make(path.join(dir, 'c.json'));
  await m.getToken();
  m.expiresAt = Date.now() + 60 * 1000; // 1 minute left
  assert.strictEqual(await m.getToken(), 'access-2');
});

test('simultaneous callers share one refresh request', async () => {
  const m = make(path.join(dir, 'd.json'));
  const results = await Promise.all([m.getToken(), m.getToken(), m.getToken()]);
  assert.deepStrictEqual(results, ['access-1', 'access-1', 'access-1']);
  assert.strictEqual(calls, 1);
});

test('a revoked refresh token gives a clear error', async () => {
  await assert.rejects(make(path.join(dir, 'e.json'), 'revoked').getToken(), /invalid or was revoked/);
});

// Keeps a Twitch user access token fresh using a refresh token.
// Twitch can issue a new refresh token on every refresh, so the latest pair is saved to disk.
const fs = require('fs');

const TOKEN_URL = process.env.TWITCH_TOKEN_URL || 'https://id.twitch.tv/oauth2/token';
const EARLY_REFRESH_MS = 5 * 60 * 1000; // refresh when less than 5 minutes remain

class TokenManager {
  constructor({ clientId, clientSecret, refreshToken, file }) {
    this.clientId = clientId;
    this.clientSecret = clientSecret;
    this.refreshToken = refreshToken;
    this.file = file;
    this.accessToken = null;
    this.expiresAt = 0;
    this.inFlight = null;

    // A saved file is newer than the refresh token in .env, because tokens rotate.
    if (file && fs.existsSync(file)) {
      try {
        const saved = JSON.parse(fs.readFileSync(file, 'utf8'));
        Object.assign(this, {
          accessToken: saved.accessToken || null,
          refreshToken: saved.refreshToken || this.refreshToken,
          expiresAt: saved.expiresAt || 0,
        });
      } catch (err) {
        console.warn(`Ignoring unreadable token file ${file}: ${err.message}`);
      }
    }
    if (!this.refreshToken) throw new Error('No refresh token: set TWITCH_REFRESH_TOKEN.');
  }

  /** Returns a valid access token, refreshing first if it is missing or about to expire. */
  async getToken() {
    if (this.accessToken && Date.now() < this.expiresAt - EARLY_REFRESH_MS) return this.accessToken;
    return this.refresh();
  }

  refresh() {
    // Share one request if several callers ask at once.
    if (!this.inFlight) this.inFlight = this._refresh().finally(() => { this.inFlight = null; });
    return this.inFlight;
  }

  async _refresh() {
    const res = await fetch(TOKEN_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'refresh_token',
        refresh_token: this.refreshToken,
        client_id: this.clientId,
        client_secret: this.clientSecret,
      }),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      const hint = res.status === 400 || res.status === 401
        ? ' The refresh token is invalid or was revoked. Get a new one with: twitch token -u -s "chat:read chat:edit"'
        : '';
      throw new Error(`Token refresh failed (${res.status}): ${body.message || 'unknown error'}.${hint}`);
    }
    this.accessToken = body.access_token;
    this.refreshToken = body.refresh_token || this.refreshToken;
    this.expiresAt = Date.now() + (body.expires_in || 3600) * 1000;
    this._save();
    console.log(`Refreshed Twitch token, valid until ${new Date(this.expiresAt).toLocaleString()}`);
    return this.accessToken;
  }

  _save() {
    if (!this.file) return;
    const data = { accessToken: this.accessToken, refreshToken: this.refreshToken, expiresAt: this.expiresAt };
    fs.writeFileSync(this.file, JSON.stringify(data, null, 2), { mode: 0o600 });
  }
}

module.exports = { TokenManager };

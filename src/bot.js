require('dotenv').config({ quiet: true }); // quiet: no startup log line (dotenv 17+)
const path = require('path');
const tmi = require('tmi.js');
const { sets } = require('./translator');
const { TokenManager } = require('./auth');

const {
  TWITCH_USERNAME, TWITCH_OAUTH_TOKEN, TWITCH_CHANNELS,
  TWITCH_CLIENT_ID, TWITCH_CLIENT_SECRET, TWITCH_REFRESH_TOKEN,
} = process.env;
const TOKEN_FILE = process.env.TOKEN_FILE || path.join(__dirname, '..', 'tokens.json');

// Preferred: client ID + secret + refresh token, so the bot renews its own token.
// Fallback: a fixed TWITCH_OAUTH_TOKEN, which stops working once it expires.
const canRefresh = TWITCH_CLIENT_ID && TWITCH_CLIENT_SECRET && TWITCH_REFRESH_TOKEN;
if (!TWITCH_USERNAME || !TWITCH_CHANNELS || (!canRefresh && !TWITCH_OAUTH_TOKEN)) {
  console.error('Missing settings. Set TWITCH_USERNAME, TWITCH_CHANNELS, and either '
    + 'TWITCH_CLIENT_ID + TWITCH_CLIENT_SECRET + TWITCH_REFRESH_TOKEN (recommended) or TWITCH_OAUTH_TOKEN. '
    + 'See .env.example.');
  process.exit(1);
}
const tokens = canRefresh
  ? new TokenManager({
    clientId: TWITCH_CLIENT_ID,
    clientSecret: TWITCH_CLIENT_SECRET,
    refreshToken: TWITCH_REFRESH_TOKEN,
    file: TOKEN_FILE,
  })
  : null;
if (!tokens) console.warn('No refresh credentials set: the bot cannot reconnect once TWITCH_OAUTH_TOKEN expires.');
const COOLDOWN_MS = Number(process.env.COOLDOWN_SECONDS || 3) * 1000;

// Command → [name list, direction]. auto answers Japanese input in English and anything else in
// Japanese; jp always answers in Japanese; en always in English.
const COMMANDS = {
  '!poke': ['pokemon', 'auto'], '!pkmn': ['pokemon', 'auto'], '!ポケモン': ['pokemon', 'auto'],
  '!jp': ['pokemon', 'jp'], '!ja': ['pokemon', 'jp'], '!en': ['pokemon', 'en'],
  '!英語': ['pokemon', 'en'], '!日本語': ['pokemon', 'jp'],
  '!ac': ['ac', 'auto'], '!どうぶつ': ['ac', 'auto'], '!どう森': ['ac', 'auto'],
  '!acjp': ['ac', 'jp'], '!acen': ['ac', 'en'],
};
const NOUN = { pokemon: 'Pokémon', ac: 'Animal Crossing name' };

const client = new tmi.Client({
  options: { skipUpdatingEmotesets: true },
  // tmi.js calls this on every (re)connect, so each reconnect gets a fresh token.
  identity: { username: TWITCH_USERNAME, password: tokens ? () => tokens.getToken() : TWITCH_OAUTH_TOKEN },
  channels: TWITCH_CHANNELS.split(',').map((c) => c.trim()).filter(Boolean),
});

const lastUsed = new Map(); // `${channel}:${user}` → timestamp

client.on('message', (channel, tags, message, self) => {
  if (self) return;
  const text = message.trim().normalize('NFKC');
  const [cmd, ...rest] = text.split(/\s+/);
  const command = cmd.toLowerCase();

  if (command === '!pokehelp') {
    client.say(channel, `Pokémon EN⇄JP translator (${sets.pokemon.count} Pokémon): !poke <name>, !jp <name>, !en <名前>. Accepts English, カタカナ, ひらがな, romaji or dex number. Animal Crossing: !achelp`);
    return;
  }
  if (command === '!achelp') {
    client.say(channel, `Animal Crossing EN⇄JP translator (${sets.ac.count} villagers, characters, critters and items): !ac <name>, !acjp <name>, !acen <名前>. Accepts English, カタカナ, ひらがな or romaji.`);
    return;
  }
  if (!COMMANDS[command]) return;
  const [set, direction] = COMMANDS[command];

  const user = tags.username;
  const isMod = tags.mod || tags.badges?.broadcaster === '1';
  const key = `${channel}:${user}`;
  if (!isMod && Date.now() - (lastUsed.get(key) || 0) < COOLDOWN_MS) return;
  lastUsed.set(key, Date.now());

  const query = rest.join(' ');
  if (!query) {
    client.say(channel, `@${tags['display-name']} usage: ${cmd} <${NOUN[set].toLowerCase()}>`);
    return;
  }
  const result = sets[set].translate(query, direction);
  client.say(channel, result
    ? `@${tags['display-name']} ${result}`
    : `@${tags['display-name']} couldn't find a ${NOUN[set]} called "${query.slice(0, 40)}" / 見つかりませんでした`);
});

client.on('connected', () => console.log(`Connected as ${TWITCH_USERNAME}, joined: ${TWITCH_CHANNELS}`));
client.connect().catch((err) => { console.error('Failed to connect:', err); process.exit(1); });

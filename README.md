# Pokémon & Animal Crossing EN ⇄ JP Translator for Twitch

[![tests](../../actions/workflows/test.yml/badge.svg)](../../actions/workflows/test.yml)

Translates Pokémon names between English and Japanese in Twitch chat, for streams with viewers from both languages. Type `!poke ピカチュウ` and it answers `Pikachu`; type `!poke Charizard` and it answers `リザードン (Rizādon / Lizardon)`.

It covers all 1025 Pokémon, using names from Bulbapedia's [List of Japanese Pokémon names](https://bulbapedia.bulbagarden.net/wiki/List_of_Japanese_Pok%C3%A9mon_names). Names are looked up in a table rather than machine-translated, because Pokémon have different official names in each language. No paid APIs are needed.

It also translates [Animal Crossing](#animal-crossing) names: villagers, special characters, fish, bugs, sea creatures, fossils, art and items. Type `!ac たぬきち` and it answers `Tom Nook`.

There are two ways to use it:

- **Web API (recommended if you already have a bot):** run a small web service and add a `!poke` command to the bot you already use: [StreamElements](#streamelements), [Nightbot](#nightbot) or [your own JavaScript bot](#your-own-javascript-bot). The service never logs in to Twitch, so it needs no Twitch credentials.
- **Standalone chat bot:** run the included Twitch bot, which joins chat with its own account. See [Standalone Twitch bot](#standalone-twitch-bot).

## Chat commands

| Command | What it does | Example | Reply |
|---|---|---|---|
| `!poke <name>` / `!pkmn` / `!ポケモン` | Detects the input language. Japanese input gets English back; anything else gets Japanese back. | `!poke ピカチュウ` | `ピカチュウ → Pikachu #0025` |
| `!jp <name>` / `!ja` / `!日本語` | Always replies with the Japanese name | `!jp Charizard` | `Charizard → リザードン (Rizādon / Lizardon) #0006` |
| `!en <name>` / `!英語` | Always replies with the English name | `!en ふしぎだね` | `フシギダネ → Bulbasaur #0001` |
| `!pokehelp` | Shows usage | | |

### Animal Crossing

| Command | What it does | Example | Reply |
|---|---|---|---|
| `!ac <name>` / `!どうぶつ` / `!どう森` | Detects the input language, like `!poke` | `!ac sea bass` | `sea bass → スズキ · fish` |
| `!acjp <name>` | Always replies with the Japanese name | `!acjp Goose` | `Goose → ケンタ (Kenta) · chicken villager` |
| `!acen <name>` | Always replies with the English name | `!acen たぬきち` | `たぬきち → Tom Nook (character)` |
| `!achelp` | Shows usage | | |

It covers 5744 names: every villager and special character from all games (with rōmaji), plus New Horizons fish, bugs, sea creatures, fossils, art, furniture, clothing and other items. Some Japanese names belong to more than one thing, and the reply lists each: `!ac マグロ` answers `マグロ → Freckles (duck villager) / tuna (fish)`.

The name forms below work the same way, except for dex numbers.

Names can be typed in any of these forms:

- English: `Mr. Mime`, `mr mime`, `flabebe`
- Katakana, hiragana or half-width katakana: `ピカチュウ`, `ぴかちゅう`, `ﾋﾟｶﾁｭｳ`
- Hepburn romaji, with or without long vowels: `Rizādon`, `rizadon`, `pikachuu`
- Trademarked romaji: `Lizardon`, `Kamex`
- Pokédex number: `25`, `#0006`
- Names with small typos, such as `charzard`. The bot still finds the Pokémon and adds "(did you mean this?)" to the reply.

In the standalone bot, each user has a cooldown (3 seconds by default) that mods and the broadcaster skip. With the web API, cooldowns are set in your own bot (StreamElements and Nightbot have their own cooldown settings).

## Web API

### Endpoints

`GET /translate?q=<name>`

| Parameter | Values | Default |
|---|---|---|
| `q` | Any name form listed above, URL-encoded | required |
| `set` | `pokemon` or `ac` (Animal Crossing; `acnh` and `animalcrossing` also work) | `pokemon` |
| `dir` | `auto` (Japanese input → English, anything else → Japanese), `jp`, `en` | `auto` |
| `format` | `text` (chat-ready reply) or `json` | `text` |
| `key` | The client's API key, for bots that can only fetch a URL (see [API keys](#api-keys)) | |

```
GET /translate?q=%E3%83%94%E3%82%AB%E3%83%81%E3%83%A5%E3%82%A6
ピカチュウ → Pikachu #0025

GET /translate?q=6&format=json
{"query":"6","set":"pokemon","found":true,"exact":true,"direction":"jp","text":"Charizard → リザードン (Rizādon / Lizardon) #0006",
 "entry":{"id":6,"en":"Charizard","ja":"リザードン","romaji":"Rizādon","trademark":"Lizardon"},"matches":[…],"pokemon":{…same as entry}}

GET /translate?set=ac&q=goose
Goose → ケンタ (Kenta) · chicken villager
```

In JSON, `entry` is the best match and `matches` lists every entry with that exact name. Pokémon results also keep the older `pokemon` field.

- Text replies always return HTTP 200, including "not found" and usage messages, so chat bots post them instead of an error.
- JSON returns 404 when nothing matches, and 400 for a missing `q` or a bad `dir` or `set`.
- Replies never start with `/` or `.` and never contain line breaks, so a bot can't be tricked into running a Twitch command.
- Each API key, or each IP address when no keys are set, gets 120 requests per minute (`RATE_LIMIT_PER_MIN`). Past that, it returns HTTP 429.
- `GET /health` returns `{"ok":true,"pokemon":1025,"ac":5744}`.

Run it locally with `npm run start:api` (port 8080, or set `PORT`).

### API keys

When any `API_KEY_<CLIENT>` environment variable is set, `/translate` only answers requests with a valid key. Give each client (each bot that may use the API) its own key, for example `API_KEY_STREAMELEMENTS` and `API_KEY_MY_BOT`. Then you can replace or revoke one key without affecting the others. With no keys set, the API is open to anyone.

A client sends its key in one of these ways:
- `Authorization: Bearer <key>` header (preferred: keeps the key out of the URL)
- `X-API-Key: <key>` header
- `key=<key>` in the URL, for bots like StreamElements and Nightbot that can't set headers

Requests without a valid key get HTTP 401 (`Unauthorized: missing or invalid API key`). `/health` and `/` stay open.

**Creating a key:** any long random string works (at least 16 characters; shorter keys are ignored). For example:
```bash
openssl rand -hex 24
```
Set it as an environment variable or secret on your host, and keep a copy in your password manager: many hosts never show secret values again once they're set.

- **Add or replace** a key: set `API_KEY_<CLIENT>` and restart the API.
- **Revoke** a key: remove that variable and restart.
- Each client's request count is logged hourly, so you can see which clients use the API.

### StreamElements

In the StreamElements dashboard, go to **Chatbot → Chat commands → Custom commands → Add new command**. Replace `your-api.example.com` with your API's address and `YOUR_KEY` with the key you created for StreamElements. Leave out `key=YOUR_KEY&` if your API has no keys.

| Command | Response |
|---|---|
| `poke` | `${customapi.https://your-api.example.com/translate?key=YOUR_KEY&q=${queryescape ${1:}}}` |
| `jp` | `${customapi.https://your-api.example.com/translate?key=YOUR_KEY&dir=jp&q=${queryescape ${1:}}}` |
| `en` | `${customapi.https://your-api.example.com/translate?key=YOUR_KEY&dir=en&q=${queryescape ${1:}}}` |
| `ac` | `${customapi.https://your-api.example.com/translate?key=YOUR_KEY&set=ac&q=${queryescape ${1:}}}` |

`${1:}` is everything typed after the command, and `${queryescape …}` URL-encodes it. To mention the viewer, start the response with `${user} `. Set a cooldown in the command's settings.

Viewers only see the reply, never the key. Anyone you've made a dashboard editor can see the key in the command. StreamElements also has a public command list for each channel: open it while logged out and check that it doesn't show the response text, or hide these commands from it.

### Nightbot

```
!addcom !poke $(urlfetch https://your-api.example.com/translate?key=YOUR_KEY&q=$(querystring))
```

For `!jp` and `!en`, add `dir=jp&` or `dir=en&` before `q=`. For `!ac`, add `set=ac&`. Leave out `key=YOUR_KEY&` if your API has no keys.

### Your own JavaScript bot

[`examples/js-bot-command.js`](examples/js-bot-command.js) has a dependency-free `pokemonCommandReply(message)` function to copy into your bot. It handles `!poke`, `!pkmn`, `!jp`, `!en`, `!ac`, `!acjp` and `!acen`, and returns `null` for other messages. It includes a tmi.js usage example. Set `POKE_API_URL` to your API's `/translate` address and `POKE_API_KEY` to the bot's key; the key is sent in a header, not the URL. Keep the key in your bot's `.env` or secret store, not in its code.

```js
const reply = await pokemonCommandReply(message);
if (reply) client.say(channel, `@${tags['display-name']} ${reply}`);
```

### Running the web API

The API is a single Node.js process (Node 18 or newer) with no dependencies beyond Node itself. You can run it anywhere that runs Node or Docker: a home server or Raspberry Pi, a small VPS, or a hosting platform.

**With Node:**
```bash
npm install --omit=dev
```
```bash
npm run start:api
```

**With Docker** (the image starts the chat bot by default, so give it the API command):
```bash
docker build -t pokemon-translator .
```
```bash
docker run -d --restart unless-stopped -p 8080:8080 -e API_KEY_STREAMELEMENTS=… pokemon-translator node src/server.js
```

Settings, all environment variables:

| Variable | What it does | Default |
|---|---|---|
| `PORT` | Port to listen on | `8080` |
| `API_KEY_<CLIENT>` | One per client; see [API keys](#api-keys) | none (API open) |
| `RATE_LIMIT_PER_MIN` | Requests per minute per key, or per IP without keys. `0` turns it off | `120` |
| `TRUST_PROXY` | Set to `1` behind a reverse proxy or hosting platform, so rate limits use the visitor's IP from `X-Forwarded-For` instead of the proxy's | off |

Chat bots fetch the API over the internet, so it needs a public HTTPS address. Most hosting platforms provide one. On your own server, put it behind a reverse proxy such as Caddy or nginx with a certificate, and set `TRUST_PROXY=1`.

Chat bots expect a quick reply. If your host stops idle apps, the first request after a quiet period can be slow or time out, so keep it running if you can.

**Hosting guides:** [Fly.io](docs/deploy-fly.md). Guides for other hosts are welcome as pull requests.

## Standalone Twitch bot

### Setup

1. **Create a bot account** on Twitch, or use your own account.
2. **Register an app** at <https://dev.twitch.tv/console> while logged in as the bot account. Use `http://localhost:3000` as the OAuth Redirect URL and choose the "Chat Bot" category. Note its **Client ID**, then click **New Secret** and note the **Client Secret**.
3. **Get a refresh token** with the [Twitch CLI](https://dev.twitch.tv/docs/cli/) ([install instructions](https://dev.twitch.tv/docs/cli/#installation)):
   ```bash
   twitch configure
   ```
   ```bash
   twitch token -u -s "chat:read chat:edit"
   ```
   Approve the request in the browser as the bot account. The command prints an access token and a **refresh token**; you need the refresh token. Treat both like passwords.
4. **Configure the bot:**
   ```bash
   cp .env.example .env
   ```
   Fill in `TWITCH_USERNAME`, `TWITCH_CHANNELS`, `TWITCH_CLIENT_ID`, `TWITCH_CLIENT_SECRET` and `TWITCH_REFRESH_TOKEN`.
5. **Install and run:**
   ```bash
   npm install
   ```
   ```bash
   npm start
   ```
   The bot renews its own login token and saves it to `tokens.json` (git ignores this file).
6. In your channel, type `/mod your_bot_account`. Twitch rate-limits messages from accounts that aren't mods more strictly.

### Running the bot 24/7

The bot needs no web address; it only connects out to Twitch. Run it anywhere that stays on, with Node or Docker:

```bash
docker build -t pokemon-translator .
```
```bash
docker run -d --restart unless-stopped --env-file .env -e TOKEN_FILE=/data/tokens.json -v pokemon-bot-data:/data pokemon-translator
```

- **Keep `TOKEN_FILE` on persistent storage**, like the `/data` volume above. Twitch may issue a new refresh token each time the bot renews its login, and the bot saves it there. If that file is lost, the bot falls back to the refresh token in its settings, which may no longer work.
- **Run only one copy.** Two copies would each reply to every command.
- If the logs say the refresh token is invalid or was revoked, get a new one (step 3), update `TWITCH_REFRESH_TOKEN`, delete the saved token file, and restart.

**Hosting guides:** [Fly.io](docs/deploy-fly.md#standalone-twitch-bot).

## Updating the name lists

`data/pokemon.json` is generated from Bulbapedia. Re-run this when new Pokémon are added:

```bash
npm run build-data
```

`data/animal-crossing.json` is generated from Nookipedia and the New Horizons data spreadsheet:

```bash
npm run build-ac-data
```

## Tests

```bash
npm test
```

## Files

- `src/translator.js`: name normalization, lookup, and fuzzy matching. It doesn't depend on Twitch, so you can reuse it in a Discord bot or elsewhere.
- `src/server.js`: the web API (no dependencies beyond Node)
- `src/bot.js`: the standalone Twitch chat bot (tmi.js), commands, and cooldowns
- `src/auth.js`: renews the Twitch login token with the refresh token and saves it
- `Dockerfile`: container image for the bot or the web API
- `docs/deploy-fly.md`, `fly.toml`, `fly.bot.toml`, `scripts/api-key.sh`: optional Fly.io hosting guide, configs and key helper
- `examples/js-bot-command.js`: adds `!poke` and `!ac` to an existing JavaScript bot via the web API
- `data/pokemon.json`: `{ id, en, ja, romaji, trademark }` for each Pokémon
- `data/animal-crossing.json`: `{ en, ja, romaji?, kind, species?, category?, aliases? }` for each Animal Crossing name
- `scripts/build-data.py`, `scripts/build-ac-data.py`: scripts that build the two name lists

## Contributing

Issues and pull requests are welcome; see [CONTRIBUTING.md](CONTRIBUTING.md). To report a security problem, see [SECURITY.md](SECURITY.md).

## License

- **Code:** [MIT](LICENSE)
- **Name data** (`data/pokemon.json`): derived from [Bulbapedia](https://bulbapedia.bulbagarden.net/), licensed [CC BY-NC-SA 2.5](data/LICENSE.md). Commercial use of the data isn't allowed.
- **Animal Crossing data** (`data/animal-crossing.json`): villager and character names from [Nookipedia](https://nookipedia.com/) ([CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)); critter and item names from the community [Data Spreadsheet for Animal Crossing New Horizons](https://docs.google.com/spreadsheets/d/13d_LAJPlxMa_DubPTuirkIV4DERBMXbrWQsmSh8ReK4) and its [Translations spreadsheet](https://docs.google.com/spreadsheets/d/1MMbsvDfu59OY9YBEAfHhFJ6O8vRTllNFgMrX7RBZuyI), via [Norviah/animal-crossing](https://github.com/Norviah/animal-crossing). See [data/LICENSE.md](data/LICENSE.md).

Pokémon and Pokémon character names are trademarks of Nintendo, Creatures Inc. and GAME FREAK inc. Animal Crossing and its names are trademarks of Nintendo. This is a fan project, not affiliated with or endorsed by them, Bulbapedia or Nookipedia.

# Pokémon EN ⇄ JP Translator for Twitch

[![tests](../../actions/workflows/test.yml/badge.svg)](../../actions/workflows/test.yml)

Translates Pokémon names between English and Japanese in Twitch chat, for streams with viewers from both languages. Type `!poke ピカチュウ` and it answers `Pikachu`; type `!poke Charizard` and it answers `リザードン (Rizādon / Lizardon)`.

It covers all 1025 Pokémon, using names from Bulbapedia's [List of Japanese Pokémon names](https://bulbapedia.bulbagarden.net/wiki/List_of_Japanese_Pok%C3%A9mon_names). Names are looked up in a table rather than machine-translated, because Pokémon have different official names in each language. No paid APIs are needed.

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
| `dir` | `auto` (Japanese input → English, anything else → Japanese), `jp`, `en` | `auto` |
| `format` | `text` (chat-ready reply) or `json` | `text` |
| `key` | The client's API key, for bots that can only fetch a URL (see [API keys](#api-keys)) | |

```
GET /translate?q=%E3%83%94%E3%82%AB%E3%83%81%E3%83%A5%E3%82%A6
ピカチュウ → Pikachu #0025

GET /translate?q=6&format=json
{"query":"6","found":true,"exact":true,"direction":"jp","text":"Charizard → リザードン (Rizādon / Lizardon) #0006",
 "pokemon":{"id":6,"en":"Charizard","ja":"リザードン","romaji":"Rizādon","trademark":"Lizardon"}}
```

- Text replies always return HTTP 200, including "not found" and usage messages, so chat bots post them instead of an error.
- JSON returns 404 when nothing matches, and 400 for a missing `q` or a bad `dir`.
- Replies never start with `/` or `.` and never contain line breaks, so a bot can't be tricked into running a Twitch command.
- Each API key, or each IP address when no keys are set, gets 120 requests per minute (`RATE_LIMIT_PER_MIN`). Past that, it returns HTTP 429.
- `GET /health` returns `{"ok":true,"pokemon":1025}`.

Run it locally with `npm run start:api` (port 8080, or set `PORT`).

### API keys

When any `API_KEY_<CLIENT>` environment variable is set, `/translate` only answers requests with a valid key. Each client (each bot that may use the API) gets its own key, so you can replace or revoke one without affecting the others. With no keys set, the API is open to anyone.

A client sends its key in one of these ways:
- `Authorization: Bearer <key>` header (preferred: keeps the key out of the URL)
- `X-API-Key: <key>` header
- `key=<key>` in the URL, for bots like StreamElements and Nightbot that can't set headers

Requests without a valid key get HTTP 401 (`Unauthorized: missing or invalid API key`). `/health` and `/` stay open.

**Managing keys on Fly.io** with [`scripts/api-key.sh`](scripts/api-key.sh):

```bash
scripts/api-key.sh add streamelements
```
```bash
scripts/api-key.sh list
```
```bash
scripts/api-key.sh rotate streamelements
```
```bash
scripts/api-key.sh revoke streamelements
```
```bash
scripts/api-key.sh show streamelements
```

- `add` and `rotate` create a random key, save it in 1Password as "Pokémon translator API key - <client> (<app>)", and set it as the Fly secret `API_KEY_<CLIENT>`. The app restarts with the new key in a few seconds.
- `list` shows which clients have keys, never the key values.
- `show` prints a key from 1Password, for example to set up a command or send it to a collaborator.
- Without the 1Password CLI, add `--print` before the command to print the new key once instead: `scripts/api-key.sh --print add streamelements`.
- Fly never shows secret values again once they're set, so keep the 1Password copy (or your own) to look a key up later.

Each key is also logged hourly with its request count (`fly logs`), so you can see which clients use the API.

### StreamElements

In the StreamElements dashboard, go to **Chatbot → Chat commands → Custom commands → Add new command**. Replace `your-app.fly.dev` with your deployment's address and `YOUR_KEY` with the StreamElements key (`scripts/api-key.sh show streamelements`). Leave out `key=YOUR_KEY&` if your API has no keys.

| Command | Response |
|---|---|
| `poke` | `${customapi.https://your-app.fly.dev/translate?key=YOUR_KEY&q=${queryescape ${1:}}}` |
| `jp` | `${customapi.https://your-app.fly.dev/translate?key=YOUR_KEY&dir=jp&q=${queryescape ${1:}}}` |
| `en` | `${customapi.https://your-app.fly.dev/translate?key=YOUR_KEY&dir=en&q=${queryescape ${1:}}}` |

`${1:}` is everything typed after the command, and `${queryescape …}` URL-encodes it. To mention the viewer, start the response with `${user} `. Set a cooldown in the command's settings.

Viewers only see the reply, never the key. Anyone you've made a dashboard editor can see the key in the command. StreamElements also has a public command list for each channel: open it while logged out and check that it doesn't show the response text, or hide these commands from it.

### Nightbot

```
!addcom !poke $(urlfetch https://your-app.fly.dev/translate?key=YOUR_KEY&q=$(querystring))
```

For `!jp` and `!en`, add `dir=jp&` or `dir=en&` before `q=`. Leave out `key=YOUR_KEY&` if your API has no keys.

### Your own JavaScript bot

[`examples/js-bot-command.js`](examples/js-bot-command.js) has a dependency-free `pokemonCommandReply(message)` function to copy into your bot. It handles `!poke`, `!pkmn`, `!jp` and `!en`, and returns `null` for other messages. It includes a tmi.js usage example. Set `POKE_API_URL` to your deployment's `/translate` address and `POKE_API_KEY` to the bot's key; the key is sent in a header, not the URL. Keep the key in your bot's `.env` or secret store, not in its code.

```js
const reply = await pokemonCommandReply(message);
if (reply) client.say(channel, `@${tags['display-name']} ${reply}`);
```

### Deploying the web API to Fly.io

`fly.toml` deploys the web API. It keeps one small machine running (`min_machines_running = 1`), so StreamElements and Nightbot never wait for a cold start. Set it to `0` to save money: the machine then stops when idle, and the first request after that takes about 1–2 seconds.

1. Install flyctl and log in:
   ```bash
   brew install flyctl
   ```
   ```bash
   fly auth login
   ```
2. **Choose your own app name.** App names are unique across all of Fly.io, and `pokemon-translator-bot` is already taken. Edit the `app` line in `fly.toml` (and in `fly.bot.toml` if you use it), then create the app:
   ```bash
   fly apps create your-app-name
   ```
   You can also change `primary_region` to a region near you (`fly platform regions` lists them).
3. Deploy:
   ```bash
   fly deploy
   ```
4. Add a key for each bot that will use it (see [API keys](#api-keys)), for example:
   ```bash
   scripts/api-key.sh add streamelements
   ```
5. Try it:
   ```bash
   curl -H "Authorization: Bearer $(scripts/api-key.sh show streamelements)" "https://your-app-name.fly.dev/translate?q=pikachu"
   ```

## Standalone Twitch bot

### Setup

1. **Create a bot account** on Twitch, or use your own account.
2. **Register an app** at <https://dev.twitch.tv/console> while logged in as the bot account. Use `http://localhost:3000` as the OAuth Redirect URL and choose the "Chat Bot" category. Note its **Client ID**, then click **New Secret** and note the **Client Secret**.
3. **Get a refresh token** with the [Twitch CLI](https://dev.twitch.tv/docs/cli/):
   ```bash
   brew install twitchdev/twitch/twitch-cli
   ```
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

### Deploying the standalone bot to Fly.io

`fly.bot.toml` runs the bot 24/7 as a background program with no website. The renewed token is saved on a 1 GB Fly volume (`/data`) so it survives restarts and deploys. Follow steps 1–2 of [Deploying the web API](#deploying-the-web-api-to-flyio), using `fly.bot.toml`, then:

1. Create the volume for the token file, in your `primary_region`:
   ```bash
   fly volumes create bot_data --size 1 --region sjc
   ```
2. Set your Twitch settings as Fly secrets. Run this yourself so your secrets stay out of chat logs and shell history you share:
   ```bash
   fly secrets set TWITCH_USERNAME=your_bot_account TWITCH_CHANNELS=your_channel TWITCH_CLIENT_ID=xxx TWITCH_CLIENT_SECRET=xxx TWITCH_REFRESH_TOKEN=xxx
   ```
3. Deploy:
   ```bash
   fly deploy --config fly.bot.toml
   ```
4. Check that it connected:
   ```bash
   fly logs
   ```
   Look for `Refreshed Twitch token` and `Connected as …`.

Run only one copy of the bot. Two copies would each reply to every command. The volume already limits it to one machine; `fly scale count 1` makes sure.

If the logs say the refresh token is invalid or was revoked, get a new one (step 3 of Setup) and run `fly secrets set TWITCH_REFRESH_TOKEN=…`. Then delete the saved token so the new one is used:
```bash
fly ssh console -C "rm /data/tokens.json"
```

## Updating the name list

`data/pokemon.json` is generated from Bulbapedia. Re-run this when new Pokémon are added:

```bash
npm run build-data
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
- `Dockerfile`, `fly.toml` (web API), `fly.bot.toml` (standalone bot): Fly.io deployment
- `examples/js-bot-command.js`: adds `!poke` to an existing JavaScript bot via the web API
- `data/pokemon.json`: `{ id, en, ja, romaji, trademark }` for each Pokémon
- `scripts/build-data.py`: script that scrapes the Bulbapedia data
- `scripts/api-key.sh`: adds, rotates and revokes web API keys on Fly.io

## Contributing

Issues and pull requests are welcome; see [CONTRIBUTING.md](CONTRIBUTING.md). To report a security problem, see [SECURITY.md](SECURITY.md).

## License

- **Code:** [MIT](LICENSE)
- **Name data** (`data/pokemon.json`): derived from [Bulbapedia](https://bulbapedia.bulbagarden.net/), licensed [CC BY-NC-SA 2.5](data/LICENSE.md). Commercial use of the data isn't allowed.

Pokémon and Pokémon character names are trademarks of Nintendo, Creatures Inc. and GAME FREAK inc. This is a fan project, not affiliated with or endorsed by them or by Bulbapedia.

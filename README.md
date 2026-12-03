# Pokémon EN ⇄ JP Translator Bot (Twitch)

[![tests](../../actions/workflows/test.yml/badge.svg)](../../actions/workflows/test.yml)

A Twitch chat bot that translates Pokémon names between English and Japanese, for streams with viewers from both languages. Type `!poke ピカチュウ` and it answers `Pikachu`; type `!poke Charizard` and it answers `リザードン (Rizādon / Lizardon)`.

It covers all 1025 Pokémon, using names from Bulbapedia's [List of Japanese Pokémon names](https://bulbapedia.bulbagarden.net/wiki/List_of_Japanese_Pok%C3%A9mon_names). Names are looked up in a table rather than machine-translated, because Pokémon have different official names in each language. The bot needs no paid APIs and renews its own Twitch login, so it can run unattended.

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

Each user has a cooldown (3 seconds by default). Mods and the broadcaster skip it.

## Setup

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

## Deploying to Fly.io

Fly.io runs the bot 24/7 as a background program with no website. The renewed token is saved on a 1 GB Fly volume (`/data`) so it survives restarts and deploys.

1. Install flyctl and log in:
   ```bash
   brew install flyctl
   ```
   ```bash
   fly auth login
   ```
2. **Choose your own app name.** App names are unique across all of Fly.io, and `pokemon-translator-bot` is already taken. Edit the `app` line in `fly.toml` to a name of your own, then create the app with that name:
   ```bash
   fly apps create your-app-name
   ```
   You can also change `primary_region` in `fly.toml` to a region near you (`fly platform regions` lists them). Use the same region in the next step.
3. Create the volume for the token file, in your `primary_region`:
   ```bash
   fly volumes create bot_data --size 1 --region sjc
   ```
4. Set your Twitch settings as Fly secrets. Run this yourself so your secrets stay out of chat logs and shell history you share:
   ```bash
   fly secrets set TWITCH_USERNAME=your_bot_account TWITCH_CHANNELS=your_channel TWITCH_CLIENT_ID=xxx TWITCH_CLIENT_SECRET=xxx TWITCH_REFRESH_TOKEN=xxx
   ```
5. Deploy:
   ```bash
   fly deploy
   ```
6. Check that it connected:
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
- `src/bot.js`: the Twitch chat client (tmi.js), commands, and cooldowns
- `src/auth.js`: renews the Twitch login token with the refresh token and saves it
- `Dockerfile`, `fly.toml`: Fly.io deployment
- `data/pokemon.json`: `{ id, en, ja, romaji, trademark }` for each Pokémon
- `scripts/build-data.py`: script that scrapes the Bulbapedia data

## Contributing

Issues and pull requests are welcome; see [CONTRIBUTING.md](CONTRIBUTING.md). To report a security problem, see [SECURITY.md](SECURITY.md).

## License

- **Code:** [MIT](LICENSE)
- **Name data** (`data/pokemon.json`): derived from [Bulbapedia](https://bulbapedia.bulbagarden.net/), licensed [CC BY-NC-SA 2.5](data/LICENSE.md). Commercial use of the data isn't allowed.

Pokémon and Pokémon character names are trademarks of Nintendo, Creatures Inc. and GAME FREAK inc. This is a fan project, not affiliated with or endorsed by them or by Bulbapedia.

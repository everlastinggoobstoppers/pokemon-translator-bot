# Pokémon EN ⇄ JP Translator Bot (Twitch)

A Twitch chat bot that translates Pokémon names between English and Japanese. It covers all 1025 Pokémon, using names from Bulbapedia's [List of Japanese Pokémon names](https://bulbapedia.bulbagarden.net/wiki/List_of_Japanese_Pok%C3%A9mon_names).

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
2. **Get an OAuth token** for that account with the `chat:read` and `chat:edit` scopes. You can use the [Twitch CLI](https://dev.twitch.tv/docs/cli/) (`twitch token -u -s "chat:read chat:edit"`) or register an app at <https://dev.twitch.tv/console>. Keep the token private.
3. Configure the bot:
   ```bash
   cp .env.example .env
   ```
   Then edit `.env` and set `TWITCH_USERNAME`, `TWITCH_OAUTH_TOKEN` (with the `oauth:` prefix), and `TWITCH_CHANNELS`.
4. Install and run:
   ```bash
   npm install
   ```
   ```bash
   npm start
   ```
5. In your channel, type `/mod your_bot_account`. Twitch rate-limits messages from accounts that aren't mods more strictly.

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
- `data/pokemon.json`: `{ id, en, ja, romaji, trademark }` for each Pokémon
- `scripts/build-data.py`: script that scrapes the Bulbapedia data

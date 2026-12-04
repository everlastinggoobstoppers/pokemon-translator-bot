# Changelog

All notable changes are listed here. Versions follow [Semantic Versioning](https://semver.org/).

## [Unreleased]

## [1.3.0] - 2026-12-03

### Added

- Animal Crossing names: villagers and special characters from all games (from Nookipedia, with rōmaji) and New Horizons fish, bugs, sea creatures, fossils, art and items. Chat commands `!ac`, `!acjp`, `!acen`, `!どうぶつ`, `!どう森` and `!achelp`; web API `set=ac`. When one Japanese name belongs to several things, the reply lists each.
- JSON replies include `set`, `entry` and `matches`. Pokémon replies keep the `pokemon` field.
- `scripts/build-ac-data.py` (`npm run build-ac-data`) rebuilds the Animal Crossing list.

### Changed

- README is no longer tied to one host or password manager: generic setup for running the API and bot with Node or Docker, creating keys with any tool, and a settings table. The Fly.io steps moved to `docs/deploy-fly.md`.
- `scripts/api-key.sh` prints new keys by default; saving to 1Password is opt-in with `--1password`.
- `TRUST_PROXY=1` now also reads the visitor's IP from `X-Forwarded-For`, so rate limits work behind any reverse proxy or hosting platform, not only Fly.io.
- Dependabot only proposes long-term-support Node versions for the Docker image.
- The chat bot loads `.env` without dotenv's startup log line.

## [1.2.0] - 2026-12-03

### Added

- Optional API keys for the web API: one `API_KEY_<CLIENT>` secret per bot, sent as a Bearer token, an `X-API-Key` header or a `key` URL parameter. Rate limits apply per key.
- `scripts/api-key.sh` to add, rotate, revoke, list and show keys, saving them in 1Password
- Hourly log of requests per client
- The JavaScript example sends `POKE_API_KEY` in an `Authorization` header

## [1.1.0] - 2026-12-03

### Added

- Web API (`npm run start:api`): `GET /translate?q=…&dir=…&format=text|json`, with per-IP rate limiting, CORS and a `/health` check. Lets StreamElements, Nightbot or any existing bot add the commands without Twitch credentials.
- Setup instructions for StreamElements and Nightbot, and `examples/js-bot-command.js` for JavaScript bots
- `translateDetailed()` in `src/translator.js`, returning structured results

### Changed

- `fly.toml` now deploys the web API. The standalone bot's Fly config moved to `fly.bot.toml`.

## [1.0.0] - 2026-12-03

First public release.

### Added

- `!poke`, `!jp` and `!en` chat commands that translate Pokémon names between English and Japanese, plus `!pokehelp`
- All 1025 Pokémon, from Bulbapedia's List of Japanese Pokémon names
- Lookup by English name, katakana, hiragana, half-width katakana, Hepburn romaji, trademarked romaji or Pokédex number, with typo matching
- Per-user cooldown that mods and the broadcaster skip
- Automatic Twitch token renewal using a refresh token, saved across restarts
- Dockerfile and `fly.toml` for running on Fly.io

# Contributing

Thanks for helping out! Bug reports, name-matching fixes and new features are all welcome.

## Getting started

```bash
npm install
npm test
```

You don't need a Twitch account to work on name lookup: `src/translator.js` has no Twitch dependency, and the tests cover it.

## Guidelines

- Add a test in `test/` for any lookup bug you fix, using the name that failed.
- Don't hand-edit `data/pokemon.json` or `data/animal-crossing.json`. Fix `scripts/build-data.py` or `scripts/build-ac-data.py` and regenerate with `npm run build-data` or `npm run build-ac-data`, so the data stays in sync with its sources.
- Never commit `.env`, `tokens.json` or any real Twitch token or secret.
- Keep chat replies short: Twitch limits messages to 500 characters.

## Data license

Changes to `data/pokemon.json` are licensed CC BY-NC-SA 2.5, like the Bulbapedia source, and changes to the Nookipedia entries in `data/animal-crossing.json` are CC BY-SA 4.0; see `data/LICENSE.md`.

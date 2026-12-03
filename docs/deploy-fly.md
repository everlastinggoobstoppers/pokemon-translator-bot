# Deploying to Fly.io

This is one way to host the project. The [README](../README.md) covers what any host needs; this guide adds the Fly.io specifics. The repo includes two Fly configs:

- `fly.toml`: the web API
- `fly.bot.toml`: the standalone Twitch chat bot

## Before you start

1. Install [flyctl](https://fly.io/docs/flyctl/install/) and log in:
   ```bash
   fly auth login
   ```
2. **Choose your own app name.** App names are unique across all of Fly.io, so change the `app` line in `fly.toml` (and in `fly.bot.toml` if you use it), then create the app:
   ```bash
   fly apps create your-app
   ```
   Your API's address will be `https://your-app.fly.dev`. You can also change `primary_region` to a region near you (`fly platform regions` lists them).

## Web API

`fly.toml` keeps one small machine running (`min_machines_running = 1`), so chat bots like StreamElements and Nightbot never wait for a cold start. Set it to `0` to save money: the machine then stops when idle, and the first request after that takes about 1–2 seconds. Fly sets `FLY_APP_NAME`, which makes the server trust Fly's `Fly-Client-IP` header for rate limiting.

1. Deploy:
   ```bash
   fly deploy
   ```
2. Add a key for each bot that will use the API (see [Managing API keys](#managing-api-keys)).
3. Try it:
   ```bash
   curl -H "Authorization: Bearer YOUR_KEY" "https://your-app.fly.dev/translate?q=pikachu"
   ```

### Managing API keys

Each key is a Fly secret named `API_KEY_<CLIENT>`. Setting or removing one restarts the app with the change in a few seconds. Fly never shows secret values again once they're set, so keep your own copy of each key.

You can manage them with flyctl directly. To add or replace a key (`fly secrets import` reads it from standard input, so it stays out of your shell history):
```bash
printf 'API_KEY_STREAMELEMENTS=%s\n' "$(openssl rand -hex 24)" | fly secrets import
```
That doesn't show the key, so generate it into a variable first if you need to copy it:
```bash
KEY=$(openssl rand -hex 24); echo "$KEY"; printf 'API_KEY_STREAMELEMENTS=%s\n' "$KEY" | fly secrets import
```
To revoke a key, and to see which clients have one (names only):
```bash
fly secrets unset API_KEY_STREAMELEMENTS
```
```bash
fly secrets list
```

#### Optional helper script

[`scripts/api-key.sh`](../scripts/api-key.sh) wraps those commands:

```bash
scripts/api-key.sh add streamelements
```

| Command | What it does |
|---|---|
| `list` | Shows which clients have keys, never the values |
| `add <client>` | Creates a key, sets it on Fly, and prints it once |
| `rotate <client>` | Replaces a client's key and prints the new one; the old one stops working |
| `revoke <client>` | Removes a client's key |

`add` and `rotate` print the new key only once, so copy it into your password manager or secret store. Use `-a <app>` to manage a different Fly app than the one in `fly.toml`.

If you use [1Password](https://developer.1password.com/docs/cli/), put `--1password` before the command to save keys there instead of printing them. `show <client>` then prints a saved key, for example `scripts/api-key.sh --1password show streamelements`. Use `--vault <name>` for a vault other than "Private".

Each client's request count is logged hourly; view it with `fly logs`.

## Standalone Twitch bot

`fly.bot.toml` runs the bot 24/7 as a background program with no website. The bot's renewed Twitch token is saved on a 1 GB Fly volume mounted at `/data`, so it survives restarts and deploys. First do the bot's [setup steps 1–3](../README.md#setup) to get your Twitch credentials, then:

1. Create the volume, in your `primary_region`:
   ```bash
   fly volumes create bot_data --size 1 --region sjc
   ```
2. Set your Twitch settings as Fly secrets:
   ```bash
   fly secrets set --config fly.bot.toml TWITCH_USERNAME=your_bot_account TWITCH_CHANNELS=your_channel TWITCH_CLIENT_ID=xxx TWITCH_CLIENT_SECRET=xxx TWITCH_REFRESH_TOKEN=xxx
   ```
3. Deploy:
   ```bash
   fly deploy --config fly.bot.toml
   ```
4. Check that it connected:
   ```bash
   fly logs --config fly.bot.toml
   ```
   Look for `Refreshed Twitch token` and `Connected as …`.

Run only one copy of the bot; two copies would each reply to every command. The volume already limits it to one machine.

If the logs say the refresh token is invalid or was revoked, get a new one, set it with `fly secrets set --config fly.bot.toml TWITCH_REFRESH_TOKEN=…`, then delete the saved token so the new one is used:
```bash
fly ssh console --config fly.bot.toml -C "rm /data/tokens.json"
```

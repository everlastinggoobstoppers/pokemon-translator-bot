# Security policy

## Reporting a vulnerability

Please **don't open a public issue** for security problems. Report them privately through
[GitHub's private vulnerability reporting](../../security/advisories/new) instead.

Include what you found, how to reproduce it, and what an attacker could do with it.
You should get a reply within a week.

## What counts

Anything that could expose or misuse a streamer's Twitch credentials, for example:

- The client secret, refresh token or access token leaking into logs, chat messages or files that aren't private
- A chat message that makes the bot do something other than reply with a lookup result
- Problems in how `tokens.json` is stored
- A way to use the web API without a valid key when keys are configured

## If a web API key leaked

Replace just that client's key; the other clients keep working:

```bash
scripts/api-key.sh rotate <client>
```

Then update the key wherever that client uses it.

## If your own token leaked

If you committed or shared a real token or client secret by accident:

1. In the [Twitch developer console](https://dev.twitch.tv/console), open your app and generate a new client secret.
2. Revoke the bot's connection at <https://www.twitch.tv/settings/connections> (log in as the bot account).
3. Get a new refresh token (see Setup in the README) and update `.env` or your Fly secrets.
4. Delete `tokens.json` (or `/data/tokens.json` on Fly) so the old token isn't reused.

Removing the secret from git history isn't enough: assume anything that was pushed has been seen.

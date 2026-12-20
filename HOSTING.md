# Host Uplift

This page explains how to move Uplift to a free host from a phone. It names variables only. Never paste a token, a cookie or a key into a file or a chat.

## What the bot needs

- Node.js 20.11 or newer. Node.js 22 is recommended.
- 256 MB RAM. The measured use is 106 MB.
- One open outbound HTTPS connection to Discord. The bot keeps a WebSocket open and makes HTTPS calls to the site.
- A data folder to keep. `DATA_DIR` holds the state files; the default is `./data`. Back it up before a move.

## Free hosts

| Host | Memory | Limits |
| --- | --- | --- |
| SillyDev | 256 MB | No card and no renewals. A server that is unused for 7 days is removed. |
| Wispbyte | 512 MB | A login every 14 days is needed. |

The daily 06:00 UTC health check counts as use against the unused-server rule.

## Variables

The bot starts with `DISCORD_TOKEN` only. `npm run ready` also asks for `DISCORD_APPLICATION_ID` so it can print your invite link. Every other name is optional. Values stay in the host dashboard or your local `.env`; never commit them.

Required:

- `DISCORD_TOKEN` — the Discord bot login token. `DISCORD_BOT_TOKEN` works as another name.
- `DISCORD_APPLICATION_ID` — the application id from the Discord Developer Portal. `npm run ready` uses it for the invite link.

Optional:

- `DISCORD_BOT_TOKEN` — alternate name for `DISCORD_TOKEN`.
- `GUILD_ID` — the Discord server id. The bot uses its default server when this is unset.
- `DATA_DIR` — the data folder. The default is `./data`.
- `SITE_URL` — the site link shown by the bot. The built-in site is used when unset.
- `DISCORD_INVITE_URL` — the invite link shown in link panels.
- `GEMINI_API_KEY` — the key for the `/ask` support assistant.
- `GEMINI_MODEL` — the model name for `/ask`.
- `SUPABASE_ANON_KEY` — the public anon key for live stats and site functions.
- `UPLIFT_STATS_KEY` — alternate name for the public anon key.
- `UPLIFT_STATS_URL` — the stats function address.
- `UPL_BOT_KEY` — the bot-only key for account linking.
- `UPLIFT_LINK_URL` — the account link function address.
- `UPLIFT_SITE_URL` — the build and upgrade function address.
- `ROADMAP_OWNER` — the roadmap repository owner.
- `ROADMAP_REPO` — the roadmap repository name.
- `GITHUB_TOKEN` — optional GitHub token for the roadmap rate limit.
- `BOT_OWNER_ID` — one extra member allowed to run `/server-reset`.
- `DRY_RUN` — set to `1` only for a local dry check; leave it unset on a host.
- `OWNER_DISCORD_ID` — not used by this bot. The server owner and `BOT_OWNER_ID` have owner rights.
- `ALERT_CHANNEL_ID` — not used by this bot. The code has no alert channel.
- `TIMEZONE` — not used by this bot. Times are `Europe/Berlin`.
- `ROBLOSECURITY` — not used by this bot. Presence stays off.

## Move in five steps

1. Stop the old instance. Press Stop in the old host panel, or send SIGTERM (Ctrl+C in a console). Wait until the process exits and Discord shows the bot offline. Never run the old and new instances with the same token.
2. Copy the data folder. Copy the whole `DATA_DIR` folder to the new host, including `transcripts/`. Keep a backup copy.
3. Copy the environment variables. Copy every name and value from the old host dashboard to the new host dashboard. Use the list above. Never write values into the repository.
4. Start the new instance. Run `npm ci`, then `npm run ready`, then `npm start`. On the first start the bot logs in, registers its commands and builds the server layout.
5. Check the version and the welcome card. The console shows `Logged in as ... Uplift v1.33.2`. `/help`, `/status` and `/health` show `v1.33.2`. Old servers do not get the first-minute welcome again: the bot welcomes only a fresh join, and `store.json` keeps the `join.welcomeAt` marker. Run `npm run ready` again after the first start.

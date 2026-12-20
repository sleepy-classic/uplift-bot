# Move Uplift to a new host

Move the bot from the suspended host to a free 24/7 host. Do not run the old and new bot at the same time with the same token.

- Repository: `https://github.com/sleepy-classic/uplift-bot`, branch `main`.
- Node.js: `20.11` or newer. Use Node 22 when the panel offers it.
- Install command: `npm install`
- Start command: `npm start` (runs `node src/index.js`; root `index.js` starts the same process).

Copy the environment values from the old host dashboard to the new host dashboard. Never commit `.env` and never paste a value into this file.

## Required environment variables

The startup check reads this list from `src/required-env.js`. If one is missing, the bot logs one line with its name and purpose, then exits with code 1.

- `DISCORD_TOKEN` — the Discord bot login token.

The code also accepts `DISCORD_BOT_TOKEN` as another name for the same value.

## All environment variable names

Copy every name that has a value on the old host. Values stay in the host dashboard only.

| Name | Used for |
| --- | --- |
| `DISCORD_TOKEN` | Discord bot login token |
| `DISCORD_BOT_TOKEN` | Alternate name for `DISCORD_TOKEN` |
| `GUILD_ID` | Discord server id for setup and slash commands |
| `DATA_DIR` | Folder for saved state files |
| `SITE_URL` | Site link shown by the bot |
| `DISCORD_INVITE_URL` | Invite link override |
| `GEMINI_API_KEY` | Support assistant model key |
| `GEMINI_MODEL` | Support assistant model name |
| `SUPABASE_ANON_KEY` | Public anon key for stats and site functions |
| `UPLIFT_STATS_KEY` | Same public anon key, alternate name |
| `UPLIFT_STATS_URL` | Stats function URL override |
| `UPL_BOT_KEY` | Account link function key |
| `UPLIFT_LINK_URL` | Account link function URL override |
| `UPLIFT_SITE_URL` | Build and upgrade functions base URL override |
| `ROADMAP_OWNER` | Roadmap repository owner override |
| `ROADMAP_REPO` | Roadmap repository name override |
| `GITHUB_TOKEN` | Optional GitHub token for the roadmap rate limit |
| `BOT_OWNER_ID` | Extra member allowed to run `/server-reset` |
| `DRY_RUN` | Set to `1` only for a local dry check; leave unset on a host |

## Host 1: SillyDev

1. Sign in at <https://sillydev.co.uk/panel>. The free plan needs no card and has no renewals.
2. Create a server with the Node.js runtime.
3. Open the server, open the **GitHub** tab, link `sleepy-classic/uplift-bot` and branch `main`, then deploy. The panel installs dependencies with `npm install`.
4. Open the **Startup** tab. Choose Node.js 22 (or Node.js 20), set **Main file** to `index.js`, and use `npm start` if a start command is asked for. The default `node index.js` works too.
5. In the **Startup** tab variables, add the old host values for every name in the table above. Never put values in the repository.
6. Press **Start** and open the **Console**. Check online below.

## Host 2: FadeHost (backup)

1. Sign in at <https://laplace.fadehost.com/bots>. The free bot plan needs no card; verify your email.
2. Choose **Bots → Host a bot → Discord bot → own repository**.
3. Connect GitHub or paste `https://github.com/sleepy-classic/uplift-bot`, choose branch `main` and the free plan.
4. Leave **Language** on Auto-detect (Node.js from `package.json`) or choose Node.js 22. Use `npm install` as the install/build command when asked, and `npm start` as the start command.
5. Put the token in the **Discord bot token** field; FadeHost saves it as `DISCORD_TOKEN`. Add every other name and value from the table under **Environment variables**, one `KEY=VALUE` per line. Never put values in the repository.
6. Click **Deploy** and open the live console. Check online below.

## Register slash commands once

With the environment values loaded, run once:

```
npm start -- --setup-only
```

This logs in, registers the slash commands in `GUILD_ID`, builds the server, prints `LIVE CHECK`, and exits. Run it once, then run normal `npm start` on the host. If the host has no console, run it on a machine with the same environment values. The normal start also registers commands when the bot logs in.

## Check the bot is online

- The host panel shows the server or bot as running.
- The console shows `Logged in as ... Uplift v1.33.0` and `Setup done:`.
- In Discord, run `/help`; it answers privately and shows version `v1.33.0`. `/status` and `/health` show the same version.
- Old servers do not get the first-minute welcome again: the bot welcomes only a fresh join, and `store.json` keeps the `join.welcomeAt` marker.
- `#changelog` gets one 1.33.0 card, not a duplicate.
- Stop the old instance cleanly before starting the new one: press Stop in the old host panel, or send SIGTERM (`Ctrl+C`), wait until the process exits and Discord shows the bot offline. Never run both with the same token.
- In Discord, run `/ping`; the bot answers. The bot also shows as online in the member list.

# Uplift bot

Uplift is the Discord bot for the Uplift server.
It builds the server on first start and runs website checks, builds and upgrades, support answers, moderation and community tools.
It speaks English and German and keeps its state in one data folder.

## Run it

Requirements: Node.js 20.11 or newer (Node.js 22 is recommended). `npm` comes with Node.js.

```bash
npm ci
cp .env.example .env      # fill in the values from the table below
npm start
```

On the first start the bot logs in, registers its 74 slash commands and builds the server layout. A second start adds nothing twice. To log in, register commands and build the server once, then exit:

```bash
npm start -- --setup-only
```

Other local checks:

```bash
npm test        # offline tests: commands, setup, score, design, panels, assistant, tickets, EN/DE
npm run dry     # no login: builds every command and prints the count
npm run ready   # checks node, dependencies, variables, data folder, language files and the invite link
npm run preview # writes the card preview to docs/preview/
```

## Host checklist

Tick each line as you go. [HOSTING.md](HOSTING.md) explains the move and the free hosts.

- [ ] `npm ci`
- [ ] Fill the environment variables (names only; see the table below)
- [ ] `npm run ready`
- [ ] `npm start`
- [ ] `npm run ready` again after the first start

The bot needs **Server Members** and **Message Content** intents in the Discord Developer Portal. Presence stays off.

## Environment variables

Only `DISCORD_TOKEN` (or its alternate name) is required to start. Every other name is optional; the code has a default or turns the related feature off without it. Values stay in the host dashboard or your local `.env`; never commit them.

| Name | What it is for | Where to get it |
| --- | --- | --- |
| `DISCORD_TOKEN` | The Discord bot login token. Required. | Discord Developer Portal → your app → Bot → Reset Token → Copy. |
| `DISCORD_BOT_TOKEN` | Alternate name for the same login token. | Same place as `DISCORD_TOKEN`. |
| `GUILD_ID` | Discord server id for setup and slash commands. | Discord → Developer Mode on → right-click the server → Copy Server ID. |
| `DATA_DIR` | Folder for saved state files. | Choose a persistent folder or disk on your host; defaults to the `data` folder. |
| `SITE_URL` | Public Uplift site address used in links. | Your Uplift site address; a built-in address is used when unset. |
| `DISCORD_INVITE_URL` | Invite link shown in link panels. | Discord → Invite People, or leave unset for the site community link. |
| `GEMINI_API_KEY` | Key for the `/ask` support assistant. | Google AI Studio → API keys. Without it the bot answers from written notes. |
| `GEMINI_MODEL` | Model name for the `/ask` assistant. | Google AI Studio or the Gemini model list; a built-in model is used when unset. |
| `SUPABASE_ANON_KEY` | Public anon key for live stats, the wall, `/build` and `/upgrade`. | Uplift Supabase project → API settings, or ask the site owner. |
| `UPLIFT_STATS_KEY` | Alternate name for the same public anon key. | Same place as `SUPABASE_ANON_KEY`. |
| `UPLIFT_STATS_URL` | URL of the stats function. | Uplift Supabase project → Functions, or ask the site owner. |
| `UPL_BOT_KEY` | Bot-only key for account linking (`/link`, `/my-sites`, `/my-builds`). | Ask the Uplift site owner. Without it linking is off. |
| `UPLIFT_LINK_URL` | URL of the account-link function. | Uplift Supabase project → Functions, or ask the site owner. |
| `UPLIFT_SITE_URL` | Base URL of the build and upgrade functions. | Uplift Supabase project → Functions, or ask the site owner. |
| `ROADMAP_OWNER` | GitHub owner or organisation for `/roadmap`. | The GitHub repository URL. |
| `ROADMAP_REPO` | GitHub repository name for `/roadmap`. | The GitHub repository URL. |
| `GITHUB_TOKEN` | Optional GitHub token to raise the `/roadmap` rate limit. | GitHub → Settings → Developer settings → Personal access tokens. |
| `BOT_OWNER_ID` | One extra Discord user id allowed to run `/server-reset`. | Discord → Developer Mode on → right-click your name → Copy User ID. |
| `DRY_RUN` | Local dry check without a Discord login. | Set it only on your own machine for a dry check; leave it unset on a host. |

## Invite the bot

In the Discord Developer Portal open your app, then **OAuth2 → URL Generator**. Choose the scopes `bot` and `applications.commands`, and these base permissions:

- Send Messages
- Embed Links
- Read Message History
- Use Application Commands

Stronger permissions are asked only when a feature needs them. First-time server setup and staff features can need Manage Channels, Manage Roles, Manage Server, Manage Messages, Manage Threads, Create Private Threads, Send Messages in Threads, Add Reactions, Attach Files, Kick Members, Ban Members, Moderate Members or Mention Everyone. Grant them only when you use that feature. After the invite, move the bot's role above the **Member** role in Server Settings → Roles so it can give the Member role.

## Data folder and backup

`DATA_DIR` holds all saved state. Back it up before a move, an update or a host change. Do not commit it.

| File or folder | What it holds |
| --- | --- |
| `store.json` | Guild language and settings, member profiles and first-seen dates, age confirmations, builds and upgrades, linked accounts, checks, tickets, warnings, notes, applications, ideas, polls, feedback, reminders, giveaways, subscribers, levels, badges, briefs, referrals, assistant state and votes. |
| `manifest.json` | What the setup created, so setup and reset leave objects it did not create alone. |
| `changelog.json` | The last version posted to `#changelog`. |
| `answers.json` | Answers saved by staff in tickets. |
| `knowledge.json` | The last good copy of the site words. |
| `roadmap.json` | The last good copy of the roadmap repository. |
| `tickets.json` | The ticket log. |
| `transcripts/` | Closed ticket text files and their `index.json`. |

Keep a backup copy outside the repository. If the host has no persistent disk, a redeploy starts with an empty data folder.

## The site and how the bot talks to it

The site is the public Uplift website. The bot uses the built-in site address in `src/config.js` unless `SITE_URL` overrides it.

- At boot and on `/knowledge`, the support assistant reads the public site pages and keeps the last good copy in `knowledge.json`.
- Live numbers, `/wall`, `/build` and `/upgrade` call the site's public Supabase functions with the public anon key (`UPLIFT_STATS_KEY` or `SUPABASE_ANON_KEY`). `UPLIFT_STATS_URL` and `UPLIFT_SITE_URL` override the function addresses.
- `/link`, `/my-sites` and `/my-builds` call the account-link function with `UPL_BOT_KEY`; `UPLIFT_LINK_URL` overrides its address.
- `/roadmap` reads open issues and pull requests from GitHub; `GITHUB_TOKEN` is optional and only raises the rate limit.

All calls are HTTPS requests from the bot process. No secret is written to the data folder or the logs. Without optional keys, the bot still starts and tells the member which feature is not set up.

## Privacy

`/mydata` shows a member what the bot stores about them in this server, why it is kept, and how long it is kept; "Delete my data" removes it after a typed confirm. The 16+ confirmation before the first `/build` or `/upgrade` is stored in `store.json` as `ageConfirmations[member id] = { at, method: "button" }` for that server; `/mydata` lists it and deletes it, and no birth date is asked or stored. A server admin can turn the confirmation card off or on with `/age-gate`.

## Moved host

1. Stop the old instance cleanly. Press **Stop** in the old host panel, or send `SIGTERM` (`Ctrl+C` in a console). Wait until the process exits and Discord shows the bot offline. Never run the old and new instances with the same token.
2. Copy the whole `DATA_DIR` folder to the new host, including `transcripts/`. Copy the environment values from the old host dashboard to the new host dashboard. Never write values into the repository.
3. Start the new instance and check:
   - the console shows `Logged in as ... Uplift v1.33.2`;
   - `/help` answers privately and shows version `v1.33.2`;
   - `/status` and `/health` show `v1.33.2`;
   - old servers do not get the first-minute welcome again: the bot welcomes only a fresh join, and the `join.welcomeAt` marker in `store.json` stops a second send;
   - `#changelog` gets one 1.33.2 card, not a duplicate.

## Free hosts

Two free hosts fit the bot. Use the measured memory line at startup to choose.

| Host | Memory | Limits |
| --- | --- | --- |
| SillyDev | 256 MB | No card, no sleeping and no renewals. |
| Wispbyte | 512 MB | One login every 14 days. |

A free host may remove a server that is never used. The site's daily health check counts as use. Keep the bot in use and open it now and then.

## Changes

1. Edit the files in `src/` and their tests in `test/`.
2. Run `npm test` and `npm run dry`.
3. The version lives in `package.json` and `package-lock.json`. The bot reads it through `src/version.js`, so the startup log, `/help`, `/status`, `/health` and every card footer show the same number. Add one section to `CHANGELOG.md`; the changelog card reads it.
4. Push to `main`. There are no patch files and no patch workflow.

## Design

Everything is drawn by `src/ui/`: one palette (ink `#0B0B0C`, cream `#F4F2EE`, gold `#E6D6B8`, warm grey `#82622A`, soft red, green), plain text marks instead of emoji (◆ ▸ — ╱ ✓ ○), a bar of filled and hollow diamonds for every number, and the footer `Uplift · v1.33.2`. Content cards are gold, a pass is green, an error is red.

`/help` is one private card with five start commands and a menu of six categories. `/mydata` is a plain private list with one Secondary delete button and a typed confirm. `/support` is the main door: categories as a select menu, the answer as a follow-up panel, and a back and a close button.

## Licence and token

The code is here to run the Uplift server. Never commit a token: `.env`, `.env.local`, `data/` and `node_modules/` are ignored. If a token leaks, reset it in the Developer Portal.

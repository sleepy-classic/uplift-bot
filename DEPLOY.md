# Deploy Uplift

Uplift is one Node.js process (v1.24.0). It logs in to Discord, registers 81 slash commands, and builds your server on first start. Every big command answers with a panel: a picture, short sections, buttons and two or three pages. Every reply uses one design: gold on ink glass, one accent colour, a soft gold rule, the version in the footer, unicode marks and a score bar. A panel that cannot send a container goes out as a clean embed with the same colours. Everything here is free.

You need: the code in this folder, 15 minutes, and a Discord account that owns the server.

**The keys.** All of them are read in `src/config.js` and never logged.

| Key | For | Without it |
| --- | --- | --- |
| `DISCORD_TOKEN` / `DISCORD_BOT_TOKEN` | The login | The bot does not start |
| `GUILD_ID`, `DATA_DIR` | The server, the state files | The default server, `./data` |
| `SITE_URL`, `DISCORD_INVITE_URL` | The links to the site | The Uplift site |
| `GEMINI_API_KEY`, `GEMINI_MODEL` | The model behind `/ask` | Written answers only |
| `SUPABASE_ANON_KEY` / `UPLIFT_STATS_KEY`, `UPLIFT_STATS_URL` | `/stats`, `/wall`, `/build`, `/upgrade` | Warming up |
| `UPL_BOT_KEY`, `UPLIFT_LINK_URL` | `/link`, `/my-sites`, `/my-builds` | Linking is off |
| `UPLIFT_SITE_URL` | The build and upgrade functions | The Uplift functions |
| `ROADMAP_OWNER`, `ROADMAP_REPO`, `GITHUB_TOKEN` | `/roadmap` | The public shop repo |
| `BOT_OWNER_ID` | One more member for `/server-reset` | Owner only |

The anon key reads public functions only; it is never a service key.

---

## 1. Create the app in the Discord Developer Portal

1. Open <https://discord.com/developers/applications>.
2. Press **New Application**, type `Uplift`, accept the terms, press **Create**.
3. Open the **Bot** tab in the left menu.
4. Find **Privileged Gateway Intents** and turn ON:
   - **Server Members Intent** — needed to welcome new members and give the Member role.
   - **Message Content Intent** — needed to read messages for automod.
   - Presence Intent stays OFF. Uplift does not need it.
5. Press **Reset Token**, then **Copy**. That value is your `DISCORD_TOKEN`. Keep it secret. If it ever leaks, press Reset again.
6. Copy the **Application ID** from the **General Information** tab. You need it for the invite link.

## 2. Invite the bot to your server

Paste this link in your browser and replace `YOUR_APP_ID` with your Application ID:

```
https://discord.com/oauth2/authorize?client_id=YOUR_APP_ID&permissions=1460557540470&scope=bot%20applications.commands
```

- **Scopes:** `bot` and `applications.commands`.
- **Permission bitfield:** `1460557540470`, which means:
  View Channels, Send Messages, Embed Links, Add Reactions, Read Message History,
  Manage Messages, Manage Channels, Manage Server, Manage Roles, Manage Threads,
  Create Private Threads, Send Messages in Threads, Kick Members, Ban Members,
  Timeout Members, Mention Everyone.
- **Manage Server** is only needed to create the **Admin** role on first start. The code never renames or deletes the server.
- Choose the server **𝒰𝓅𝓁𝒾𝒻𝓉** and press **Authorize**.
- After the invite: **Server Settings → Roles** and drag the **Uplift** role above **Member**. A bot cannot manage roles that sit above its own.

## 3. Try it on your machine first (2 minutes)

```bash
cp .env.example .env      # paste your token into DISCORD_TOKEN, keep GUILD_ID
npm install
npm start
```

Saved answers live in `DATA_DIR/answers.json` and are read at boot. A volume on `DATA_DIR` keeps them over a restart.

The support assistant reads `GEMINI_API_KEY` from the environment. Without it the assistant still answers from the site words in `src/knowledge/` (`DATA_DIR/knowledge.json` holds the last good read), so you can start without one and add it later. There is no key in the repository and none in `.env.example`: keep it in the host, or in the file on your own machine only.

The console shows `Setup done: ...`. Look at the server: categories, channels, roles and pinned posts are there. Stop the bot with `Ctrl+C`.

`npm test` runs the local dry test: it checks every command, the design of every card, both languages, the pagination and the confirm step, and the setup against a fake guild. It never contacts Discord.

`npm run preview` writes the cards to `docs/preview/uplift-bot-cards.html` and, when Playwright has a browser, to a 390 px screenshot next to it. Open the HTML in any browser to check the layout without Discord.

## 4. Host it 24/7 for free

### Option A: Railway (easiest, free plan)

Railway reads the `Dockerfile` in this folder.

```bash
npm install -g @railway/cli
railway login
railway init                 # new project, pick a name
railway variables --set DISCORD_TOKEN=your-token --set GUILD_ID=1580588452624212041 \
  --set GEMINI_API_KEY=your-google-ai-key
railway up                   # builds the Dockerfile and starts the bot
railway logs                 # watch the first start
```

- The free plan gives $5 of usage each month and needs no credit card. A small bot stays inside that.
- Free services sleep after some minutes without traffic, but a bot keeps a WebSocket open, so it stays awake.
- If it sleeps anyway, open the Railway dashboard and check the deploy logs. Any restart wakes it.
- Set the same variables in the dashboard under **Variables** if you prefer clicking.

### Option B: Oracle Cloud Always Free (free forever VM)

1. Sign up at <https://cloud.oracle.com>. A card is required for checking; Always Free resources cost nothing.
2. **Create instance** → image **Ubuntu 24.04** → shape **VM.Standard.E2.1.Micro** (or an A1 Flex Arm instance if capacity is free) → add your SSH key → **Create**.
3. Connect: `ssh ubuntu@YOUR_PUBLIC_IP`
4. Install Docker and reconnect:
   ```bash
   curl -fsSL https://get.docker.com | sudo sh
   sudo usermod -aG docker $USER
   exit
   ```
5. Copy the bot folder to the VM (run this on your computer, inside the bot folder):
   ```bash
   scp -r . ubuntu@YOUR_PUBLIC_IP:~/uplift-bot
   ```
6. On the VM: make the env file, build and start:
   ```bash
   cd ~/uplift-bot
   cp .env.example .env
   nano .env                      # paste the token and GEMINI_API_KEY, save with Ctrl+O, Enter, Ctrl+X
   sudo docker build -t uplift-bot .
   sudo docker run -d --name uplift-bot --restart unless-stopped \
     --env-file .env -v uplift-data:/app/data uplift-bot
   sudo docker logs -f uplift-bot
   ```

`--restart unless-stopped` starts the bot again after a reboot or a crash. Uplift already exits cleanly on SIGTERM.

To update later: copy the new files, then `sudo docker build -t uplift-bot . && sudo docker rm -f uplift-bot && sudo docker run -d --name uplift-bot --restart unless-stopped --env-file .env -v uplift-data:/app/data uplift-bot`.

### Other free hosts

Fly.io has a Free plan with $5 of usage per month (card needed). A `shared-cpu-1x` machine with 256 MB runs all month inside that. Use `fly launch --no-deploy`, `fly secrets set DISCORD_TOKEN=... GUILD_ID=...`, then `fly deploy`. Railway stays the simplest because it needs no config file.

## 5. After the first start

1. Open the server. Uplift has created:
   - categories **Support**, **Uplift**, **Community**, **Staff**
   - **Support**: `#start-here`, `#rules`, `#announcements`, `#changelog`, `#support`, `#ask-the-assistant`, `#open-a-ticket`, `#faq`
   - **Uplift**: `#uplift`, `#wall`, `#stats`, `#demos`, `#styles`
   - **Community**: `#general`, `#introduce-yourself`, `#design-talk`, `#show-your-site`, `#off-topic`, voice `Lounge`
   - **Staff**: `#mod-log`, `#applications`, `#reports`, `#bugs`, `#staff-notes`, `#team-chat`
   - roles **Member**, **Admin**, **Ping me**, and the four self roles **Site owner**, **Designer**, **Developer**, **Just looking**
   - one pinned card in every room, the rules post, the "Get help" button in `#support`, the ticket button in `#open-a-ticket`, and the "Ping me" reaction role in `#general`
2. Give yourself the **Admin** role if you want the label. You already have every right as the owner.
3. The bot speaks English by default. Switch it with `/language de`, or back with `/language en`.
4. Try `/score https://uplift-nro00c.freebuff.site` and `/status`.
5. Press **Ask the assistant** in `#support`, or run `/ask question:what does it cost`, and check the answer. With `GEMINI_API_KEY` set the answer comes from the model; without it, from the site words in `src/knowledge/`. Run `/knowledge` to see where each page came from.
6. Send the bot a link in a private message (no `/dm-score` command exists: the DM is the command). It answers with the score and the three best fixes, ten times per person per hour. Nothing else happens in a DM.
7. Check `#changelog`: the first start after an update posts one card for the new version. A restart posts nothing twice, so the state file in `DATA_DIR` (`changelog.json`) must survive restarts.

## 6. Problems?

| Message | Fix |
| --- | --- |
| `Used disallowed intents` | Turn on Server Members and Message Content in the portal, wait one minute, restart. |
| `Guild 1580588452624212041 not found` | Invite the bot with the URL above, then restart. |
| Setup reports problems | Give the bot Manage Channels, Manage Roles and Manage Messages, and move its role above **Member**. |
| Slash commands missing | They are registered per server on start. Wait a minute, then press `Ctrl+R` in Discord. Check `GUILD_ID`. |
| Bot is offline | Read the logs. On a free host, the process may have slept or hit its monthly usage. |
| `DISCORD_TOKEN is missing` | The env var is not set for the process. Copy `.env.example` to `.env`, or set it in the host dashboard. A host that names the variable `DISCORD_BOT_TOKEN` works too. |
| Token leaked | Portal → Bot → Reset Token. Update the host with the new token. |
| Assistant gives short written answers | `GEMINI_API_KEY` is missing on the host. Add it to the environment, restart, and the model answers again. Check the logs: a failed call prints one line, never the key. |
| Assistant says the limit is reached | Ten questions per member per hour, three hundred per day. It resets on its own; `/support` opens a ticket meanwhile. |
| `/server-reset` says no | Only the server owner, an administrator or `BOT_OWNER_ID` may run it, and only once per ten minutes. |
| A command is missing for members | It has a default permission. Staff commands need Manage Messages; `/permissions` lists every one. |

Data lives in `data/store.json` (warnings, language, pinned message ids, reminders, notes, tickets, the day guards), `data/manifest.json` (what the setup made), `data/roadmap.json` (the last good copy of the shop repo) and `data/transcripts/` (closed tickets). Mount a volume to keep it. Without a volume it starts fresh after a redeploy, and the setup re-posts nothing twice because it also checks the channels.

## 7. The cards that go out by themselves

| Card | Room | When |
| --- | --- | --- |
| Changelog card | `#changelog` | First start of a new version, once |
| Stats panel (edited, not reposted) | `#stats` | Every five minutes |
| Daily digest | `#stats` | At 08:00 Berlin each day, window 08:00–08:04:59 |
| Weekly report for the team | `#staff-notes` | Sunday from 18:00 Berlin, once |
| Roadmap copy | `data/roadmap.json` | At most every ten minutes |
| Moderation and ticket log | `#mod-log` | On the action |

The day guards live in `DATA_DIR`, so a restart the same day posts nothing twice.

## 8. Changes go through patches

1. One part per file group, `patches/47.patch`, `48.patch` and so on, under 6000 bytes, split at a file boundary, in order, one context line per hunk.
2. Check every part with `git apply --check` before the push and against a fresh clone after it.
3. `.github/workflows/apply-patch.yml` runs on a push that touches `patches/[0-9]*.patch`: it applies every numbered patch that still fits, runs `npm ci`, `npm test` and `npm run dry`, then commits as `Apply the patches in patches/ (v<version>)`.
4. The version is in `package.json`, `package-lock.json`, `src/ui/theme.js` and `src/commands/definitions.js`. `CHANGELOG.md` gets one section, and the changelog card reads it.

# Uplift bot

A Discord bot that builds and runs the Uplift server: it creates the channels, roles and pinned posts on first start, scores websites out of 100, keeps the place tidy, answers support questions, and answers with big panels (picture, sections, buttons, two or three pages). 55 slash commands, English and German, one card design in ink, cream and gold.

## What it does

- **First start builds the server.** Categories, channels, Member/Admin roles, and the pinned welcome and announcement posts. It is idempotent: a second start adds nothing and posts nothing twice.
- **Website audit.** `/score` gives a score out of 100 with a bar and a fix list. `/audit` shows all ten checks, ticked or crossed. `/compare` shows what Uplift would change.
- **Support assistant.** The "Ask the assistant" button in `#support` opens a private thread and answers there; `/ask` answers one question in private. It knows Uplift from `src/knowledge.js`, runs the ten checks on a pasted link, and hands over to a person with "Talk to a human". `/assistant-stats` shows the numbers for staff.
- **Moderation.** Kick, ban, timeout, warn, clear, slowmode, lock and unlock. Each destructive action asks for a confirm first. Every action lands in `#mod-log`.
- **Automod.** Invite links from non-members and spam (5 messages in 5 seconds) are removed and logged.
- **Community.** Polls, tickets, feature ideas, reminders, XP with `/rank` and `/leaderboard`, self roles, events, giveaways, server numbers, and a setup check.
- **Two languages.** English and German per server with `/language`. New members get the welcome card and the Member role.

## Commands (55)

| Group | Commands |
| --- | --- |
| Start here | `/support` `/ask` `/profile` `/help` `/ping` `/status` `/rules` `/language` `/site` `/invite` `/about` `/badges` |
| Studio | `/score` `/audit` `/compare` `/theme` `/colors` `/demos` `/price` `/links` `/faq` `/changelog` `/roadmap` |
| Community | `/poll` `/serverinfo` `/userinfo` `/idea` `/ideas` `/suggest` `/report` `/rank` `/leaderboard` `/remind` `/ticket` `/close` `/stats` `/welcome-preview` `/roles` `/apply` `/event` `/events` `/giveaway` |
| Moderation | `/announce` `/kick` `/ban` `/timeout` `/warn` `/clear` `/slowmode` `/lock` `/unlock` `/setup-check` `/support-stats` `/ticket-stats` `/assistant-stats` |

## The support assistant

The knowledge lives in one file: `src/knowledge.js`. What Uplift does, the price words, the three demos, the styles, what the score means, the waitlist and the server. Edit that file, not the prompt.

- **Key.** The bot reads `GEMINI_API_KEY` from the environment only, sends it in a header, never logs it and never puts it in an error. Without a key it still answers: every written answer comes from the same knowledge file.
- **Limits.** Ten questions per member per hour, three hundred per day for the server, twelve seconds per call, five hundred tokens per answer, nine hundred characters per reply.
- **Handover.** After three answers, or as soon as a member asks for a person, the answer carries "Talk to a human": a ticket like `/support`, with the conversation pasted in as a text file.

## Run it

```bash
cp .env.example .env      # paste the bot token, keep GUILD_ID, add GEMINI_API_KEY
npm install
npm start
```

`npm start -- --setup-only` logs in, registers the commands, builds the server, prints what it created, and exits. Use it once, then run the normal start on your host.

The bot needs **Server Members** and **Message Content** intents in the Discord Developer Portal. Presence stays off.

## Test and preview

```bash
npm test        # commands, setup, score, design, panels, part 5, assistant, tickets, EN/DE
npm run dry     # no login: builds every command and prints the count
npm run preview # writes docs/preview/uplift-bot-cards.{html,png} at 390 px
```

The tests use a fake guild and a fake model. They never contact Discord and never use a key.

## Deploy

[`DEPLOY.md`](DEPLOY.md) has the exact Developer Portal steps, the invite link with the needed permissions, and two free hosts: Railway, and an Oracle Cloud Always Free VM with Docker.

The container reads `DISCORD_TOKEN`, `GUILD_ID`, `SITE_URL`, `DATA_DIR` and `GEMINI_API_KEY` from the environment. Put a volume on `DATA_DIR` to keep warnings, ideas, XP and the assistant numbers over restarts.

## Design

Everything is drawn by `src/ui/`: one palette (ink `#0B0B0C`, cream `#F4F2EE`, gold `#C08A2E`, warm grey `#82622A`, soft red, green), unicode marks instead of emoji (◆ ▸ ─ ╱ █ ░ ✓ ✕), a monospace bar for every number, and the footer `Uplift · v1.7.0`. Content cards are gold, a pass is green, an error is red.

## Licence and token

The code is here to run the Uplift server. Never commit a token: `.env`, `.env.local`, `data/` and `node_modules/` are ignored. If a token leaks, reset it in the Developer Portal.

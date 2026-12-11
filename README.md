# Uplift bot

A Discord bot that builds and runs the Uplift server: it creates the four categories, the channels, roles and pinned posts on first start, scores websites out of 100, keeps the place tidy, answers support questions, and answers with big panels (picture, sections, buttons, two or three pages). 81 slash commands, a changelog the bot writes by itself, a score by direct message, share tools, live numbers from the site, a wall of upgraded sites, English and German, one card design in ink, cream and gold, and a build and an upgrade straight from Discord.

## What it does

- **First start builds the server.** Four categories, 25 channels (24 rooms and the voice room **Lounge**), Member/Admin roles, and one pinned card per room. It is idempotent: a second start adds nothing and posts nothing twice. The layout is in `LAYOUT` in `src/setup.js`: **Support** (`#start-here`, `#rules`, `#announcements`, `#changelog`, `#support`, `#ask-the-assistant`, `#open-a-ticket`, `#faq`), **Uplift** (`#uplift`, `#wall`, `#stats`, `#demos`, `#styles`), **Community** (`#general`, `#introduce-yourself`, `#design-talk`, `#show-your-site`, `#off-topic`, voice `Lounge`), **Staff** (`#mod-log`, `#applications`, `#reports`, `#bugs`, `#staff-notes`, `#team-chat`). `#bugs` stays open to members.
- **A changelog the bot writes.** On every start the bot compares `VERSION` with the last version in `DATA_DIR/changelog.json`. A new version posts one card in `#changelog` with the version, the changes from `CHANGELOG.md` (or a generated list of the new commands) and the build date. A restart posts nothing twice. `/changelog` shows the last five entries in a panel.
- **Every command explains itself.** `/help` shows a group at a time with the same menu. Under each command: one line, an `Example`, and a `Note` where it hides something, like the 24-hour rule in `#show-your-site`. Staff see the permission word; members do not. The words live in the i18n parts 23 to 25, and `test/piece27.test.js` fails on a gap, on English and German drift, or on a count other than 81.
- **Website audit.** `/score` gives a score out of 100 with a bar and a fix list. `/audit` shows all ten checks, ticked or crossed. `/compare` shows what Uplift would change.
- **Build and upgrade from Discord.** `/build` takes one of the 11 styles, one line about the business and the language, then builds the site and returns the name, the style, the pages, a preview link and the zip. `/upgrade` takes a link, or sends you to the site for a file, then the strength, asks once because a job is spent, and returns the score before and after, the facts and pictures kept, the result page and the code.
- **Support assistant.** The "Ask the assistant" button in `#support` opens a private thread and answers there; `/ask` answers one question in private. It answers from `src/knowledge/`: the words of the site pages, read at boot, and the commands here. It runs the ten checks on a pasted link and hands over to a person with "Talk to a human". `/assistant-stats` shows the numbers for staff.
- **Moderation.** Kick, ban, timeout, warn, clear, slowmode, lock and unlock. Each destructive action asks for a confirm first. Every action lands in `#mod-log`.
- **Automod.** Invite links from non-members and spam (5 messages in 5 seconds) are removed and logged.
- **Community.** Polls, tickets, feature ideas, reminders, XP with `/rank` and `/leaderboard`, self roles, events, giveaways, server numbers, and a setup check.
- **Live numbers.** `/stats` is a small dashboard: visitors, checks, upgrades, the average score before and after, the waitlist and a seven-day chart. The pinned panel in `#stats` edits the same message every five minutes, and survives a restart. The numbers come from one public function; when it does not answer, the panel says the numbers are warming up instead of showing zeros. `/visits` shows the chart alone.
- **The wall.** `/wall` shows other people's upgraded sites, three per page, with the before and after score, the visits when the stats feed has them, the style, and a badge: took the upgrade, or still deciding. `/wall visits` sorts by the most visited, `/wall top` ranks ten, `/wall random` picks one. `/goal`, `/guess`, `/streak`, `/style-vote`, `/hall-of-fame`, `/site-of-the-week`, `/my-stats` and `/subscribe` build on the same data.
- **Two languages.** English and German per server with `/language`. New members get the welcome card and the Member role.

## Commands (87)

| Group | Commands |
| --- | --- |
| Start here | `/start` `/support` `/ask` `/answer` `/profile` `/ping` `/status` `/stats` `/visits` `/link` `/my-sites` `/my-builds` `/unlink` `/rules` `/language` `/site` `/invite` `/docs` `/about` `/badges` |
| Studio | `/score` `/audit` `/compare` `/build` `/upgrade` `/theme` `/colors` `/demos` `/price` `/links` `/faq` `/changelog` `/roadmap` |
| Community | `/poll` `/serverinfo` `/userinfo` `/idea` `/ideas` `/suggest` `/report` `/rank` `/leaderboard` `/remind` `/ticket` `/close` `/wall` `/goal` `/hall-of-fame` `/guess` `/streak` `/style-vote` `/random` `/my-stats` `/subscribe` `/digest` `/welcome-preview` `/roles` `/apply` `/event` `/events` `/giveaway` `/feedback` |
| Staff | `/announce` `/kick` `/ban` `/timeout` `/warn` `/clean` `/slowmode` `/lock` `/unlock` `/note` `/permissions` `/milestone` `/site-of-the-week` `/server-reset` `/server-reset-cancel` `/setup-check` `/support-stats` `/ticket-stats` `/unanswered` `/assistant-stats` `/knowledge` `/health` |

`/help` is still a hidden alias: it is registered and works, but no list shows it.

## Score by DM

There is no `/dm-score` command: the DM is the command. Send the bot a link in a private message and it answers with the score out of 100, the three best fixes and a button to the site. The same limit as `/ask` applies: ten scores per person per hour, three hundred per day. Anything that is not a link gets one polite line, and the bot does nothing else in a DM: no commands, no staff tools, no files. The path in `src/features/dm-score.js` never touches a guild, so it works with no server at all.

## Share tools

`/answer` quotes the knowledge file your answers come from, and `/unanswered` shows staff the answers that did not help. Both are in the lists above.

`/links` carries the three share tools as options, so no more commands are needed:

- `/links tool:badge url:<site>` gives a small inline SVG badge that links to the site with a UTM, the exact HTML to paste, and one line that it is optional.
- `/links tool:sharecard url:<site>` gives a 1080×1080 before-and-after card drawn in code (`src/ui/font.js`, `src/features/share.js`) with the site name, both scores and the gold rule, plus a short post text to copy.
- `/links tool:referral` gives the member's code (`UP-` and five hex characters, stable per member) and how many people used it. `/profile` shows the same line. A referral is recorded once per member.

`/links` with no options is still the old link panel.

## The support assistant

The words live in `src/knowledge/`: `site.en.js` and `site.de.js` hold the built-in copy of every page, and `search.js` finds the pages a question is about. Edit those files, not the prompt.

At boot the bot reads the real site pages once: `/`, `/ai/`, `/build/`, `/best`, `/wall`, `/for/`, `/numbers`, `/status` and `/support`. A page that answers replaces its built-in copy and is marked `live`. A 404, a page that takes longer than 2 s (3 s for the whole read) or no network at all keeps the built-in copy and leaves a note, so the bot always starts. `/knowledge` (staff) reads the site again without a restart and shows the source, the size and the time of the last good read. The last good copy waits in `DATA_DIR/knowledge.json` and is used first at the next boot.

In a ticket room every staff reply gets three buttons: **Save as an answer**, **Save as FAQ** and **Never mind**. A saved fact keeps the question as the member asked it, the reply, the language, the staff name and the date, in `DATA_DIR/answers.json`, read at boot like the site copy. A later question uses a saved fact first, and only when the words match well: three shared words, almost the whole saved question and most of the new one. A weak match uses no fact. `/answers` (staff) lists the facts, newest first, ten per page, each with a Remove button and a plain confirm. A fact saved as FAQ also appears in `/faq`. The rule is shown once, with the first fact: saved answers come from staff only, and a member can never teach the bot.

Ticket care: a ticket with no message for 7 days gets one calm line, and after 14 quiet days it closes itself. A staff close picks one of four reasons (solved, no reply, made by hand, wrong place) and keeps it in the log. `/recap` (staff) shows the week in one card, and the bot posts the same card in `#staff-notes` on Monday at 09:00 Berlin.

- **Key.** The bot reads `GEMINI_API_KEY` from the environment only, sends it in a header, never logs it and never puts it in an error. Without a key it still answers: every written answer comes from the same knowledge file.
- **Limits.** Ten questions per member per hour, three hundred per day for the server, twelve seconds per call, five hundred tokens per answer, nine hundred characters per reply. The DM score uses the same counter, under the bucket `direct-message`.
- **Handover.** After three answers, or as soon as a member asks for a person, the answer carries "Talk to a human": a ticket like `/support`, with the conversation pasted in as a text file.

## Server reset and permissions

`/server-reset` shows the plan first, then needs the word RESET in a modal. It removes only the channels, categories and roles listed in `DATA_DIR/manifest.json` and builds the default layout again. A channel the bot did not create is never in that file, so it is never removed. One reset per ten minutes; `/server-reset-cancel` drops a waiting confirm. The first start after 1.8.0 adopts objects that match the layout exactly, so older servers get a manifest too.

Every command carries a default permission. Staff commands (`/clean`, `/slowmode`, `/lock`, `/unlock`, `/note`, `/permissions`, `/giveaway`, `/poll`, the three stats commands) are hidden from normal members; `/server-reset` needs Administrator. `/permissions` lists all of it. No command works in a DM.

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
npm test        # commands, setup, score, design, panels, assistant, tickets, glass, EN/DE
npm run dry     # no login: builds every command and prints the count
npm run preview # writes docs/preview/uplift-bot-cards.{html,png} at 390 px
```

The tests use a fake guild and a fake model. They never contact Discord and never use a key.

## Deploy

[`DEPLOY.md`](DEPLOY.md) has the exact Developer Portal steps, the invite link with the needed permissions, and two free hosts: Railway, and an Oracle Cloud Always Free VM with Docker.

`/build` and `/upgrade` call the site's own public functions (`upl-build`, `upl-upgrade`) with the anon key in `UPLIFT_STATS_KEY`; `UPLIFT_SITE_URL` overrides the base URL. Without the key both commands answer one line that the site connection is not set up yet, and every other command keeps working.

The keys are read in `src/config.js`, and a key is never logged:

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

The anon key reads public functions only. Put a volume on `DATA_DIR` to keep warnings, ideas, XP, tickets, the roadmap copy and the assistant numbers over restarts.

## The cards that go out by themselves

| Card | Room | When |
| --- | --- | --- |
| Changelog card | `#changelog` | First start of a new version, once |
| Stats panel (edited, not reposted) | `#stats` | Every five minutes |
| Daily digest | `#stats` | Every day at 08:00 Berlin, window 08:00–08:04:59 |
| Weekly report for the team | `#staff-notes` | Every Sunday from 18:00 Berlin, once that day |
| Roadmap copy | `DATA_DIR/roadmap.json` | At most once every ten minutes |
| Site words | `DATA_DIR/knowledge.json` | At boot and on `/knowledge`, only after a good read |
| Saved answers | `DATA_DIR/answers.json` | When staff saves a reply in a ticket |
| Moderation and ticket log | `#mod-log` | On the action |

The day guards live in `DATA_DIR`, so a restart the same day posts nothing twice.

## Changes go through patches

Every change lands on `main` as numbered parts in `patches/`:

1. One part per file group, `patches/47.patch`, `48.patch` and so on, under 6000 bytes, split at a file boundary, in order, one context line per hunk.
2. Every part is checked with `git apply --check` against a clean tree before the push, and against a fresh clone after it.
3. `.github/workflows/apply-patch.yml` runs on a push that touches `patches/[0-9]*.patch`: it applies every numbered patch that still fits, runs `npm ci`, `npm test` and `npm run dry`, then commits as `Apply the patches in patches/ (v<version>)`.
4. The version is in `package.json`, `package-lock.json`, `src/ui/theme.js` and `src/commands/definitions.js`; `CHANGELOG.md` gets one section, and the changelog card reads it.

## Design

Everything is drawn by `src/ui/`: one palette (ink `#0B0B0C`, cream `#F4F2EE`, gold `#C08A2E`, warm grey `#82622A`, soft red, green), unicode marks instead of emoji (◆ ▸ ─ ╱ █ ░ ✓ ✕), a monospace bar for every number, and the footer `Uplift · v1.24.0`. Content cards are gold, a pass is green, an error is red.

The look is gold on ink glass, and `src/ui/theme.js` holds it: the ink ground, the gold accent, the soft gold rule and the footer. A list or a choice panel is one container block with a gold accent, a header, its rows, a select menu and buttons. When a client cannot send a container, `src/ui/panel.js` sends the same page as a clean embed with the same colours, so a panel never fails to send.

`/support` is the main door: categories as a select menu, the answer as a follow-up panel, and a back and a close button. `/help` is the command list: the same group menu, one card per group, two cards for a long group, and the example under every command. `/profile` shows the member's gold card: joined date, linked Uplift account, the counts of sites and builds and the badges. The six badges come from real data only (early member, first site, first build, linked account, server booster, ten sites) and are kept in `DATA_DIR`.

## Licence and token

The code is here to run the Uplift server. Never commit a token: `.env`, `.env.local`, `data/` and `node_modules/` are ignored. If a token leaks, reset it in the Developer Portal.

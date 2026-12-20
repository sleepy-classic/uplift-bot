# Uplift changelog

Newest first. The bot reads the section of the current version and posts it in
`#changelog` once, on the first start of that version. Edit the words here; the
bot follows.

## 1.33.2 — 2026-12-20

- **Command groups.** The long command list now uses three groups: `/admin` for server settings and owner tools, `/room` for the wall and upgrade tools, and `/account` for your account, profile and reminders. The bot now has 74 top-level slash commands plus one profile menu command, 75 in total, with 25 free places under Discord's limit of 100.
- **No feature changed.** Each folded command is a subcommand with the same options and the same reply, for example `/admin age-gate` or `/room show`. The five start commands `/setup-check`, `/language`, `/upgrade`, `/build` and `/help` stay at the top level.

## 1.33.1 — 2026-12-20

- **16+ confirmation before build.** Before a member's first `/build` or `/upgrade` in a server, the bot shows a private gold card. "I am 16 or older" records the confirmation once per member and server. "No" stores nothing, and the member can still use the other commands.
- **Admin setting `/age-gate`.** A server admin can turn the confirmation card off or on. It is on by default.
- **Age entry in `/mydata`.** `/mydata` lists the age confirmation with the date and the button press. "Delete my data" removes it. No birth date is asked or stored.
- **Command count.** `/age-gate` is a new command, so the bot now registers 95 commands.

## 1.33.0 — 2026-12-20

- **First-minute welcome.** When Uplift joins a new server, it sends one short setup card in the first channel it can post in, or a private message to the person who added it. The card has one button that opens the language choice and the first upgrade offer. Old servers do not get the welcome again on a restart.
- **`/help` rebuilt.** One private card shows the five start commands, the bot version and the server language. A menu holds six categories: build, sites, account, billing, admin and more. Every command has a one-line description.
- **Failure cards.** Every failed action now says in plain words what happened and gives one next step, in the server language. A missing permission, a limit or a failed network call no longer shows a raw error.
- **`/mydata` with deletion.** The new private command lists what the bot stores about the member, why it keeps each item and how long. One Secondary button opens a typed DELETE or LÖSCHEN confirm. Deleting removes the member's records, ticket log entries and transcripts, while guild language and guild settings stay and have a separate owner and admin path.
- **Language handling.** The bot follows the server language chosen with `/language`. When a server has not chosen one, it uses the member's Discord language when it can: German or English, else English. Members can keep their own language choice.
- **Command count.** There is one new command, `/mydata`, so the bot now registers 94 commands.

## 1.32.0 — 2026-12-19

- `/help` now uses five gold buttons with short pages of at most seven commands each.
- Upgrade and build cards show the before and after picture of the site.
- Every command that waits on the network now answers in time and says what failed in plain words.
- A missing setup value now stops the bot with one clear line that names it.

## 1.31.0 — 2026-12-14

- One ticket path: `/ticket` answers with one gold card, one category menu (site upgrade, account and billing, bug, other) and one short form. No long text, no second menu.
- The form opens one private room with a gold card: the words, who opened it, when, a quiet "Waiting for the team" line, and Claim and Close.
- Claim is one press and the card names the one who took it. Close writes the closed line, renames the room `closed-…` and clears the record.
- The person who opened the ticket gets one DM when the team answers. Later answers send nothing.
- A right click on a member has a new "Profile card" menu: plan, sites checked, tickets, last check and joined date in one short card.
- A new one-tap site check: the last step of the check flow has a Check now button, a short form for the link and a gold score card with three fixes, every check and the last checks of the server.
- The score is kept for five minutes. A second look costs no network and no wait, and two presses for the same site share one read. `/score`, `/audit`, `/compare` and the share tools read the same cache first.
- `/health` shows the measured reply time (p50 and p95 of the last two hundred presses), the cache hits, and the slowest command of the last hour.
- No new slash command, so the count stays 93. The member menu is a user command, not a slash command.

## 1.30.0 — 2026-12-14

- One card builder, one look. No emoji, no box characters, no plain text reply: every message the bot sends is one gold embed card with a short title, short lines and the footer.
- New /brief: a short form, a saved brief and a private thread with the plan picker.
- New /plan: your plan, the sites used this month, what is left and all four plans.
- New /referral: your code, the partner code UP-1ED82, and one saved code per member.
- /help is back: the command list, group by group, in one private card.
- Prices follow the offer: free, Premium 24.99 EUR a month for 5 sites, Max 49.99 EUR a month for unlimited sites, code alone 19 EUR.
- The patch pipeline is gone. One branch, one push, no patch files.
- Four new commands, so the count is 93.

## 1.28.0 — 2026-12-11

- In a ticket room every staff reply gets three buttons: save as an answer, save as FAQ, never mind.
- A saved fact keeps the question, the reply, the language, the staff name and the date, in `DATA_DIR/answers.json`, read at boot like the site copy.
- Saved facts answer first when the words match well. The bar is high: three shared words, almost the whole saved question and most of the new one. A weak match uses no fact.
- `/answers` (staff) lists the facts, newest first, ten per page, each with a Remove button and a plain confirm.
- A fact saved as FAQ also shows in `/faq`.
- A ticket with no message for 7 days gets one calm line, and closes itself after 14 quiet days. A staff close keeps one of four reasons: solved, no reply, made by hand, wrong place.
- `/recap` (staff) shows the week in one card; the same card goes to `#staff-notes` on Monday at 09:00 Berlin.
- Two commands are new, so the count is 87.

## 1.27.0 — 2026-12-11

- At boot the bot reads the real site pages once, with a 2 s timeout per page and 3 s in total, and answers from those words.
- A page that answers replaces the built-in copy and is marked `live`. A 404, a slow page or no network keeps the built-in copy and leaves a note.
- `/knowledge` (staff) reads the site again without a restart and shows each page's source, size and the last good read.
- The last good copy waits in `DATA_DIR/knowledge.json` and is used first at the next boot.
- `/start` is the front door: one gold card, the name, one line and rows of two buttons to the site, the wall, help and tickets.
- `/help` matches the code, group by group, one line per command. Two commands are new, so the count is 85.

## 1.26.0 — 2026-12-11

- `/ask` answers only from a small local file of the site pages and the commands here, in `src/knowledge/`. No price, time, limit or promise from anywhere else.
- A question the file cannot answer gets one plain line and a ticket button. The bot does not guess.
- Every answer ends with two buttons: "That helped" and "Not quite". One tap, counted on the server. "Not quite" offers "Open a ticket".
- A ticket opened from an answer carries what they asked before: the question, the answer and the three last messages.
- `/unanswered` shows staff the ten newest "Not quite" questions, newest first, each with one button for the ticket.
- `/answer <words>` quotes the closest pages of the same file and uses no AI.
- New tests cover the grounding, the buttons and their counts, the handover card, the order of `/unanswered`, the `/answer` matches and both languages.
- Two commands are new, so the count is 83.

## 1.25.0 — 2026-12-11

- One look everywhere: gold `#E6D6B8` on ink, a gold-trimmed title, one bold headline, a thin rule of box characters and the footer with the version.
- Four real cards: the check card with the ten-block bar and the three biggest fixes, the before-and-after card, the wall and the leaderboard as ranked lists with bars, and the price and the free page.
- Every card with an action carries the site buttons, two per row: check my site, see the demo, try it free, get the code. Never more than five.
- One header picture, gold glass on ink, 1200 x 300 and under 120 KB, at `docs/assets/header.png`. It sits on `/support`, `/status` and the help panel.
- Both languages keep the same shape, with no emoji and no wall of text. The panels stay readable on a phone.
- New tests cover every card and every button set, and `/status` still says the version.
- The command count stays 81.

## 1.24.0 — 2026-12-11

- Every one of the 81 commands has a line, an example and the permission word, in English and in German.
- `/help` keeps the category picker and shows an "Example" line under every command, plus a short note where a command hides something.
- A member never sees the permission word. Staff see who may use each command.
- A new test fails when a command has no line, no example, no permission line, or when English and German disagree.
- `README.md` and `DEPLOY.md` now describe the 81 commands, the rooms, the keys, the daily and weekly cards and the patch route.
- The command count stays 81.

## 1.23.0 — 2026-12-11

- `/ask` takes one picture: png, jpg or webp, 8 MB at most. The bot reads the size and the type first and says in one line what is allowed.
- With a picture, the answer is about the words and the picture together. A picture with no words gets a short answer and one question.
- The picture is used for that one answer. Nothing writes it to disk.
- The card in the ticket says "Picture attached" and carries a small copy, so staff see what the member saw.
- The answer prompt calls the picture "a customer picture". The bot never repeats private text from a picture, and never a phone number or an email address.
- The command count stays 81.

## 1.22.0 — 2026-12-11

- The bot reads the open issues and the open pull requests of the shop repo every ten minutes and keeps a small copy.
- `/roadmap` shows "In the next version", "Being built now", "Waiting for you" and "Planned", straight from that copy.
- When the read fails, the card keeps the last good copy and says when it was last read. With no copy it says the list cannot be read right now.
- A new option on `/announce` posts the "Being built now" list in #roadmap. It posts nothing when the list has not changed.
- Every line is the number, a short title, and the label or the version. "Planned" shows ten lines and a button for more.
- The command count stays 81.

## 1.21.0 — 2026-12-11

- Every Sunday at 18:00 Berlin the bot posts one short report for the team in `#staff-notes`.
- It shows the tickets opened, closed and still open, the slowest first answer, the `/ask` answers and the share that got "Yes, it helped", the checks from #show-your-site and their average score, and the ideas of the week.
- One closing line says the single biggest thing to fix next week, picked from those numbers. A thin week says "Not enough this week to pick one."
- The Sunday guard works like the daily card: one card per Sunday, computed from Berlin time, also after a restart later that day, never twice.
- Every number comes from the bot's own store or the site's feed. A missing number prints "-". Staff can post the card at once with `/digest weekly`.
- The command count stays 81.

## 1.20.0 — 2026-12-11

- A member drops a link in `#show-your-site` and the bot checks it by itself, in a private thread under the message.
- The card shows the score out of 100, the failing checks with one short fix line each, and two buttons: "Upgrade it on the site" and "Full audit".
- One check per link per 24 hours. A repeat answers with the last score and when the check can run again.
- A message with no link, a link that is not http, a bot or a staff member: no thread, no answer. A failed check gets one honest line, never a score that was not measured.
- A "Remove" button deletes the thread. Only the member who posted the link or staff can press it.
- The stats card and `/stats` count the checks from the room this week. The command count stays 81.

## 1.19.0 — 2026-12-11

- Every `/ask` answer and every `/support` answer carries three quiet buttons: "Yes, it helped", "Not quite" and "Get a human".
- One tap, then the row becomes a short thank-you line. One vote per member per answer, and an old answer still takes a vote.
- Each vote is kept with the command, the topic, the language and the day. Staff see counts only, never a name and never free text.
- `/assistant-stats` shows the answers of this week, the helpful votes, the not-quite votes, the share and the three topics with the most "Not quite". A quiet week shows "-", never a made-up number.
- "Get a human" opens the ticket flow that was already there. The command count stays 81.

## 1.18.0 — 2026-12-11

- On start the bot looks at the four keys and the two rooms it needs, and says plainly what it cannot do.
- Each missing thing becomes one short line, like "No `UPLIFT_STATS_KEY`: `/stats` and `/vitals` show one quiet line." A key value never appears, only its name.
- The lines go once, in one small card in `#staff-notes`, and only when something is missing. A clean start posts nothing at all.
- Staff ask for the same card at any time with `/health check`, in private. With nothing missing it says all 4 keys and 2 channels are ready.
- The command count stays 81.

## 1.17.0 — 2026-12-11

- On the first start after an update the bot posts one gold card in `#changelog` by itself: the section of that version, the version in the title and a link to every version.
- The version is stored only after the card went out, so a missing channel or a failed post is tried again on the next start.
- A first boot with no stored version saves the version quietly and posts nothing.
- One version is never posted twice.
- Staff post the card at once with `/changelog post`. The command count stays 81.

## 1.16.0 — 2026-12-11

- A new member gets one welcome panel: the server name, the line "Free to look. 29 EUR to keep the code.", three buttons and the tour.
- The panel goes by DM when the DMs are open. A closed DM is skipped quietly.
- The old plain welcome text in `#start-here` is replaced, never posted twice.
- Four ping roles are buttons in `/roles`: one tap adds, the next tap takes it off.
- The bot creates a missing role once, by name, and names the permission it needs.
- `/digest` takes `post`: the daily card at once, for staff.
- The card shows sites, upgrades, the top style, the open tickets and the newest site with a link. An unknown number prints "-", a quiet day says so, and one card per Berlin day goes out at 08:00 in `#stats`.
- The command count stays 81.

## 1.15.0 — 2026-12-11

- `/build` makes a site here: one of the 11 styles, one line about the business, then the language. The card shows the name, the style, the pages, a preview link and the zip.
- `/upgrade` takes a link, or sends you to the site for a file, then the strength, then a confirm that names the link and spends one job.
- Both use the shared flow: a choice first, a modal with one line, Cancel on every step, and a gold card at the end.
- A failure is one clear line with the reason the site gave, and a Retry button. Without a site key the commands say so and never crash.
- The command count is 81.

## 1.14.0 — 2026-12-11

- One shared flow for the commands that need input: a choice first, then one short line, then the card.
- Every step says where it is, has a Cancel, and a problem is one clear line.
- `/link` asks what you want to do first, then takes the six-digit code in one form.
- `/unlink` needs the account name typed in before anything goes away.
- `/my-sites` and `/my-builds` show a pick list once you have more than five; five or fewer keep the old card.

## 1.13.0 — 2026-12-11

- A ticket starts with a category: apply for something, need help, bug, billing, idea or other.
- Three short steps in a row: what you want, the details, then an optional link. Every step says where it is and has a Cancel.
- One gold card at the top of the room: category with its icon, requester, what, details, link and the time in Berlin.
- The team claims a ticket, closes it with one of three reasons, and reopens it while the room is open.
- Every ticket is logged in `DATA_DIR`, so the count per category can be read later. `/ticket-stats` shows the last ten.
- The person who opened the ticket gets a thank-you panel with the number, and a DM with the reason when the team closes it.

## 1.12.0 — 2026-12-11

- Every panel and every embed is gold on ink glass: one accent colour, a soft gold rule and `Uplift · v1.12.0` in the footer.
- A panel that cannot send a container goes out as a clean embed with the same colours, so nothing fails to send.
- `/support` is the main door: pick a category, read the answer, then go back or close. `/help` stays a hidden alias.
- `/profile` is your gold card: joined date, linked account, sites, builds and your badges. The top three show as small pictures.
- Six badges, all from real data: early member, first site, first build, linked account, server booster and ten sites. They live in `DATA_DIR` and stay after a restart.
- `/my-sites` lists your sites in a select menu, one row each.

## 1.11.0 — 2026-12-11

- `/link` joins your Discord account to your Uplift account with the six-digit code from `/account`.
- `/my-sites` shows your published sites, two per page, with views, version and live or offline.
- `/my-builds` lists your recent builds with the score and the style.
- `/unlink` asks once, then says that your sites stay on the site.
- The profile shows a linked mark, a My sites button and a Connect button.
- `/health` is owner only: version, uptime, memory, the keys as ticks, the last ten command errors and the last good API answers.
- `/stats` reads the live function every minute and shows one quiet line when it fails.
- Every API call stops after six seconds and retries once. No code and no key is ever logged.

## 1.10.0 — 2026-12-10

- The server has four categories and 25 rooms, every one in the manifest.
- `#changelog` writes itself: one card per version, no duplicate after a restart.
- A link in a direct message comes back as a score with the three best fixes.
- Badge, share card and referral code live under `/links`.
- The wall shows visits after the upgrade and sorts by them.
- The channel topics and the pinned cards were rewritten for the new layout.

## 1.9.0 — 2026-12-09

- A live panel in `#stats`: one message, edited every five minutes.
- The wall of upgraded sites, three per page.
- Twenty features, from `/goal` to `/style-vote`.

## 1.8.0 — 2026-12-08

- The manifest: a reset removes only what the bot made.
- Notes, polls, feedback and the server reset.

## 1.7.0 — 2026-12-07

- The support assistant, `/ask` and the handover to a person.

## 1.6.0 — 2026-12-06

- Tickets with a reason and a transcript, roles, applications, events and giveaways.

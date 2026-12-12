# What this upgrade added

This piece makes the Uplift bot behave like the biggest Discord support bots.
Every part below is in the code of this repo (version 1.28.0). Each part names
the competitor it came from, with the vendor page as the source.
"Not confirmed" means the vendor page does not show that feature.

## Short list

| # | Part | New in this upgrade? |
|---|------|----------------------|
| 1 | One main panel: six buttons and a language menu | yes |
| 2 | `/help` removed; the whole command list sits behind a button | yes |
| 3 | Rating after a close, 1 to 5, one tap | yes |
| 4 | Staff leaderboard for the week | yes |
| 5 | SLA ping after 15 quiet minutes | yes |
| 6 | Three-path welcome for a new member | yes, the three paths |
| 7 | Design library and command list as bot knowledge | yes |
| 8 | No cross mark in any card | yes |
| 9 | Transcript saved as a file | no, it was already there |
| 10 | English and German for every new text | yes, for the new texts |

## 1. One main panel

**What it is.** One message in `#panel`, posted once. Six buttons and a
language menu: open a ticket, ask the assistant, site status, our links, staff
area, all commands. A click is enough; nobody types a second command.
After a restart the bot edits that saved message and never posts a new one.

**Where.** `src/features/main-panel.js` (the cards and `ensureMainPanel`),
`src/setup.js` (the `panel` room and the call at boot),
`src/features/ui-router.js` (the six buttons and the two menus).

**Competitor.**

- Ticket Tool panels with buttons and a dropdown:
  https://ticket-tool.app/docs/concepts/panels — "A panel is the message
  members click to open a ticket ... with buttons, a dropdown or emoji
  reactions".
- Helper.gg panel: https://helper.gg/ — "Respond to tickets directly from the
  panel".
- MEE6 ticket panel: https://wiki.mee6.xyz/en/plugins/ticketing.

**Language menu.** Ticket Tool has a per-server bot language, not a choice for
one member: https://ticket-tool.app/docs/dashboard/localization ("This is
per-server text, not per-member"). A member-facing language picker is therefore
**not confirmed** at any vendor. Our menu is a small addition: a member picks
English or German for their own replies, and the server setting still decides
what the rooms show.

## 2. `/support` is the only door

**What it is.** The `/help` command is gone. `/support` is the one door, and the
command list is a button on it, group by group, with live counts from the one
command registry. Every command listed really exists.

**Where.** `src/commands/definitions.js` (the `help` entry is removed),
`src/commands/general.js` (no help handler), `src/commands/support.js` (the new
`support:cmds` button), `src/features/main-panel.js` (`commandsSpec`).

**Competitor.** Ticket Tool answers in panels and buttons, not in a wall of
commands: https://ticket-tool.app/docs/concepts/panels. Helper.gg keeps its help
inside the panel too: https://helper.gg/features.

## 3. Ticket care

| Part | What it is | Where | Competitor |
|------|------------|-------|------------|
| Transcript file | The room is saved as a text file in `DATA_DIR/transcripts` and sent to `#mod-log` | `src/features/tickets.js` (`buildTranscript`, `saveTranscript`) | Ticket Tool: https://ticket-tool.app/features |
| Rating, 1 to 5 | After a close the member gets one card with five buttons in a DM. One tap, saved in `store.json` | `src/features/ticket-rating.js`, `src/features/tickets.js`, `src/features/ticket-flow.js`, `src/store.js` | **Not confirmed** as a post-close rating at Ticket Tool or Helper.gg: Ticket Tool sells CSAT with SLA tracking on Pro (https://ticket-tool.app/faq), but no public page shows the member's one-tap card |
| Staff leaderboard for the week | Tickets closed and claimed per staff member in the last seven days, from `DATA_DIR/tickets.json` | `src/features/ticket-rating.js` (`staffOfWeek`, `leaderboardSpec`), staff area in `src/features/ui-router.js` | Ticket Tool team tab: https://ticket-tool.app/docs/dashboard/analytics ("The Team tab compares staff workload and response performance"); Helper.gg: https://helper.gg/features ("`-stats` — See staff stats") |
| SLA ping after 15 minutes | A ticket with no first answer gets one calm ping with the staff role, then never again | `src/features/sla.js`, started in `src/index.js` | Ticket Tool first-response SLA: https://ticket-tool.app/docs/dashboard/settings ("Target Response Time ... first-response SLA target") |
| Canned answers | Staff save a reply with three buttons; the saved answer is reused | `src/features/learn.js`, `src/features/learn-offer.js` | Ticket Tool `/canned`: https://ticket-tool.app/docs/commands/tickets |
| First answer time | The first staff reply sets the answer clock, shown in the staff area | `src/store.js` (`ticketFirstAnswer`) | Helper.gg average response times: https://helper.gg/ |

## 4. Three-path welcome

**What it is.** A new member gets one message with three ways in:
**I need help** (opens the real ticket flow), **I want to try the site** (opens
the builder), **I am staff** (opens the team form). Each path ends in the right
place, and the same panel is the pinned card in `#start-here`.

**Where.** `src/features/welcome.js` (`welcomeSpec`, `JOIN_STAFF_ID`),
`src/features/members.js` (the DM on join), `src/features/ui-router.js` (the
staff path opens `applyModal`), `src/i18n/en.part30.js` and
`src/i18n/de.part30.js` (`join.*`).

**Competitor.**

- Discord's own community onboarding questions:
  https://support.discord.com/hc/en-us/articles/11074987197975 — "new members
  get to pick out their own roles and channels ... by answering a few simple
  questions".
- Buttons and dropdowns for a choice: MEE6 documents a button or a dropdown,
  https://help.mee6.xyz/en/articles/620002-how-to-use-reaction-roles-as-a-verification-gate-for-your-community.
- A question-based join flow run by a ticket bot is **not confirmed**: Ticket
  Tool calls its version "Support Flows" on https://ticket-tool.app/faq, but the
  public page describes them as ticket intake forms, not a welcome path.

## 5. Knowledge: site, design library, command list

**What it is.** At boot the bot still reads the pages of the site. It now also
reads `docs/design-library.md` when that file exists, and it adds one knowledge
page per command plus one page that lists all of them. Answers about the bot
therefore cannot drift from the commands that exist.

**Where.** `src/knowledge/live.js` (`DOCS_FILE`, `designEntry`,
`readDesignLibrary`), `src/knowledge/commands.js` (`commandKnowledge`),
`src/knowledge/search.js` (`mergeExtra`), `src/index.js` (the merge at boot),
`docs/design-library.md` (the file itself).

**Competitor.**

- Ticket Tool knowledge base inside Discord:
  https://ticket-tool.app/docs/concepts/knowledgebase ("Staff run `/kb` and pick
  a published article").
- Helper.gg AI trained on your own docs: https://docs.parent.gg/ai-artificial-intelligence-in-tickets/.
- Bot knowledge that includes the command list is **not confirmed** at Ticket
  Tool or Helper.gg.

## 6. No cross marks

**What it is.** No card, panel or command answer draws a cross any more. A check
that did not pass gets a hollow circle (`○`), a pass keeps the tick (`✓`).

**Where.** `src/ui/theme.js` (`S.cross`), `src/features/ticket-flow.js` (the bug
icon). Every card that used the old mark now uses the new one.

**Competitor.** None. This is our own house rule, not a vendor feature.

## 7. Look and language

**What it is.** Every new card uses the site look: gold on ink, glass, one small
picture, short lines. Every new user-facing text exists in English and German,
under the same key, in `src/i18n/en.part30.js` and `src/i18n/de.part30.js`.

**Competitor.** Helper.gg sells translation on Premium:
https://helper.gg/pricing. Ticket Tool ships language packs:
https://ticket-tool.app/docs/dashboard/localization.

## 8. Second batch: files, saved answers, search, workload, status, questions, language

**What it is.** Eight parts, all in the same look, English and German.

1. **Transcript files.** A close writes `DATA_DIR/transcripts/<number>-<member>.txt`
   and one line in `DATA_DIR/transcripts/index.json` with the number, the member,
   the date, the category and the message count. `/transcript <number>` sends
   that file to the team; without a number it lists the newest ten. The index
   keeps 20 files per member and 500 in total.
2. **Saved answers.** `DATA_DIR/answers.json` starts with ten English and ten
   German answers about a website upgrade. `/answers add:<question> answer:<text>`
   saves one, `/answers send:<number>` posts one in the open ticket, and the
   ticket card has a **Saved answers** button with a menu.
3. **Knowledge search.** `/kb <words>` searches the site pages, the design
   library and the command list, and shows the best three matches with a link.
4. **Workload.** The staff area has a **Workload** button: open and closed
   tickets this week per person, the tickets nobody took, the average first
   answer, and the oldest open ticket marked on its line.
5. **Public status.** `/status-public`, and the **Post in this channel** button,
   post one card with the site, the assistant and the wall, each up or down with
   its last check, plus the tickets waiting and the average first answer.
6. **Questions in the ticket.** When a ticket opens, the bot asks three short
   questions in the room (what the site is, what is wrong, the link) and saves
   the answers on the ticket card.
7. **Language.** The language menu saves the choice per member, and every card
   that answers that member reads it.
8. **The start-here card.** A panel card is a components v2 block. Discord only
   accepts it with the v2 flag on every call, and an edit dropped the flag, so
   the card was refused with "components[0][UNION_TYPE_CHOICES]". The flag now
   goes with the edit; an old plain card that cannot become a container card is
   posted again.

**Where.** `src/features/transcripts.js`, `src/features/canned.js`,
`src/features/answer-seeds.js`, `src/features/intake.js`,
`src/features/onboarding.js`, `src/features/workload.js`,
`src/features/public-status.js`, `src/commands/knowledge.js` (`/kb`),
`src/commands/tickets.js` (`/transcript`), `src/commands/answers.js`,
`src/features/learn.js`, `src/features/post-sync.js`,
`src/features/ticket-flow.js`, `src/features/ui-router.js`,
`src/features/main-panel.js`, `src/i18n/en.part31.js`,
`src/i18n/de.part31.js`.

**Commands.** 89 in total, three new in this batch (`/kb`, `/status-public`,
`/transcript`). The rest lives on buttons and options, because Discord allows
8000 characters of command text and a full list passes it.

**Competitor.**

- Transcripts as a file: https://ticket-tool.app/features.
- Canned replies: https://ticket-tool.app/docs/commands/tickets.
- Knowledge base in Discord: https://ticket-tool.app/docs/concepts/knowledgebase.
- Team workload: https://ticket-tool.app/docs/dashboard/analytics.
- Vendor status page: https://status.tickettool.xyz/.
- A member-facing language picker is **not confirmed** at Ticket Tool or
  Helper.gg; both switch the language per server.

## Out of scope here, and why

- **A public website dashboard** (Ticket Tool: https://ticket-tool.app/docs/guides/ticket-bot-with-web-dashboard,
  Helper.gg: https://helper.gg/). Out of scope: this bot has no web app of its
  own and no login, so a dashboard would be a second product, not a bot change.
- **A status page of our own** (Ticket Tool: https://status.tickettool.xyz/,
  Carl-bot: https://carl.gg/status, Midjourney: http://status.midjourney.com/).
  Out of scope: we host no status site, so the panel links to the site's own
  status page and to the Discord status instead (https://discordstatus.com/,
  API: https://discordstatus.com/api).

## Every source, in one place

| Claim | URL | Confirmed? |
|-------|-----|------------|
| Panel with buttons | https://ticket-tool.app/docs/concepts/panels | yes |
| Transcripts | https://ticket-tool.app/features | yes |
| Web dashboard | https://ticket-tool.app/docs/guides/ticket-bot-with-web-dashboard | yes |
| Team workload view | https://ticket-tool.app/docs/dashboard/analytics | yes |
| First-response SLA | https://ticket-tool.app/docs/dashboard/settings | yes |
| Canned replies | https://ticket-tool.app/docs/commands/tickets | yes |
| Knowledge base in Discord | https://ticket-tool.app/docs/concepts/knowledgebase | yes |
| Vendor status page | https://status.tickettool.xyz/ | yes |
| Per-server language only | https://ticket-tool.app/docs/dashboard/localization | yes |
| Panel replies in Helper.gg | https://helper.gg/ | yes |
| Staff stats command | https://helper.gg/features | yes |
| Translation on Premium | https://helper.gg/pricing | yes |
| MEE6 ticket panel | https://wiki.mee6.xyz/en/plugins/ticketing | yes |
| Button or dropdown picker | https://help.mee6.xyz/en/articles/620002-how-to-use-reaction-roles-as-a-verification-gate-for-your-community | yes |
| Discord onboarding questions | https://support.discord.com/hc/en-us/articles/11074987197975 | yes |
| Discord status page | https://discordstatus.com/ | yes |
| Discord status API | https://discordstatus.com/api | yes |
| Carl-bot status page | https://carl.gg/status | yes |
| Midjourney status page | http://status.midjourney.com/ | yes |
| Member-facing language picker | none found | not confirmed |
| Post-close 1 to 5 rating card | none found | not confirmed |

## Top three things staff must do in the panel

1. Open `/support` once and press **Staff area**, to check the panel in both
   languages and see the counts of the day.
2. Close one test ticket, then rate it with one tap in the DM. Check that the
   rating card shows your stars and that the staff area counts it.
3. Open the **Staff of the week** board, then leave one quiet ticket open for
   15 minutes and check that the SLA ping arrives once, with the staff role.

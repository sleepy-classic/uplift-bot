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

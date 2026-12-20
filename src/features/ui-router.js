// Answers every button and menu that is not a command:
// panels, the support flow, profile buttons, votes, pages, the help menu,
// the theme picker, the FAQ, the fix page, the setup fix and tickets.

import { MessageFlags } from 'discord.js';
import { langLabel, normalizeLang, t } from '../i18n.js';
import { DESIGNS, VERSION, bar, designByKey } from '../ui/theme.js';
import { card, errorCard, fixCard, okCard } from '../ui/embeds.js';
import { askConfirm } from '../ui/components.js';
import { getPage, handlePageButton } from '../ui/pages.js';
import { PANEL_FLAGS, buildPanelPayload, page, replyPanel, section, togglePicture } from '../ui/panel.js';
import { hasPerm, isAdmin, isStaff, permName } from '../guards.js';
import { failureLang, failureSpec } from './failure.js';
import { setupGuild } from '../setup.js';
import { checkSetup } from './setupcheck.js';
import {
  buildTranscript,
  closeTicket,
  closeWithReason,
  openTicket,
  closeWithReasonKey,
  reasonSelect,
  TICKET_CLOSE_ID,
  TICKET_REASON_MODAL,
  TICKET_REASON_SELECT,
} from './tickets.js';
// v1.28.0: the three buttons under a staff reply, and /answers.
import { handleLearnPress } from './learn-offer.js';
import { handleAnswersPress } from '../commands/answers.js';
import { openAssistantThread } from './assistant.js';
// v1.26.0: the ticket of an answer, with the question and the answer inside.
import { openAnswerTicket } from '../commands/assistant.js';
// v1.27.0: the three buttons of the front door.
import {
  START_HOME_ID,
  START_TICKETS_ID,
  START_WHAT_ID,
  startSpec,
  startTicketsSpec,
  startWhatSpec,
  ticketRoomOf,
} from '../commands/front.js';
import { isConfirmWord, performReset, resetPlanSpec, resetReportSpec, resetThrottle, resetWordModal, RESET_WORD_MODAL } from './server-reset.js';
import { mayReset, resetNoticeSpec } from '../commands/reset.js';
import { buildResetPlan } from './server-reset.js';
import { pollSpec } from '../commands/general.js';
import { logAction } from './log.js';
import { toggleForPanel } from '../commands/roles.js';
import { decideApplication } from './applications.js';
import { welcomeVariantSpec } from '../commands/panels.js';
import { submitApplication } from './applications.js';
import { cancelAnnouncement, postAnnouncement } from '../commands/general.js';
import { endGiveaway, giveawaySpec } from './giveaways.js';
import { faqPayload, themePayload } from '../commands/studio.js';
import { faqSpec, themeSpec } from '../commands/panels.js';
import { leaderboardSpec, profileSpec } from '../commands/profile.js';
import { roadmapSpec, suggestSpec } from '../commands/extras.js';
// v1.22.0: the "Show more" step of the live roadmap.
import { currentRoadmap } from './roadmap-live.js';
import { config } from '../config.js';
import { answerQuestion, openHuman, openSupportFlow } from '../commands/support.js';
import { handleVote } from './answer-votes.js';
import { AUDIT_ID, REMOVE_ID } from './room-cards.js';
import { handleAudit, handleRemove } from './room-buttons.js';
import { helpAnswer, welcomeAnswer } from '../ui/posts.js';
import { helpPayload } from '../commands/general.js';
import { HELP_SELECT_ID, handleHelpSelect } from './help-pages.js';
import { setupCard } from '../commands/community.js';
import { levelInfo, rankOf, topLevels } from './levels.js';
import { handleWallButton } from './wall.js';
import { GUESS_MODAL, guessModal, guessPayload, nextRound, revealRound, submitGuess } from './guess.js';
import { statsPanelSpec } from './live-stats.js';
import { feedbackStatsPage, readStats, styleVoteSpec } from '../commands/live.js';
import { LINK_MODAL, LINK_OPEN_MODAL, linkModal, linkWithCode, showLinkHint, showMyBuilds, showMySites } from './link.js';
import { logError } from '../logger.js';
import { deferFirst, deferUpdateFirst, failureLine, replyAfter, updateAfter } from './network-reply.js';
// Piece 41: the main panel, the rating after a close, and the staff week.
import { commandsSpec, linksSpec, staffSpec, statusSpec } from './main-panel.js';
import { leaderboardSpec as weekBoardSpec, ratingPayload, ratingSummary, staffOfWeek, takeRating } from './ticket-rating.js';
import { createTicketLog } from './ticket-log.js';
import { answers, savedCount } from './learn.js';
import { applyModal } from '../commands/apply.js';
// Piece 42: the public status card, the saved answers and the transcript index.
import { STATUS_POST_ID, STATUS_REFRESH_ID, statusBoardSpec, statusView } from './public-status.js';
import { CANNED_PICK_ID, cannedAnswer } from './canned.js';
import { averageFirstAnswer, openByStaff, workloadSpec } from './workload.js';
import { HISTORY_PICK_ID, findTranscript, transcriptsOf } from './transcripts.js';

const E = MessageFlags.Ephemeral;

// Returns true when the interaction was handled here.
// v1.27.0: "What can you do?", back, and "My tickets" of /start.
async function handleStartButton(interaction, { lang, id }) {
  if (id === START_TICKETS_ID) {
    const room = ticketRoomOf(interaction.guild, interaction.user?.id);
    return updatePanel(interaction, startTicketsSpec(lang, room), 0);
  }
  return updatePanel(interaction, id === START_HOME_ID ? startSpec(lang) : startWhatSpec(lang), 0);
}

export async function handleUiInteraction(interaction, { store, client = null, manifest = null, live = null }) {
  // Piece 42: a member's own language first, then the server setting.
  const lang = store.languageFor?.(interaction.guildId, interaction.user?.id) ?? store.language(interaction.guildId);
  const failLang = failureLang(interaction, store, lang);
  const id = String(interaction.customId ?? '');

  if (interaction.isButton()) {
    if (id.startsWith('page:')) {
      await handlePageButton(interaction);
      return true;
    }
    if (id.startsWith('picture:')) {
      await switchPicture(interaction, lang, id);
      return true;
    }
    if (id === 'stats:refresh') {
      await refreshStats(interaction, { lang, store, live });
      return true;
    }
    if (id.startsWith('wall:')) {
      await handleWallButton(interaction, { store, lang });
      return true;
    }
    if (id.startsWith('guess:open:')) {
      await interaction.showModal(guessModal(lang, String(id).split(':')[2] ?? interaction.channelId));
      return true;
    }
    if (id.startsWith('guess:reveal:') || id.startsWith('guess:next:')) {
      await guessStep(interaction, { lang, store, id });
      return true;
    }
    if (id === 'feedback:stats') {
      await feedbackStats(interaction, { lang, store });
      return true;
    }
    if (id.startsWith('reset:dry:')) {
      await resetDry(interaction, { lang, manifest, id });
      return true;
    }
    if (id.startsWith('reset:go:')) {
      await resetGo(interaction, { lang, store, id });
      return true;
    }
    if (id.startsWith('poll:')) {
      await pollVote(interaction, { lang, store, id });
      return true;
    }
    if (id === 'support:human') {
      await openHuman(interaction, { lang });
      return true;
    }
    // v1.27.0: the two buttons of the front door that stay inside Discord.
    if (id === START_WHAT_ID || id === START_HOME_ID || id === START_TICKETS_ID) {
      await handleStartButton(interaction, { lang, id });
      return true;
    }
    // v1.20.0: the buttons of the room check card, in its private thread.
    if (id.startsWith(`${REMOVE_ID}:`)) {
      await handleRemove(interaction, { lang });
      return true;
    }
    if (id.startsWith(`${AUDIT_ID}:`)) {
      await handleAudit(interaction, { lang });
      return true;
    }
    // v1.19.0: the small vote row under an answer, and its door to a human.
    // v1.26.0: "Not quite" opens the ticket with the question and the answer.
    if (id.startsWith('vote:')) {
      await handleVote(interaction, { store, lang, openTicket: openAnswerTicket });
      return true;
    }
    // v1.26.0: one button per line in /unanswered, staff only.
    if (id.startsWith('unanswered:ticket:')) {
      await unansweredTicket(interaction, { lang, store, id });
      return true;
    }
    if (id === 'support:assistant') {
      await openAssistantThread(interaction, { lang, store });
      return true;
    }
    if (id.startsWith('assistant:human')) {
      await assistantHuman(interaction, { lang, store, id });
      return true;
    }
    // Piece 41: the six buttons of the one main panel.
    if (id === 'main:status') {
      await mainStatus(interaction, { lang, store });
      return true;
    }
    if (id === 'main:links') {
      await replyPanel(interaction, { ...linksSpec(lang), ephemeral: true });
      return true;
    }
    if (id === 'support:cmds') {
      await replyPanel(interaction, { ...commandsSpec(lang), ephemeral: true });
      return true;
    }
    if (id === 'main:staff' || id === 'staff:refresh') {
      await mainStaff(interaction, { lang, store });
      return true;
    }
    if (id === 'staff:board') {
      await staffBoard(interaction, { lang });
      return true;
    }
    // Piece 42: the workload of the team, in one card.
    if (id === 'staff:workload') {
      await staffWorkload(interaction, { lang, store });
      return true;
    }
    // Piece 41: the third path of a new member ends at the team form.
    if (id === 'join:staff') {
      await interaction.showModal(applyModal(lang));
      return true;
    }
    // Piece 41: one tap, 1 to 5, right under the closed ticket.
    if (id.startsWith('rate:')) {
      await mainRating(interaction, { lang, store, id });
      return true;
    }
    // Piece 42: the public status card, in the channel and in place.
    if (id === STATUS_REFRESH_ID) {
      const view = statusView({ client: interaction.client, store, guildId: interaction.guildId, live, items: createTicketLog().all() });
      await interaction
        .update(buildPanelPayload(statusBoardSpec(lang, view), 0, null))
        .catch((error) => logError('status refresh', error));
      return true;
    }
    if (id === STATUS_POST_ID) {
      await postStatusCard(interaction, { lang, store, live });
      return true;
    }
    if (id === 'support:done') {
      await replyPanel(interaction, {
        lang,
        image: 'support',
        ephemeral: true,
        pages: [page({ title: t(lang, 'support.title'), intro: t(lang, 'support.responseTime'), sections: [] })],
      });
      return true;
    }
    if (id.startsWith('profile:')) {
      await profileButton(interaction, { lang, store, id });
      return true;
    }
    // v1.11.0: the account of the member. The same flow as /link.
    if (id === 'link:start') {
      await showLinkHint(interaction, { lang });
      return true;
    }
    if (id === LINK_OPEN_MODAL) {
      await interaction.showModal(linkModal(lang));
      return true;
    }
    if (id === 'link:sites') {
      await showMySites(interaction, { lang, store });
      return true;
    }
    if (id === 'link:builds') {
      await showMyBuilds(interaction, { lang, store });
      return true;
    }
    if (id.startsWith('roadmap:vote:')) {
      await voteRoadmap(interaction, { lang, store, id });
      return true;
    }
    if (id.startsWith('roadmap:more:')) {
      await roadmapMore(interaction, { lang, page: Number(id.split(':')[2]) || 1 });
      return true;
    }
    if (id.startsWith('suggest:')) {
      await suggestButton(interaction, { lang, store, id });
      return true;
    }
    if (id.startsWith('fix:')) {
      await showFix(interaction, lang, id);
      return true;
    }
    if (id === 'setup:fix') {
      await fixSetup(interaction, { lang, store });
      return true;
    }
    if (id === TICKET_CLOSE_ID) {
      // v1.28.0: one short reason from a select list, then the close.
      await interaction
        .reply({
          embeds: [card({ lang, title: t(lang, 'ticketClose.pick') })],
          components: [reasonSelect(lang, interaction.channelId)],
          flags: E,
        })
        .catch(() => {});
      return true;
    }
    // v1.28.0: save a staff reply as an answer, as an FAQ, or drop it.
    if (id.startsWith('learn:')) {
      await handleLearnPress(interaction, { lang });
      return true;
    }
    // v1.28.0: the list, the page arrows and the remove confirm of /answers.
    if (id.startsWith('ans:')) {
      await handleAnswersPress(interaction, { lang });
      return true;
    }
    if (id.startsWith('apply:accept:') || id.startsWith('apply:decline:')) {
      await applicationAnswer(interaction, { lang, store, id });
      return true;
    }
    if (id.startsWith('giveaway:enter:')) {
      await giveawayEntry(interaction, { lang, store, id });
      return true;
    }
    if (id.startsWith('giveaway:end:')) {
      await giveawayButton(interaction, { lang, store, id, action: 'end' });
      return true;
    }
    if (id.startsWith('giveaway:reroll:')) {
      await giveawayButton(interaction, { lang, store, id, action: 'reroll' });
      return true;
    }
    if (id === 'welcome:test') {
      await welcomeTest(interaction, { lang });
      return true;
    }
    if (id.startsWith('announce:post:')) {
      await postAnnouncement(interaction, { lang, store });
      return true;
    }
    if (id.startsWith('announce:cancel:')) {
      await cancelAnnouncement(interaction, { lang });
      return true;
    }
    if (id.startsWith('confirm:') || id.startsWith('cancel:')) {
      await replyPanel(interaction, failureSpec(failLang, 'expired'));
      return true;
    }
    return false;
  }

  if (interaction.isStringSelectMenu()) {
    if (id === 'support:cat') {
      await openSupportFlow(interaction, { lang, store, category: interaction.values[0] ?? 'other' });
      return true;
    }
    if (id === 'support:q') {
      await answerQuestion(interaction, { lang, store, value: interaction.values[0] ?? '1' });
      return true;
    }
    if (id === 'theme:pick') {
      const spec = themeSpec(lang, designByKey(interaction.values[0]) ?? DESIGNS[0]);
      await interaction.update(buildPanelPayload(spec, 0, null));
      return true;
    }
    if (id === 'faq:pick') {
      await interaction.update(buildPanelPayload(faqSpec(lang, interaction.values[0] ?? '1'), 0, null));
      return true;
    }
    if (id === HELP_SELECT_ID) {
      const guildLang = store.language?.(interaction.guildId) ?? lang;
      await handleHelpSelect(interaction, { lang, guildLang });
      return true;
    }
    if (id === 'help:group') {
      await interaction.update(helpPayload(lang, interaction.values[0] ?? 'start', { staff: isStaff(interaction.member) }));
      return true;
    }
    // Piece 41: the command list of the main panel, and the member language.
    if (id === 'main:group') {
      await interaction
        .update(buildPanelPayload(commandsSpec(lang, interaction.values[0] ?? 'start'), 0, null))
        .catch((error) => logError('command list', error));
      return true;
    }
    if (id === 'main:lang') {
      await mainLanguage(interaction, { store });
      return true;
    }
    // Piece 42: the saved answer, posted in this room as the bot.
    if (id === CANNED_PICK_ID) {
      await cannedPost(interaction, { lang });
      return true;
    }
    // Piece 42: one transcript file, in private.
    if (id.startsWith(`${HISTORY_PICK_ID}:`)) {
      await transcriptSend(interaction, { lang });
      return true;
    }
    if (id === 'roles:toggle') {
      const result = await toggleForPanel(interaction, { lang, key: interaction.values[0] });
      if (!result.ok) {
        await updateAfter(interaction, {
          embeds: [errorCard(lang, failureLine(lang, t(lang, 'roles.failed'), 'retry'))],
        });
      }
      return true;
    }
    if (id === 'welcome:variant') {
      const avatar = interaction.user.displayAvatarURL?.({ size: 128 }) ?? undefined;
      await interaction.update(buildPanelPayload(welcomeVariantSpec(lang, interaction.values[0], avatar), 0, null));
      return true;
    }
    if (id === 'welcome:pick') {
      await interaction.reply({ ...welcomeAnswer(lang, interaction.values[0]), flags: E });
      return true;
    }
    if (id === 'help:pick') {
      await interaction.reply({ ...helpAnswer(lang, interaction.values[0]), flags: E });
      return true;
    }
    if (id === 'feedback:stars') {
      await feedbackStars(interaction, { lang, store });
      return true;
    }
    if (id === 'style:pick') {
      const value = String(interaction.values?.[0] ?? '');
      store.addVote(interaction.guildId, `style:${value}`, interaction.user.id, 'up');
      await interaction
        .update(buildPanelPayload(styleVoteSpec(lang, store, interaction.guildId), 0, null))
        .catch((error) => logError('style vote', error));
      return true;
    }
  }

  // v1.28.0: the close reason of a ticket, chosen from the list.
  if (interaction.isStringSelectMenu?.() && id.startsWith(`${TICKET_REASON_SELECT}:`)) {
    await closeWithReasonKey(interaction, { lang, store });
    return true;
  }

  if (interaction.isModalSubmit?.()) {
    if (id === LINK_MODAL) {
      // The code is read once, sent once, and never kept.
      await linkWithCode(interaction, { lang, store, code: interaction.fields.getTextInputValue('code') });
      return true;
    }
    if (id.startsWith(`${TICKET_REASON_MODAL}:`)) {
      await closeWithReason(interaction, { lang, store });
      return true;
    }
    if (id === 'apply:modal') {
      await applySubmit(interaction, { lang, store });
      return true;
    }
    if (id.startsWith(`${RESET_WORD_MODAL}:`)) {
      await resetConfirm(interaction, { lang, store, manifest, id });
      return true;
    }
    if (id.startsWith(`${GUESS_MODAL}:`)) {
      await guessAnswer(interaction, { lang, store, id });
      return true;
    }
  }
  return false;
}

// --------------------------------------------------------------- v1.9.0 live

async function refreshStats(interaction, { lang, store, live }) {
  await deferUpdateFirst(interaction);
  let view;
  try {
    view = await readStats(live, store, interaction.guildId, { force: true });
  } catch (error) {
    logError('stats refresh', error);
    view = { status: 'error', data: null, at: null, reason: 'error' };
  }
  await updateAfter(
    interaction,
    buildPanelPayload(statsPanelSpec(lang, view, { store, guildId: interaction.guildId }), 0, null),
  ).catch((error) => logError('stats refresh', error));
}

async function guessStep(interaction, { lang, store, id }) {
  const [, action, channelId] = String(id).split(':');
  const state = store.guess(interaction.guildId, channelId);
  if (!state) {
    await interaction.reply({ embeds: [errorCard(lang, t(lang, 'guess.missing'))], flags: E });
    return;
  }
  if (String(state.starter) !== interaction.user.id && !isStaff(interaction.member)) {
    await interaction.reply({ embeds: [errorCard(lang, t(lang, 'guess.starterOnly'))], flags: E });
    return;
  }
  if (action === 'reveal') revealRound(state);
  else if (!nextRound(state)) {
    await interaction.reply({ embeds: [errorCard(lang, t(lang, 'guess.final'))], flags: E });
    return;
  }
  store.setGuess(interaction.guildId, channelId, state);
  await interaction.update(guessPayload(lang, state)).catch((error) => logError('guess step', error));
}

async function guessAnswer(interaction, { lang, store, id }) {
  const channelId = String(id).split(':')[2] ?? interaction.channelId;
  const state = store.guess(interaction.guildId, channelId);
  if (!state) {
    await interaction.reply({ embeds: [errorCard(lang, t(lang, 'guess.missing'))], flags: E });
    return;
  }
  const result = submitGuess(state, interaction.user.id, interaction.fields.getTextInputValue('score'));
  if (!result.ok) {
    await interaction.reply({ embeds: [errorCard(lang, t(lang, `guess.reason.${result.reason}`))], flags: E });
    return;
  }
  store.setGuess(interaction.guildId, channelId, state);
  await interaction.message?.edit(guessPayload(lang, state)).catch((error) => logError('guess answer', error));
  await interaction.reply({ embeds: [okCard(lang, t(lang, 'guess.saved', { guess: result.guess }))], flags: E });
}

async function feedbackStats(interaction, { lang, store }) {
  if (!isStaff(interaction.member)) {
    await interaction.reply({ embeds: [errorCard(lang, t(lang, 'feedbackStats.notStaff'))], flags: E });
    return;
  }
  const payload = buildPanelPayload({ lang, pages: [feedbackStatsPage(lang, store, interaction.guildId)] }, 0, null);
  await interaction.reply({ ...payload, flags: PANEL_FLAGS | E });
}

// -------------------------------------------------------------- v1.8.0 small pictures

async function switchPicture(interaction, lang, id) {
  const payload = togglePicture(String(id).split(':')[1]);
  if (!payload) {
    await replyPanel(interaction, failureSpec(failureLang(interaction, null, lang), 'expired')).catch(() => {});
    return;
  }
  await interaction.update(payload).catch((error) => logError('picture toggle', error));
}

// ------------------------------------------------------------------ v1.8.0 reset

function resetNoticePanel(lang, text) {
  return { ...buildPanelPayload(resetNoticeSpec(lang, text), 0, null), flags: PANEL_FLAGS | E };
}

async function resetDry(interaction, { lang, manifest, id }) {
  if (!mayReset(interaction)) return interaction.reply(resetNoticePanel(lang, t(lang, 'reset.notOwner')));
  const entry = getPage(String(id).split(':')[2]);
  if (!entry || entry.kind !== 'reset') return interaction.reply(resetNoticePanel(lang, t(lang, 'common.expired')));
  // The same plan, without buttons and without a single change.
  const plan = entry.data?.plan ?? buildResetPlan(interaction.guild, manifest, interaction.guildId);
  return interaction.reply({ ...buildPanelPayload(resetPlanSpec(lang, plan, null), 0, null), flags: PANEL_FLAGS | E });
}

async function resetGo(interaction, { lang, store, id }) {
  if (!mayReset(interaction)) return interaction.reply(resetNoticePanel(lang, t(lang, 'reset.notOwner')));
  const throttle = resetThrottle(store, interaction.guildId);
  if (throttle.blocked) {
    return interaction.reply(resetNoticePanel(lang, t(lang, 'reset.throttled', { minutes: throttle.minutes })));
  }
  const entry = getPage(String(id).split(':')[2]);
  if (!entry || entry.kind !== 'reset') return interaction.reply(resetNoticePanel(lang, t(lang, 'common.expired')));
  if (entry.userId && entry.userId !== interaction.user.id) {
    return interaction.reply(resetNoticePanel(lang, t(lang, 'common.notYours')));
  }
  store.setResetPending(interaction.guildId, { by: interaction.user.id, at: Date.now() });
  return interaction.showModal(resetWordModal(lang, interaction.guildId));
}

async function resetConfirm(interaction, { lang, store, manifest, id }) {
  const guildId = String(id).split(':')[2] ?? interaction.guildId;
  if (!mayReset(interaction)) return interaction.reply(resetNoticePanel(lang, t(lang, 'reset.notOwner')));

  const pending = store.resetPending(guildId);
  if (!pending || String(pending.by) !== String(interaction.user.id)) {
    return interaction.reply(resetNoticePanel(lang, t(lang, 'reset.expired')));
  }

  const word = interaction.fields?.getTextInputValue?.('word') ?? '';
  if (!isConfirmWord(word)) {
    return interaction.reply(resetNoticePanel(lang, t(lang, 'reset.wrongWord')));
  }

  await interaction.deferReply({ flags: E });
  const result = await performReset(interaction.guild, {
    store,
    manifest,
    lang,
    botUserId: interaction.client?.user?.id ?? '',
  });
  store.clearResetPending(guildId);
  return interaction.editReply(buildPanelPayload(resetReportSpec(lang, result), 0, null));
}

// -------------------------------------------------------------- v1.8.0 poll and feedback

async function pollVote(interaction, { lang, store, id }) {
  const [, rawId, rawIndex] = String(id).split(':');
  const poll = store.pollVote(interaction.guildId, rawId, rawIndex, interaction.user.id);
  if (!poll) {
    return interaction.reply({ embeds: [errorCard(lang, t(lang, 'poll.closed'))], flags: E });
  }
  await interaction.update(buildPanelPayload(pollSpec(lang, poll), 0, null)).catch((error) => logError('poll update', error));
  return interaction
    .followUp({ embeds: [okCard(lang, t(lang, 'poll.voted', { option: poll.options[Number(rawIndex)]?.text ?? '' }))], flags: E })
    .catch(() => {});
}

async function feedbackStars(interaction, { lang, store }) {
  const stars = Math.max(1, Math.min(5, Number(interaction.values?.[0] ?? 0)));
  const saved = store.addFeedback(interaction.guildId, { stars, by: interaction.user.id, name: interaction.user.username });
  const stats = store.feedbackCount(interaction.guildId);

  await logAction(
    interaction.guild,
    {
      tone: 'quiet',
      title: t(lang, 'feedback.logTitle'),
      fields: [
        { name: t(lang, 'feedback.fieldStars'), value: `${'\u2605'.repeat(saved.stars)}${'\u2606'.repeat(5 - saved.stars)} ${saved.stars}/5` },
        { name: t(lang, 'log.moderator'), value: `${interaction.user} (${interaction.user.id})` },
        { name: t(lang, 'feedback.fieldAverage'), value: `${stats.average?.toFixed(1) ?? '0'} / 5 (${stats.count})` },
      ],
    },
    lang,
  );

  const spec = {
    lang,
    image: 'support',
    picture: 'small',
    pages: [
      page({
        title: t(lang, 'feedback.title'),
        intro: t(lang, 'feedback.thanks', { stars }),
        sections: [
          section(t(lang, 'feedback.fieldAverage'), `${stats.average?.toFixed(1) ?? '0'} / 5 ${bar(Math.round(stats.average ?? 0), 5, 5)}`),
        ],
      }),
    ],
  };
  await interaction.update(buildPanelPayload(spec, 0, null)).catch((error) => logError('feedback update', error));
}

// ------------------------------------------------------------- v1.7.0 handover

// The assistant hands a conversation to a person: a ticket like /support, with
// the whole thread pasted in as a text file.
async function assistantHuman(interaction, { lang, store, id }) {
  const target = String(id).split(':')[2] ?? '';
  await deferFirst(interaction, { ephemeral: true });
  let transcript = '';
  let picture = null;

  if (/^\d{6,}$/.test(target)) {
    const channel =
      interaction.channel?.id === target
        ? interaction.channel
        : await interaction.guild?.channels?.fetch?.(target).catch(() => null);
    if (channel?.messages?.fetch) transcript = (await buildTranscript(channel)).text;
  } else if (target) {
    const data = getPage(target)?.data ?? {};
    transcript = data.transcript ?? '';
    // v1.23.0: the picture rides along to the ticket, and nowhere else.
    picture = data.picture ?? null;
  }

  if (!transcript && interaction.channel?.messages?.fetch) {
    transcript = (await buildTranscript(interaction.channel)).text;
  }
  if (!transcript) {
    transcript = `Conversation with the Uplift assistant\ntaken: ${new Date().toISOString()}\n`;
  }

  const sent = await openTicket(interaction, { lang, store, transcript, picture });
  store?.assistantHandover?.(interaction.guildId);
  return sent;
}

// ----------------------------------------------------------- v1.26.0 unanswered

async function unansweredTicket(interaction, { lang, store, id }) {
  const failLang = failureLang(interaction, store, lang);
  if (!isStaff(interaction.member)) {
    return interaction.reply({ embeds: [errorCard(lang, t(lang, 'common.needPerm', { perm: permName('ManageMessages', lang) }))], flags: E });
  }
  const answerId = String(id).split(':')[2] ?? '';
  const entry = store.answerEntry?.(interaction.guildId, answerId) ?? null;
  if (!entry) {
    await replyPanel(interaction, failureSpec(failLang, 'expired'));
    return;
  }
  await deferFirst(interaction, { ephemeral: true });
  const owner = await interaction.guild?.members?.fetch?.(entry.userId).catch(() => null);
  if (!owner) {
    return replyAfter(interaction, {
      embeds: [errorCard(lang, failureLine(lang, t(lang, 'common.memberNotFound'), 'command'))],
      flags: E,
    });
  }
  return openAnswerTicket(interaction, { lang, store, answerId, owner });
}

// ------------------------------------------------------------- v1.6.0 handlers

async function applySubmit(interaction, { lang, store }) {
  if (!store.allow(interaction.guildId, `apply:submit:${interaction.user.id}`, 20_000)) {
    return replyPanel(interaction, {
      lang,
      image: 'profile',
      ephemeral: true,
      pages: [page({ title: t(lang, 'apply.title'), intro: t(lang, 'apply.slowDown'), sections: [] })],
    });
  }

  const form = {
    name: interaction.fields.getTextInputValue('name'),
    experience: interaction.fields.getTextInputValue('experience'),
    why: interaction.fields.getTextInputValue('why'),
    link: interaction.fields.getTextInputValue('link') ?? '',
  };
  await deferFirst(interaction, { ephemeral: true });
  let result;
  try {
    result = await submitApplication(interaction.guild, store, lang, { user: interaction.user, form });
  } catch (error) {
    logError('apply submit', error);
    result = { ok: false, reason: 'post' };
  }

  const intro = result.ok
    ? t(lang, 'apply.sent')
    : failureLine(
        lang,
        t(lang, result.reason === 'waiting' ? 'apply.waiting' : `apply.${result.reason ?? 'post'}`, {
          hours: result.leftMs ? Math.ceil(result.leftMs / 3_600_000) : 24,
        }),
        result.reason === 'noChannel' ? 'setup' : 'retry',
      );
  return replyPanel(interaction, {
    lang,
    image: 'profile',
    ephemeral: true,
    pages: [page({ title: t(lang, 'apply.title'), intro, sections: [] })],
  });
}

async function applicationAnswer(interaction, { lang, store, id }) {
  const failLang = failureLang(interaction, store, lang);
  const [prefix, choice, rawId] = String(id).split(':');
  if (!isStaff(interaction.member)) {
    return interaction.reply({ embeds: [errorCard(lang, t(lang, 'common.needPerm', { perm: permName('ManageMessages', lang) }))], flags: E });
  }
  await deferFirst(interaction, { ephemeral: true });
  let result;
  try {
    result = await decideApplication(interaction.client, store, lang, {
      guildId: interaction.guildId,
      id: rawId,
      choice,
      moderator: interaction.user,
      message: interaction.message,
    });
  } catch (error) {
    logError('application answer', error);
    result = { ok: false, reason: 'failed' };
  }
  if (!result.ok) {
    return replyPanel(interaction, failureSpec(failLang, 'expired'));
  }
  return replyAfter(interaction, {
    embeds: [
      okCard(
        lang,
        t(lang, 'apply.title'),
        `${t(lang, `apply.status.${result.record.status}`)} · ${result.dm ? t(lang, 'apply.sent') : t(lang, 'common.somethingWrong')}`,
      ),
    ],
    flags: E,
  });
}

async function giveawayEntry(interaction, { lang, store, id }) {
  const rawId = String(id).split(':')[2];
  const record = store.giveaway(interaction.guildId, rawId);
  if (!record) {
    return interaction.reply({ embeds: [errorCard(lang, t(lang, 'giveaway.fail.missing'))], flags: E });
  }
  if (record.ended) {
    return interaction.reply({ embeds: [errorCard(lang, t(lang, 'giveaway.endedIntro'))], flags: E });
  }
  if (!store.allow(interaction.guildId, `giveaway:entry:${rawId}:${interaction.user.id}`, 5_000)) {
    return interaction.reply({ embeds: [okCard(lang, t(lang, 'giveaway.title', { prize: record.prize }), t(lang, 'giveaway.already'))], flags: E });
  }

  const already = record.entries.includes(interaction.user.id);
  const fresh = store.giveawayEntry(interaction.guildId, rawId, interaction.user.id) ?? record;
  await interaction.message
    ?.edit(buildPanelPayload(giveawaySpec(lang, fresh), 0, null))
    .catch((error) => logError('giveaway count', error));
  return interaction.reply({
    embeds: [
      okCard(
        lang,
        t(lang, 'giveaway.title', { prize: record.prize }),
        already ? t(lang, 'giveaway.already') : t(lang, 'giveaway.entered'),
      ),
    ],
    flags: E,
  });
}

async function giveawayButton(interaction, { lang, store, id, action }) {
  if (!isStaff(interaction.member)) {
    return interaction.reply({ embeds: [errorCard(lang, t(lang, 'common.needPerm', { perm: permName('ManageMessages', lang) }))], flags: E });
  }
  await deferFirst(interaction, { ephemeral: true });
  const rawId = String(id).split(':')[2];
  const record = store.giveaway(interaction.guildId, rawId);
  let result;
  try {
    result = await endGiveaway(interaction.client, store, lang, record, { reroll: action === 'reroll' });
  } catch (error) {
    logError('giveaway button', error);
    result = { ok: false, reason: 'failed' };
  }
  const intro = result.ok
    ? t(lang, action === 'reroll' ? 'giveaway.rerolled' : 'giveaway.endedOk', { user: `<@${result.winnerId}>` })
    : failureLine(lang, t(lang, `giveaway.fail.${result.reason ?? 'failed'}`), 'retry');
  return replyAfter(interaction, {
    embeds: [okCard(lang, t(lang, action === 'reroll' ? 'giveaway.rerollTitle' : 'giveaway.endedTitle'), intro)],
    flags: E,
  });
}

async function welcomeTest(interaction, { lang }) {
  const payload = buildPanelPayload(welcomeVariantSpec(lang, 'new'), 0, null);
  await deferFirst(interaction, { ephemeral: true });
  try {
    await interaction.user.send(payload);
  } catch {
    return replyAfter(interaction, {
      embeds: [errorCard(lang, failureLine(lang, t(lang, 'welcomeVariants.testFail'), 'retry'))],
      flags: E,
    });
  }
  return replyAfter(interaction, {
    embeds: [okCard(lang, t(lang, 'welcomePreview.title'), t(lang, 'welcomeVariants.testSent'))],
    flags: E,
  });
}

// Refresh, compare and the rank: all from the profile panel.
async function profileButton(interaction, { lang, store, id }) {
  const [, action, rawId] = id.split(':');
  const guild = interaction.guild;

  if (action === 'board') {
    const entries = topLevels(store, guild.id, 100);
    const place = rankOf(store, guild.id, interaction.user.id);
    const nameOf = (userId) => guild.members?.cache?.get?.(userId)?.displayName ?? `member ${String(userId).slice(-4)}`;
    await replyPanel(
      interaction,
      leaderboardSpec(lang, { entries, nameOf, myPlace: place.place, myTotal: Math.max(place.total, 1), myId: interaction.user.id }),
    );
    return;
  }

  const targetId = rawId || interaction.user.id;

  if (action === 'rank') {
    const place = rankOf(store, guild.id, interaction.user.id);
    const info = levelInfo(store.level(guild.id, interaction.user.id).xp);
    await replyPanel(interaction, {
      lang,
      image: 'profile',
      ephemeral: true,
      pages: [
        page({
          title: t(lang, 'profile.myRank'),
          intro: t(lang, 'profile.pageLine', { place: place.place, total: Math.max(place.total, 1) }),
          sections: [
            section(t(lang, 'profile.level'), `L${info.level} ${t(lang, 'profile.xp')} ${info.xp}`),
            section(t(lang, 'profile.rank'), `#${place.place} / ${Math.max(place.total, 1)}`),
          ],
        }),
      ],
    });
    return;
  }

  const inPlace = action !== 'compare';
  if (inPlace) await deferUpdateFirst(interaction);
  else await deferFirst(interaction, { ephemeral: true });
  const member = await guild.members.fetch(targetId).catch(() => null);
  if (!member) {
    const payload = { embeds: [errorCard(lang, failureLine(lang, t(lang, 'common.memberNotFound'), 'command'))] };
    if (inPlace) await updateAfter(interaction, payload);
    else await replyAfter(interaction, { ...payload, flags: E });
    return;
  }

  if (action === 'compare') {
    const mine = store.level(guild.id, interaction.user.id).xp;
    const theirs = store.level(guild.id, member.id).xp;
    const myInfo = levelInfo(mine);
    const theirInfo = levelInfo(theirs);
    const myPlace = rankOf(store, guild.id, interaction.user.id);
    const theirPlace = rankOf(store, guild.id, member.id);
    await replyPanel(interaction, {
      lang,
      image: 'profile',
      ephemeral: true,
      pages: [
        page({
          title: t(lang, 'profile.compare'),
          intro: t(lang, 'profile.intro'),
          sections: [
            section(`${interaction.user.username}`, `L${myInfo.level} ${t(lang, 'profile.xp')} ${mine} ${t(lang, 'profile.rank')} #${myPlace.place}`),
            section(`${member.user.username}`, `L${theirInfo.level} ${t(lang, 'profile.xp')} ${theirs} ${t(lang, 'profile.rank')} #${theirPlace.place}`),
          ],
        }),
      ],
    });
    return;
  }

  const place = rankOf(store, guild.id, member.id);
  const spec = profileSpec(lang, {
    member,
    xp: store.level(guild.id, member.id).xp,
    place: place.place,
    total: Math.max(place.total, 1),
    topCommands: [],
    guildCreated: guild.createdTimestamp,
    targetId: member.id,
    linked: store.isLinked(guild.id, member.id),
  });
  await updateAfter(interaction, buildPanelPayload(spec, 0, null));
}

async function roadmapMore(interaction, { lang, page }) {
  await deferUpdateFirst(interaction);
  let live;
  try {
    live = await currentRoadmap({
      dataDir: config.dataDir,
      token: config.githubToken,
      owner: config.roadmapOwner,
      repo: config.roadmapRepo,
    });
  } catch (error) {
    logError('roadmap more', error);
    live = { cache: null, failed: true };
  }
  const spec = roadmapSpec(lang, null, interaction.guildId, live.cache, { page, failed: live.failed });
  await updateAfter(interaction, buildPanelPayload(spec, 0, null));
}

async function voteRoadmap(interaction, { lang, store, id }) {
  const key = String(id).split(':')[2];
  store.addVote(interaction.guildId, `roadmap:${key}`, interaction.user.id, 'up');
  const spec = roadmapSpec(lang, store, interaction.guildId);
  await interaction.update(buildPanelPayload(spec, 0, null));
}

async function suggestButton(interaction, { lang, store, id }) {
  const failLang = failureLang(interaction, store, lang);
  const [, rawId, action] = id.split(':');
  if (action === 'thread') {
    await interaction.reply({ embeds: [okCard(lang, t(lang, 'suggest.title'), t(lang, 'suggest.thread'))], flags: E });
    return;
  }
  const idea = store.ideas(interaction.guildId).find((entry) => String(entry.id) === String(rawId));
  if (!idea) {
    await replyPanel(interaction, failureSpec(failLang, 'expired'));
    return;
  }
  store.addVote(interaction.guildId, `suggest:${rawId}`, interaction.user.id, action === 'down' ? 'down' : 'up');
  const spec = suggestSpec(lang, {
    id: rawId,
    text: idea.text,
    userLabel: `<@${idea.by}>`,
    store,
    guildId: interaction.guildId,
  });
  await interaction.update(buildPanelPayload(spec, 0, null));
}

// ------------------------------------------------------ piece 41 main panel

function namesOf(guild) {
  const names = {};
  for (const member of guild?.members?.cache?.values?.() ?? []) names[member.id] = member.displayName;
  return names;
}

function staffView(store, guild, lang) {
  const tickets = store.tickets(guild.id);
  const rooms = store.ticketRoomList(guild.id) ?? {};
  const list = Object.values(rooms).filter(Boolean);
  const board = staffOfWeek(createTicketLog().all(), { names: namesOf(guild) });
  const top = board[0];
  return {
    open: list.length,
    waiting: list.filter((room) => !room.answered).length,
    avgFirstMs: tickets.answers > 0 ? tickets.answerMs / tickets.answers : 0,
    rating: ratingSummary(store.ticketRatings(guild.id)),
    saved: savedCount(),
    boardLine: top
      ? t(lang, 'main.boardLine', { place: 1, name: top.name, closed: top.closed, claimed: top.claimed })
      : '',
  };
}

async function mainStatus(interaction, { lang, store }) {
  const info = {
    uptimeMs: interaction.client?.uptime ?? 0,
    pingMs: interaction.client?.ws?.ping ?? 0,
    version: VERSION,
    ticketsOpen: Object.keys(store.ticketRoomList(interaction.guildId) ?? {}).length,
  };
  await replyPanel(interaction, { ...statusSpec(lang, info), ephemeral: true });
}

async function mainStaff(interaction, { lang, store }) {
  if (!isStaff(interaction.member)) {
    await interaction.reply({ embeds: [errorCard(lang, t(lang, 'main.staffOnly'))], flags: E });
    return;
  }
  const view = staffView(store, interaction.guild, lang);
  await replyPanel(interaction, { ...staffSpec(lang, view), ephemeral: true });
}

async function staffBoard(interaction, { lang }) {
  if (!isStaff(interaction.member)) {
    await interaction.reply({ embeds: [errorCard(lang, t(lang, 'main.staffOnly'))], flags: E });
    return;
  }
  const rows = staffOfWeek(createTicketLog().all(), { names: namesOf(interaction.guild) });
  await replyPanel(interaction, { ...weekBoardSpec(lang, rows), ephemeral: true });
}

// Piece 42: open tickets per person and the first reply of the week.
async function staffWorkload(interaction, { lang, store }) {
  if (!isStaff(interaction.member)) {
    await interaction.reply({ embeds: [errorCard(lang, t(lang, 'workload.staffOnly'))], flags: E });
    return;
  }
  const view = openByStaff(createTicketLog().all(), { names: namesOf(interaction.guild) });
  const averageMs = averageFirstAnswer(store.tickets(interaction.guildId).answerWeek ?? []);
  await replyPanel(interaction, { ...workloadSpec(lang, { ...view, averageMs }), ephemeral: true });
}

async function mainRating(interaction, { lang, store, id }) {
  const failLang = failureLang(interaction, store, lang);
  const press = takeRating({ id });
  if (!press.ok) {
    await replyPanel(interaction, failureSpec(failLang, 'expired'));
    return;
  }
  const result = store.addTicketRating(interaction.guildId, {
    ticketId: press.ticketId,
    stars: press.stars,
    by: interaction.user.id,
  });
  if (!result.ok) {
    await interaction.reply({ embeds: [okCard(lang, t(lang, 'rate.title'), t(lang, 'rate.already'))], flags: E });
    return;
  }
  await interaction
    .update(ratingPayload(lang, { ticketId: press.ticketId, stars: press.stars }))
    .catch((error) => logError('ticket rating', error));
}

// Piece 42: posts the status card in the channel everyone reads.
async function postStatusCard(interaction, { lang, store, live }) {
  const failLang = failureLang(interaction, store, lang);
  const view = statusView({ client: interaction.client, store, guildId: interaction.guildId, live, items: createTicketLog().all() });
  const payload = buildPanelPayload(statusBoardSpec(lang, view), 0, null);
  await deferFirst(interaction, { ephemeral: true });
  const sent = await interaction.channel?.send?.(payload).catch(() => null);
  if (!sent) {
    await replyPanel(interaction, failureSpec(failLang, 'permissionPost', { title: t(failLang, 'publicStatus.title') })).catch(() => {});
    return;
  }
  await replyAfter(interaction, {
    embeds: [okCard(lang, t(lang, 'publicStatus.title'), t(lang, 'publicStatus.posted'))],
    flags: E,
  }).catch(() => {});
}

// Piece 42: the menu of saved answers posts one in the room, as the bot.
async function cannedPost(interaction, { lang }) {
  if (!isStaff(interaction.member)) {
    await interaction.reply({ embeds: [errorCard(lang, t(lang, 'canned.staffOnly'))], flags: E }).catch(() => {});
    return;
  }
  const item = cannedAnswer(interaction.values?.[0], answers());
  if (!item) {
    await interaction.reply({ embeds: [errorCard(lang, t(lang, 'canned.notFound'))], flags: E }).catch(() => {});
    return;
  }
  await deferFirst(interaction, { ephemeral: true });
  const sent = await interaction.channel
    ?.send?.({ embeds: [okCard(lang, t(lang, 'canned.title'), String(item.answer).slice(0, 1800))], allowedMentions: { parse: [] } })
    .catch(() => null);
  if (!sent) {
    await replyAfter(interaction, {
      embeds: [errorCard(lang, failureLine(lang, t(lang, 'canned.onlyTicket'), 'channel'))],
      flags: E,
    }).catch(() => {});
    return;
  }
  await replyAfter(interaction, { embeds: [okCard(lang, t(lang, 'canned.posted'))], flags: E }).catch(() => {});
}

// Piece 42: the file itself, in private, for the team only.
async function transcriptSend(interaction, { lang }) {
  if (!isStaff(interaction.member)) {
    await interaction.reply({ embeds: [errorCard(lang, t(lang, 'history.staffOnly'))], flags: E }).catch(() => {});
    return;
  }
  await deferFirst(interaction, { ephemeral: true });
  const memberId = String(interaction.customId ?? '').split(':')[2] ?? '';
  const name = String(interaction.values?.[0] ?? '');
  const entry = transcriptsOf(memberId).find((row) => row.name === name) ?? null;
  const file = findTranscript(name);
  if (!file) {
    await replyAfter(interaction, {
      embeds: [errorCard(lang, failureLine(lang, t(lang, 'history.missing'), 'retry'))],
      flags: E,
    }).catch(() => {});
    return;
  }
  await replyAfter(interaction, {
    embeds: [
      okCard(lang, t(lang, 'history.sent', {
        number: String(entry?.number ?? '-'),
        messages: String(Number(entry?.messages ?? 0)),
      })),
    ],
    files: [{ attachment: Buffer.from(file.text, 'utf8'), name: file.name }],
    flags: E,
  }).catch(() => {});
}

async function mainLanguage(interaction, { store }) {
  const value = normalizeLang(interaction.values?.[0] ?? 'en');
  store.setMemberLanguage(interaction.guildId, interaction.user.id, value);
  await replyPanel(interaction, {
    lang: value,
    image: 'header',
    picture: 'small',
    ephemeral: true,
    pages: [
      page({
        title: t(value, 'main.title'),
        intro: t(value, 'main.languageSet', { lang: langLabel(value) }),
        sections: [],
      }),
    ],
  });
}

async function showFix(interaction, lang, customId) {
  const failLang = failureLang(interaction, null, lang);
  const [, pageId] = customId.split(':');
  const entry = getPage(pageId);
  if (!entry || entry.kind !== 'fix') {
    await replyPanel(interaction, failureSpec(failLang, 'expired'));
    return;
  }
  if (entry.userId && entry.userId !== interaction.user.id) {
    await interaction.reply({ embeds: [errorCard(lang, t(lang, 'common.notYours'))], flags: E });
    return;
  }
  await interaction.reply({ embeds: [fixCard(entry.data.lang ?? lang, entry.data.result)], flags: E });
}

async function fixSetup(interaction, { lang, store }) {
  if (!hasPerm(interaction.member, 'ManageGuild') && !isAdmin(interaction.member)) {
    await interaction.reply({ embeds: [errorCard(lang, t(lang, 'setupCheck.needPerm'))], flags: E });
    return;
  }

  await interaction.deferReply({ flags: E });
  try {
    const summary = await setupGuild(interaction.guild, {
      store,
      botUserId: interaction.client.user.id,
      lang,
    });
    const report = await checkSetup(interaction.guild, { store, lang });
    const created = summary.created.length > 0 ? summary.created.join(', ') : t(lang, 'setupCheck.nothingToFix');
    await interaction.editReply({
      embeds: [
        setupCard(lang, interaction.guild.name, report),
        okCard(lang, t(lang, 'setupCheck.title'), t(lang, 'setupCheck.fixed', { created })),
      ],
      components: [],
    });
  } catch (error) {
    logError('setup fix', error);
    await interaction.editReply({ embeds: [errorCard(lang, t(lang, 'common.somethingWrong'))] });
  }
}

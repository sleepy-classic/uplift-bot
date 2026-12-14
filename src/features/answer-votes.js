// v1.19.0: the small vote row under an answer.
//
// Two quiet votes ("Yes, it helped" and "Not quite") and one door to a human.
// A member votes once per answer, and the row turns into a short thank-you line.
// The counts live in vote-store.js; a member name never reaches staff.

import { MessageFlags } from 'discord.js';
import { t } from '../i18n.js';
import { S } from '../ui/theme.js';
import { quietButton } from '../ui/components.js';
import { buildPanelPayload, buttonRow, section } from '../ui/panel.js';
import { card } from '../ui/embeds.js';
import { VOTE_NO, VOTE_YES, recordVote, VOTE_HUMAN } from './vote-store.js';

export { META_KEY, recordAnswer, recordVote, voteStats, weekKey } from './vote-store.js';

// ------------------------------------------------------------- the vote row
// v1.26.0: two buttons on every answer. A person comes after "Not quite".
export function voteRow(lang, answerId) {
  return buttonRow(
    quietButton(`vote:${VOTE_YES}:${answerId}`, t(lang, 'assistant.vote.yes')),
    quietButton(`vote:${VOTE_NO}:${answerId}`, t(lang, 'assistant.vote.no')),
  );
}

// The door that opens after "Not quite": one tap, one ticket with the talk.
export function voteTicketRow(lang, answerId) {
  return buttonRow(quietButton(`vote:${VOTE_HUMAN}:${answerId}`, t(lang, 'assistant.vote.human')));
}

// The same answer card, with the vote row under its last page.
export function withVotes(spec, answerId, lang) {
  const row = voteRow(lang, answerId);
  const pages = (spec.pages ?? []).map((entry, index, all) =>
    index === all.length - 1 ? { ...entry, buttons: [...(entry.buttons ?? []), row] } : entry,
  );
  return { ...spec, pages, buttons: spec.buttons ?? [] };
}

// The thank-you line in place of the row.
export function thanksLine(lang, result = {}) {
  if (result.reason === 'twice') return `${S.dot} ${t(lang, 'assistant.vote.already')}`;
  if (result.vote === VOTE_NO) return `${S.dot} ${t(lang, 'assistant.vote.thanksNo')}`;
  return `${S.dot} ${t(lang, 'assistant.vote.thanksYes')}`;
}

// True for the vote row, whatever shape a row has (a builder or plain JSON).
function isVoteRow(row) {
  try {
    return JSON.stringify(row?.toJSON ? row.toJSON() : row).includes('"vote:');
  } catch {
    return false;
  }
}

// The card after a vote: the same pages, the row gone, one short line added.
export function thankSpec(spec, lang, result = {}, { ticket = false, answerId = '' } = {}) {
  const line = thanksLine(lang, result);
  const pages = (spec.pages ?? []).map((entry) => ({
    ...entry,
    buttons: (entry.buttons ?? []).filter((row) => !isVoteRow(row)),
    sections: [...(entry.sections ?? []), section(t(lang, 'assistant.vote.label'), line)],
  }));
  const buttons = (spec.buttons ?? []).filter((row) => !isVoteRow(row));
  // "Not quite" offers a person at once: the question travels with the ticket.
  if (ticket && answerId) {
    if (pages.length > 0) pages[pages.length - 1].buttons = [...(pages[pages.length - 1].buttons ?? []), voteTicketRow(lang, answerId)];
    else buttons.push(voteTicketRow(lang, answerId));
  }
  return { ...spec, pages, buttons };
}

// The card of an answer lives ten minutes in memory, so a vote can rebuild it.
const cards = new Map();
const CARD_MS = 10 * 60 * 1000;

export function rememberAnswer(answerId, spec) {
  cards.set(String(answerId), { spec, at: Date.now() });
  return answerId;
}

export function specOf(answerId) {
  const entry = cards.get(String(answerId));
  if (!entry) return null;
  if (Date.now() - entry.at > CARD_MS) {
    cards.delete(String(answerId));
    return null;
  }
  return entry.spec;
}

export function resetAnswers() {
  cards.clear();
}

// -------------------------------------------------------------- the handler
// A vote updates the card in place. "Get a human" hands over to the ticket flow.
export async function handleVote(interaction, { store = null, lang = 'en', openHuman = null, openTicket = null, now = Date.now() } = {}) {
  const parts = String(interaction.customId ?? '').split(':');
  const kind = parts[1];
  const answerId = parts[2] ?? '';

  if (kind === VOTE_HUMAN) {
    if (openTicket) return openTicket(interaction, { lang, store, answerId });
    if (openHuman) return openHuman(interaction, { lang });
    return undefined;
  }

  const result = recordVote({
    store,
    guildId: interaction.guildId,
    answerId,
    userId: interaction.user?.id,
    vote: kind,
    at: now,
  });
  // The server keeps the line: /unanswered reads the "not quite" answers.
  if (result.ok && result.vote === VOTE_NO) store?.noteNotQuite?.(interaction.guildId, answerId, { at: now });
  const spec = specOf(answerId);
  if (spec) {
    const next = thankSpec(spec, lang, result, { ticket: result.vote === VOTE_NO, answerId });
    rememberAnswer(answerId, next);
    return interaction.update(buildPanelPayload(next, 0, null));
  }
  // v1.30.0: one card, never a plain line.
  return interaction.reply({
    embeds: [card({ lang, title: t(lang, 'rate.title'), fields: [{ name: t(lang, 'common.note'), value: thanksLine(lang, result) }] })],
    flags: MessageFlags.Ephemeral,
  });
}

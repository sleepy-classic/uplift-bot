// The offer under a staff reply in a ticket room (v1.28.0).
// Three buttons: save as an answer, save as FAQ, or never mind. The fact waits
// in memory until one is pressed; nothing is stored without a tap.
import { MessageFlags } from 'discord.js';
import { t } from '../i18n.js';
import { quietButton } from '../ui/components.js';
import { row } from '../ui/components.js';
import { card, errorCard, okCard } from '../ui/embeds.js';
import { logError } from '../logger.js';
import { isStaff } from '../guards.js';
import { dropOffer, offerOf, rememberOffer, saveFact, savedCount } from './learn.js';

export const LEARN_SAVE = 'learn:save';
export const LEARN_FAQ = 'learn:faq';
export const LEARN_NEVER = 'learn:never';

// The three buttons under one staff reply.
export function offerRow(lang, offerId) {
  return row(
    quietButton(`${LEARN_SAVE}:${offerId}`, t(lang, 'learn.save')),
    quietButton(`${LEARN_FAQ}:${offerId}`, t(lang, 'learn.saveFaq')),
    quietButton(`${LEARN_NEVER}:${offerId}`, t(lang, 'learn.never')),
  );
}

// The member's question: the newest message before the staff reply that is not
// from a bot and not from staff.
export function questionFrom(messages, { staffId = null, lang = 'en' } = {}) {
  const list = [...(messages?.values?.() ?? messages ?? [])];
  const candidates = list.filter((message) => {
    if (message?.author?.bot) return false;
    if (staffId && message?.author?.id === staffId) return false;
    return Boolean(String(message?.content ?? '').trim());
  });
  // The newest one wins. A snowflake id grows with time, so the biggest is newest.
  const newest = candidates.reduce((best, message) => {
    if (!best) return message;
    try {
      return BigInt(message.id) > BigInt(best.id) ? message : best;
    } catch {
      return message;
    }
  }, null);
  return newest ? String(newest.content).trim().slice(0, 300) : t(lang, 'learn.noQuestion');
}

// Puts the offer under the reply. A reply without words gets no offer.
export async function offerLearnSave(message, { lang = 'en', staffName = '' } = {}) {
  const answer = String(message.content ?? '').trim();
  if (!answer) return null;
  const collected = await message.channel?.messages?.fetch?.({ limit: 15, before: message.id }).catch(() => null);
  const question = questionFrom(collected, { staffId: message.author?.id, lang });
  const offerId = rememberOffer({
    question,
    answer: answer.slice(0, 900),
    lang,
    staff: staffName || String(message.author?.username ?? ''),
    at: Date.now(),
  });
  try {
    await message.reply({ embeds: [card({ lang, title: t(lang, 'learn.save'), intro: t(lang, 'learn.offer') })], components: [offerRow(lang, offerId)] });
  } catch (error) {
    logError('learn offer', error);
    return null;
  }
  return offerId;
}

// A press of one of the three buttons. Only staff may save; a member is refused.
export async function handleLearnPress(interaction, { lang = 'en' } = {}) {
  const [kind, id] = String(interaction.customId ?? '').split(':').slice(1);
  if (!isStaff(interaction.member)) {
    await interaction.reply({ embeds: [errorCard(lang, t(lang, 'learn.staffOnly'))], flags: MessageFlags.Ephemeral }).catch(() => {});
    return true;
  }
  const fact = offerOf(id);
  if (!fact) {
    await interaction.reply({ embeds: [errorCard(lang, t(lang, 'learn.stale'))], flags: MessageFlags.Ephemeral }).catch(() => {});
    return true;
  }
  if (kind === 'never') {
    dropOffer(id);
    await interaction
      .update({ embeds: [card({ lang, title: t(lang, 'learn.never'), intro: t(lang, 'learn.neverDone') })], components: [] })
      .catch(() => {});
    return true;
  }
  const first = savedCount() === 0;
  const item = saveFact({ ...fact, faq: kind === 'faq' });
  dropOffer(id);
  if (!item) {
    await interaction.update({ embeds: [errorCard(lang, t(lang, 'learn.stale'))], components: [] }).catch(() => {});
    return true;
  }
  const line = t(lang, kind === 'faq' ? 'learn.savedFaq' : 'learn.saved', { question: item.question.slice(0, 120) });
  // The rule is shown once: with the first fact the team saves.
  const rule = first ? `\n${t(lang, 'learn.rule')}` : '';
  await interaction
    .update({ embeds: [okCard(lang, t(lang, kind === 'faq' ? 'learn.saveFaq' : 'learn.save'), `${line}${rule}`)], components: [] })
    .catch(() => {});
  return true;
}

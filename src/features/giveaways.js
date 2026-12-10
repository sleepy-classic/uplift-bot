// Giveaways: one button to enter, one entry per member, a live count, a visible
// end time and a winner picked at random. State lives in the JSON store.

import { t } from '../i18n.js';
import { logError } from '../logger.js';
import { S, formatNumber, mono } from '../ui/theme.js';
import { buildPanelPayload, buttonRow, page, section } from '../ui/panel.js';
import { dangerButton, quietButton } from '../ui/components.js';
import { okCard } from '../ui/embeds.js';

export const ENTRY_WINDOW_MS = 5_000;

// Fisher-Yates is not needed for one pick: a random index is fair enough and easy to test.
export function pickWinner(entries, random = Math.random) {
  const list = (entries ?? []).filter((entry) => entry !== undefined && entry !== null);
  if (list.length === 0) return null;
  const index = Math.min(list.length - 1, Math.max(0, Math.floor(random() * list.length)));
  return String(list[index]);
}

export function giveawaySpec(lang, record, { entries = null } = {}) {
  const count = entries ?? record.entries?.length ?? 0;
  const ended = Boolean(record.ended);
  return {
    lang,
    image: 'banner',
    footer: `${S.dot} ${t(lang, 'giveaway.footer')}`,
    pages: [
      page({
        title: t(lang, 'giveaway.title', { prize: String(record.prize ?? '').slice(0, 80) }),
        intro: ended ? t(lang, 'giveaway.endedIntro') : t(lang, 'giveaway.intro'),
        sections: [
          section(t(lang, 'giveaway.fieldPrize'), String(record.prize ?? '').slice(0, 200)),
          section(t(lang, 'giveaway.fieldEntries'), mono(formatNumber(count))),
          section(
            t(lang, 'giveaway.fieldEnds'),
            ended
              ? t(lang, 'giveaway.winnerLine', { user: record.winnerId ? `<@${record.winnerId}>` : t(lang, 'giveaway.noWinner') })
              : `<t:${Math.floor(Number(record.endsAt ?? 0) / 1000)}:R> ${S.dot} <t:${Math.floor(Number(record.endsAt ?? 0) / 1000)}:f>`,
          ),
          section(t(lang, 'giveaway.fieldHost'), `<@${record.hostId}>`),
        ],
      }),
    ],
    buttons: [
      buttonRow(
        ended ? quietButton(`giveaway:enter:${record.id}`, t(lang, 'giveaway.closed'), true) : quietButton(`giveaway:enter:${record.id}`, t(lang, 'giveaway.enter')),
        quietButton(`giveaway:reroll:${record.id}`, t(lang, 'giveaway.reroll')),
        dangerButton(`giveaway:end:${record.id}`, t(lang, 'giveaway.endNow')),
      ),
    ],
  };
}

export function countOf(record) {
  return record?.entries?.length ?? 0;
}

// Ends it once: picks the winner, edits the card, DMs the winner, logs a line.
export async function endGiveaway(client, store, lang, record, { reroll = false } = {}) {
  if (!record) return { ok: false, reason: 'missing' };
  const guild = client.guilds.cache.get(record.guildId) ?? (await client.guilds.fetch(record.guildId).catch(() => null));
  if (!guild) return { ok: false, reason: 'noGuild' };

  const winnerId = pickWinner(record.entries ?? []);
  if (!winnerId) {
    if (!reroll) store.giveawayEnd(record.guildId, record.id, { winnerId: null });
    return { ok: false, reason: 'noEntries' };
  }

  if (!reroll) store.giveawayEnd(record.guildId, record.id, { winnerId });
  else {
    record.winnerId = winnerId;
    record.endedAt = Date.now();
    store.save();
  }

  const channel = guild.channels.cache.get(record.channelId) ?? (await guild.channels.fetch(record.channelId).catch(() => null));
  if (channel?.messages && record.messageId) {
    const message = await channel.messages.fetch(record.messageId).catch(() => null);
    if (message) await message.edit(buildPanelPayload(giveawaySpec(lang, record), 0, null)).catch(() => {});
  }

  const member = await guild.members.fetch(winnerId).catch(() => null);
  let dm = true;
  try {
    if (!member) throw new Error('member gone');
    await member.send({
      embeds: [okCard(lang, t(lang, 'giveaway.title', { prize: record.prize }), t(lang, 'giveaway.dmWinner', { guild: guild.name }))],
    });
  } catch (error) {
    dm = false;
    logError('giveaway dm', error);
  }

  if (channel?.send) {
    await channel
      .send({
        embeds: [okCard(lang, t(lang, 'giveaway.title', { prize: record.prize }), t(lang, 'giveaway.winnerCard', { user: `<@${winnerId}>` }))],
        allowedMentions: { parse: [] },
      })
      .catch(() => {});
  }

  return { ok: true, winnerId, dm };
}

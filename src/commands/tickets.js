// /ticket-stats (staff): open rooms, closed today, closed this week and the
// average time to the first staff answer. v1.13.0: page two is the last ten
// tickets and the count per category, read only.

import { ChannelType, MessageFlags } from 'discord.js';
import { t } from '../i18n.js';
import { isStaff } from '../guards.js';
import { isTicketChannel } from '../features/tickets.js';
import { recentSpec, ticketLog } from '../features/ticket-flow.js';
// Piece 42: the transcript index of one member, with the files.
import { byNumber, findTranscript, historySpec, latestTranscripts, transcriptsOf } from '../features/transcripts.js';
import { S, formatDuration, formatNumber, mono } from '../ui/theme.js';
import { replyPanel, page, section } from '../ui/panel.js';
import { card as textCard, sendCard } from '../ui/card.js';

const E = MessageFlags.Ephemeral;

export function openTicketChannels(guild) {
  return [...(guild?.channels?.cache?.values?.() ?? [])].filter(
    (channel) => channel.type === ChannelType.GuildText && isTicketChannel(channel),
  );
}

export function statsOf(store, guildId, guild) {
  const entry = store.tickets(guildId);
  const open = openTicketChannels(guild);
  const week = (entry.closedWeek ?? []).filter((at) => Date.now() - Number(at) < 7 * 86_400_000);
  return {
    open: open.length,
    closedToday: Number(entry.closedToday ?? 0),
    closedWeek: week.length,
    closedAll: Number(entry.closed ?? 0),
    averageMs: Number(entry.answers ?? 0) > 0 ? Number(entry.answerMs) / Number(entry.answers) : null,
    rooms: open.slice(0, 6).map((channel) => `<#${channel.id}>`),
  };
}

async function ticketStats(interaction, { lang, store }) {
  if (!isStaff(interaction.member)) {
    return replyPanel(interaction, {
      lang,
      image: 'support',
      ephemeral: true,
      pages: [page({ title: t(lang, 'ticketStats.title'), intro: t(lang, 'supportStats.notStaff'), sections: [] })],
    });
  }

  // Piece 42: with a member, the card is that member's past tickets and files.
  const member = interaction.options?.getUser?.('member') ?? null;
  if (member) {
    return replyPanel(interaction, historySpec(lang, member.id, transcriptsOf(member.id)));
  }

  const stats = statsOf(store, interaction.guildId, interaction.guild);
  // v1.13.0: page two is read only: the last ten tickets and the count per category.
  const recent = recentSpec(lang, ticketLog().recent(10));
  return replyPanel(interaction, {
    lang,
    image: 'support',
    ephemeral: true,
    pages: [
      page({
        title: t(lang, 'ticketStats.title'),
        intro: t(lang, 'ticketStats.intro'),
        sections: [
          section(t(lang, 'ticketStats.open'), `${mono(formatNumber(stats.open))}\n${stats.rooms.length > 0 ? stats.rooms.map((room) => `${S.arrow} ${room}`).join('\n') : t(lang, 'supportStats.none')}`),
          section(t(lang, 'ticketStats.closedToday'), mono(formatNumber(stats.closedToday))),
          section(t(lang, 'ticketStats.closedWeek'), mono(formatNumber(stats.closedWeek))),
          section(t(lang, 'ticketStats.average'), stats.averageMs === null ? t(lang, 'common.unknown') : mono(formatDuration(stats.averageMs))),
        ],
      }),
      ...recent.pages,
    ],
  });
}

// Piece 43: the transcript file of one ticket, found by its number.
async function transcript(interaction, { lang }) {
  if (!isStaff(interaction.member)) {
    return replyPanel(interaction, {
      lang,
      image: 'support',
      ephemeral: true,
      pages: [page({ title: t(lang, 'history.title'), intro: t(lang, 'history.staffOnly'), sections: [] })],
    });
  }
  const wanted = interaction.options?.getInteger?.('number');
  // No number: the newest files, ten lines, so staff can pick one.
  if (wanted === null || wanted === undefined) {
    const rows = latestTranscripts(10);
    const lines = rows
      .map((row) => `#${row.number ?? '-'} ${S.dot} <@${row.memberId}> ${S.dot} ${String(row.category || '-')}`)
      .join('\n');
    return replyPanel(interaction, {
      lang,
      image: 'support',
      ephemeral: true,
      pages: [
        page({
          title: t(lang, 'history.recentTitle'),
          intro: rows.length > 0 ? t(lang, 'history.recentIntro') : t(lang, 'history.recentNone'),
          sections: rows.length > 0 ? [section(t(lang, 'history.open'), lines)] : [],
        }),
      ],
    });
  }
  const entry = byNumber(wanted);
  const file = entry ? findTranscript(entry.name) : null;
  if (!file) {
    return replyPanel(interaction, {
      lang,
      image: 'support',
      ephemeral: true,
      pages: [page({ title: t(lang, 'history.title'), intro: t(lang, 'history.missing'), sections: [] })],
    });
  }
  return sendCard(
    interaction,
    textCard({
      text: t(lang, 'history.sent', {
        number: String(entry.number ?? '-'),
        messages: String(Number(entry.messages) || 0),
      }),
    }),
    { ephemeral: true, files: [{ attachment: Buffer.from(file.text, 'utf8'), name: file.name }] },
  );
}

export const handlers = { 'ticket-stats': ticketStats, transcript };

export { E };

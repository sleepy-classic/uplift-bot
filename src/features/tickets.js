// Private ticket channels: one room per member, a close button, a mod-log entry.

import fs from 'node:fs';
import path from 'node:path';
import { ChannelType, MessageFlags, PermissionFlagsBits } from 'discord.js';
import { t } from '../i18n.js';
import { findInCache, findRole } from '../setup.js';
import { isStaff, permName } from '../guards.js';
import { logAction } from './log.js';
import { logError } from '../logger.js';
import { config } from '../config.js';
import { card, errorCard, okCard, ticketCard } from '../ui/embeds.js';
import { dangerButton, row } from '../ui/components.js';
import { S, mono } from '../ui/theme.js';
import { page, replyPanel } from '../ui/panel.js';
import { pictureFile } from './ask-picture.js';
import { deferFirst, replyAfter } from './network-reply.js';
// v1.28.0: the four short close reasons.
import { CLOSE_REASONS } from './ticket-log.js';
// Piece 41: the rating card after a close.
import { ratingPayload } from './ticket-rating.js';
// Piece 42: one line per closed ticket in the transcript index.
import { addTranscript } from './transcripts.js';

const E = MessageFlags.Ephemeral;
export const TICKET_CLOSE_ID = 'ticket:close';
const PREFIX = 'ticket-';

export function ticketName(user) {
  const base = String(user?.username ?? 'member')
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 28);
  return `${PREFIX}${base || 'member'}`;
}

export function isTicketChannel(channel) {
  return typeof channel?.name === 'string' && channel.name.startsWith(PREFIX);
}

// v1.26.0: `prior` carries the question, the answer and the three last messages
// of the person the room is for. `owner` lets staff open a room for a member.
export async function openTicket(interaction, { lang, store = null, transcript = '', picture = null, prior = null, owner = null }) {
  store?.ticketOpened?.(interaction.guildId);
  const guild = interaction.guild;
  const who = owner ?? interaction.user;
  const name = ticketName(who);
  const existing = [...(guild.channels?.cache?.values?.() ?? [])].find((channel) => channel.name === name);
  if (existing) {
    return interaction.reply({
      embeds: [errorCard(lang, t(lang, 'ticket.exists', { channel: `<#${existing.id}>` }))],
      flags: E,
    });
  }

  await deferFirst(interaction, { ephemeral: true });
  try {
    const staff = findInCache(guild.channels?.cache, 'Staff');
    const adminRole = findRole(guild, 'Admin');
    const overwrites = [
      { id: guild.roles.everyone.id, deny: [PermissionFlagsBits.ViewChannel] },
      {
        id: who.id,
        allow: [
          PermissionFlagsBits.ViewChannel,
          PermissionFlagsBits.SendMessages,
          PermissionFlagsBits.ReadMessageHistory,
          PermissionFlagsBits.AttachFiles,
        ],
      },
      {
        id: interaction.client.user.id,
        allow: [
          PermissionFlagsBits.ViewChannel,
          PermissionFlagsBits.SendMessages,
          PermissionFlagsBits.ReadMessageHistory,
          PermissionFlagsBits.ManageMessages,
          PermissionFlagsBits.ManageChannels,
        ],
      },
    ];
    if (adminRole) {
      overwrites.push({
        id: adminRole.id,
        allow: [
          PermissionFlagsBits.ViewChannel,
          PermissionFlagsBits.SendMessages,
          PermissionFlagsBits.ReadMessageHistory,
          PermissionFlagsBits.ManageMessages,
        ],
      });
    }

    const channel = await guild.channels.create({
      name,
      type: ChannelType.GuildText,
      parent: staff?.id,
      topic: t(lang, 'ticket.cardIntro', { user: who.tag ?? who.username ?? who.id }),
      permissionOverwrites: overwrites,
      reason: `Ticket from ${who.tag ?? who.username ?? who.id}`,
    });

    // Remembered for the first answer time and the DM when it closes.
    store?.ticketRoomOpened?.(guild.id, channel.id, who.id);

    await channel
      .send({
        embeds: [ticketCard(lang, owner ?? interaction.member, prior)],
        components: [row(dangerButton(TICKET_CLOSE_ID, t(lang, 'ticket.button')))],
        allowedMentions: { parse: [] },
      })
      .catch((error) => logError('ticket intro', error));

    // A handover from the assistant brings the conversation with it.
    // v1.23.0: and the picture, so staff see what the member saw.
    if (transcript || picture) {
      const copy = pictureFile(picture);
      const content = transcript
        ? [t(lang, 'assistant.transcript'), copy ? S.dot : '', copy ? t(lang, 'ask.picture.attached') : ''].filter(Boolean).join(' ')
        : t(lang, 'ask.picture.attached');
      const files = [];
      if (transcript) files.push({ attachment: Buffer.from(String(transcript), 'utf8'), name: `${name}-conversation.txt` });
      if (copy) files.push(copy);
      await channel
        .send({ content, files, allowedMentions: { parse: [] } })
        .catch((error) => logError('ticket transcript', error));
    }

    await logAction(
      guild,
      {
        tone: 'quiet',
        title: t(lang, 'log.ticketOpened'),
        fields: [
          { name: t(lang, 'log.moderator'), value: `${interaction.user} (${interaction.user.id})` },
          { name: t(lang, 'log.channel'), value: `<#${channel.id}>` },
        ],
      },
      lang,
    );

    return replyAfter(interaction, {
      embeds: [okCard(lang, t(lang, 'ticket.title'), t(lang, 'ticket.created', { channel: `<#${channel.id}>` }))],
      flags: E,
    });
  } catch (error) {
    logError('ticket open', error);
    return replyAfter(interaction, { embeds: [errorCard(lang, t(lang, 'ticket.failed'))], flags: E });
  }
}

// Confirms, logs, then removes the channel after five seconds.
export async function closeTicket(interaction, { lang, confirmed = false, store = null }) {
  const channel = interaction.channel;
  if (!isTicketChannel(channel)) {
    return interaction.reply({ embeds: [errorCard(lang, t(lang, 'ticket.notTicket'))], flags: E });
  }

  const isOwner = Boolean(
    channel.permissionOverwrites?.cache?.some?.((entry) => entry.id === interaction.user.id),
  );
  if (!isOwner && !isStaff(interaction.member)) {
    return interaction.reply({
      embeds: [errorCard(lang, t(lang, 'common.needPerm', { perm: permName('ManageChannels', lang) }))],
      flags: E,
    });
  }

  if (!confirmed) return { needsConfirm: true };

  await interaction
    .editReply({ embeds: [okCard(lang, t(lang, 'ticket.title'), t(lang, 'ticket.closed'))], components: [] })
    .catch(() => {});

  await logAction(
    interaction.guild,
    {
      tone: 'quiet',
      title: t(lang, 'log.ticketClosed'),
      fields: [
        { name: t(lang, 'log.moderator'), value: `${interaction.user} (${interaction.user.id})` },
        { name: t(lang, 'log.channel'), value: `#${channel.name}` },
      ],
    },
    lang,
  );

  setTimeout(() => {
    channel.delete(`Ticket closed by ${interaction.user.tag}`).catch((error) => logError('ticket delete', error));
  }, 5000).unref?.();

  return undefined;
}

// Reminder of the text the close question uses, so /close and the button say the same.
export function closeQuestion(lang) {
  return { title: t(lang, 'ticket.closeTitle'), body: t(lang, 'ticket.closeBody') };
}

// -------------------------------------------------- v1.6.0 close with reason

export const TICKET_REASON_MODAL = 'ticket:reason';

// The Close button asks one question. The answer goes into the transcript.
export function closeReasonModal(lang, channelId) {
  return {
    custom_id: `${TICKET_REASON_MODAL}:${channelId}`,
    title: t(lang, 'ticket.closeTitle').slice(0, 45),
    components: [
      {
        type: 1,
        components: [
          {
            type: 4,
            custom_id: 'reason',
            label: t(lang, 'ticket.reasonLabel').slice(0, 45),
            style: 2,
            min_length: 3,
            max_length: 400,
            required: true,
            placeholder: t(lang, 'ticket.reasonHint').slice(0, 100),
          },
        ],
      },
    ],
  };
}

// A plain text file of the room, newest message at the bottom.
export async function buildTranscript(channel) {
  const collected = await channel.messages?.fetch?.({ limit: 500 }).catch(() => null);
  const list = [...(collected?.values?.() ?? [])].sort((a, b) => a.createdTimestamp - b.createdTimestamp);
  const lines = [
    `Uplift ticket transcript`,
    `channel: #${channel.name}`,
    `taken: ${new Date().toISOString()}`,
    `messages: ${list.length}`,
    '',
  ];
  for (const message of list) {
    const when = new Date(message.createdTimestamp ?? Date.now()).toISOString();
    const who = `${message.author?.tag ?? message.author?.username ?? 'unknown'} (${message.author?.id ?? '?'})`;
    const body = String(message.content ?? '').replace(/\r/g, '');
    lines.push(`[${when}] ${who}: ${body}`);
    for (const embed of message.embeds ?? []) {
      if (embed.title) lines.push(`  embed title: ${embed.title}`);
      if (embed.description) lines.push(`  embed text: ${String(embed.description).replace(/\n/g, ' ')}`);
    }
    for (const file of message.attachments?.values?.() ?? []) lines.push(`  file: ${file.url ?? file.name}`);
  }
  return { text: `${lines.join('\n')}\n`, count: list.length };
}

// Keeps a copy on disk: a restart must not lose the transcript.
export function saveTranscript(name, text) {
  try {
    const dir = path.join(config.dataDir, 'transcripts');
    fs.mkdirSync(dir, { recursive: true });
    const file = path.join(dir, name);
    const tmp = `${file}.tmp`;
    fs.writeFileSync(tmp, text);
    fs.renameSync(tmp, file);
    return file;
  } catch (error) {
    logError('transcript save', error);
    return null;
  }
}

// Modal submit: transcript, log, DM, read-only for ten minutes, then delete.
// v1.28.0: one short reason from a select list, not a typed text.
export const TICKET_REASON_SELECT = 'ticket:reasonPick';

export function reasonSelect(lang, channelId) {
  return {
    type: 1,
    components: [
      {
        type: 3,
        custom_id: `${TICKET_REASON_SELECT}:${channelId}`,
        placeholder: t(lang, 'ticketClose.pick'),
        min_values: 1,
        max_values: 1,
        options: CLOSE_REASONS.map((key) => ({ label: t(lang, `ticketClose.reason.${key}`).slice(0, 100), value: key })),
      },
    ],
  };
}

export async function closeWithReasonKey(interaction, { lang, store }) {
  const key = String(interaction.values?.[0] ?? '');
  if (!CLOSE_REASONS.includes(key)) {
    return interaction.reply({ embeds: [errorCard(lang, t(lang, 'common.somethingWrong'))], flags: E });
  }
  return finishClose(interaction, { lang, store, reason: t(lang, `ticketClose.reason.${key}`), key });
}

export async function closeWithReason(interaction, { lang, store }) {
  const reason = String(interaction.fields?.getTextInputValue?.('reason') ?? '').trim();
  return finishClose(interaction, { lang, store, reason });
}

// The close itself: transcript, log, a word to the member, read only, then gone.
export async function finishClose(interaction, { lang, store, reason = '', key = '' }) {
  const channel = interaction.channel;
  const guild = interaction.guild;
  if (!isTicketChannel(channel)) {
    return interaction.reply({ embeds: [errorCard(lang, t(lang, 'ticket.notTicket'))], flags: E });
  }

  const room = store?.ticketRoom?.(guild.id, channel.id) ?? null;
  const openerId = room?.userId ?? null;
  await deferFirst(interaction, { ephemeral: true });
  const { text, count } = await buildTranscript(channel);
  const name = `${channel.name}-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.txt`;
  saveTranscript(name, text);
  // Piece 42: the index line, so a staff member finds the file by member.
  if (openerId) {
    addTranscript({
      memberId: openerId,
      name,
      messages: count,
      reason: String(reason ?? '').slice(0, 200),
      closedBy: interaction.user.id,
    });
  }

  const modLog = await findInCache(guild.channels?.cache, 'mod-log');
  if (modLog?.send) {
    await modLog
      .send({
        embeds: [
          card({
            lang,
            title: t(lang, 'log.ticketClosed'),
            intro: t(lang, 'ticket.closedCard', { user: `<#${channel.id}>` }),
            tone: 'quiet',
            fields: [
              { name: t(lang, 'ticket.reasonLabel'), value: `${reason.slice(0, 800) || t(lang, 'common.noReason')}${key ? ` (${key})` : ''}` },
              { name: t(lang, 'log.moderator'), value: `${interaction.user} (${interaction.user.id})` },
              { name: t(lang, 'ticket.fieldMessages'), value: String(count) },
            ],
          }),
        ],
        files: [{ attachment: Buffer.from(text, 'utf8'), name }],
        allowedMentions: { parse: [] },
      })
      .catch((error) => logError('ticket transcript send', error));
  }

  if (openerId) {
    const opener = await guild.members.fetch(openerId).catch(() => null);
    const user = opener?.user ?? (await interaction.client?.users?.fetch?.(openerId).catch(() => null));
    await user
      ?.send({
        embeds: [okCard(lang, t(lang, 'ticket.theEndTitle'), t(lang, 'ticket.dmClosed', { reason: reason.slice(0, 300) }))],
      })
      .catch(() => {});
    // Piece 41: the rating, one tap, 1 to 5, in the same DM.
    await user
      ?.send(ratingPayload(lang, { ticketId: channel.id, number: String(channel.name ?? '').replace(/^ticket-/, '') }))
      .catch(() => {});
  }

  await channel.permissionOverwrites
    ?.edit?.(guild.roles.everyone.id, { SendMessages: false }, { reason: 'Ticket closing' })
    .catch(() => {});
  await channel.setTopic?.(t(lang, 'ticket.closedTopic', { reason: reason.slice(0, 200) }), 'Ticket closing').catch(() => {});

  store?.ticketRoomClosed?.(guild.id, channel.id);
  // The answer time was already counted by ticketFirstAnswer, so it is not added twice.
  store?.ticketClosed?.(guild.id, { answeredMs: null });

  const timer = setTimeout(() => {
    channel.delete(`Ticket closed by ${interaction.user.tag}`).catch((error) => logError('ticket delete', error));
  }, TICKET_READ_ONLY_MS);
  timer.unref?.();

  return replyPanel(interaction, {
    lang,
    image: 'support',
    ephemeral: true,
    pages: [
      page({
        title: t(lang, 'ticket.theEndTitle'),
        intro: t(lang, 'ticket.closedWith', { minutes: mono('10'), messages: mono(String(count)) }),
        sections: [{ label: t(lang, 'ticket.reasonLabel'), value: reason.slice(0, 500) }],
      }),
    ],
  });
}

export const TICKET_READ_ONLY_MS = 10 * 60 * 1000;

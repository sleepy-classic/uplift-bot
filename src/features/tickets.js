// Private ticket channels: one room per member, a close button, a mod-log entry.

import { ChannelType, MessageFlags, PermissionFlagsBits } from 'discord.js';
import { t } from '../i18n.js';
import { findInCache, findRole } from '../setup.js';
import { isStaff } from '../guards.js';
import { logAction } from './log.js';
import { logError } from '../logger.js';
import { errorCard, okCard, ticketCard } from '../ui/embeds.js';
import { dangerButton, row } from '../ui/components.js';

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

export async function openTicket(interaction, { lang, store = null }) {
  store?.ticketOpened?.(interaction.guildId);
  const guild = interaction.guild;
  const name = ticketName(interaction.user);
  const existing = [...(guild.channels?.cache?.values?.() ?? [])].find((channel) => channel.name === name);
  if (existing) {
    return interaction.reply({
      embeds: [errorCard(lang, t(lang, 'ticket.exists', { channel: `<#${existing.id}>` }))],
      flags: E,
    });
  }

  try {
    const staff = findInCache(guild.channels?.cache, 'Staff');
    const adminRole = findRole(guild, 'Admin');
    const overwrites = [
      { id: guild.roles.everyone.id, deny: [PermissionFlagsBits.ViewChannel] },
      {
        id: interaction.user.id,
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
      topic: t(lang, 'ticket.cardIntro', { user: interaction.user.tag }),
      permissionOverwrites: overwrites,
      reason: `Ticket from ${interaction.user.tag}`,
    });

    await channel
      .send({
        embeds: [ticketCard(lang, interaction.member)],
        components: [row(dangerButton(TICKET_CLOSE_ID, t(lang, 'ticket.button')))],
        allowedMentions: { parse: [] },
      })
      .catch((error) => logError('ticket intro', error));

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

    return interaction.reply({
      embeds: [okCard(lang, t(lang, 'ticket.title'), t(lang, 'ticket.created', { channel: `<#${channel.id}>` }))],
      flags: E,
    });
  } catch (error) {
    logError('ticket open', error);
    return interaction.reply({ embeds: [errorCard(lang, t(lang, 'ticket.failed'))], flags: E });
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
      embeds: [errorCard(lang, t(lang, 'common.needPerm', { perm: 'Manage Channels' }))],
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

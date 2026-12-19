// The two long-lived buttons: "Get help" opens a private thread,
// "Ping me" toggles the announcement role. Returns true when it handled the click.

import { ChannelType, PermissionFlagsBits } from 'discord.js';
import { t } from '../i18n.js';
import { deferFirst, replyAfter } from './network-reply.js';
import { findRole, findInCache } from '../setup.js';
import { logError } from '../logger.js';
import { card, errorCard, okCard } from '../ui/embeds.js';
// v1.16.0: the four ping buttons of /roles.
import { TOGGLE_PREFIX, toggleRoleButton } from '../commands/roles.js';
import { MessageFlags } from 'discord.js';
// Piece 49: the five buttons of /help and Back.
import { handleHelpButton } from './help-pages.js';

const HELP_BUTTON = 'help:open';
const PING_ROLE_BUTTON = 'pingrole:toggle';
const PING_EMOJI = '🔔';
const E = MessageFlags.Ephemeral;

export async function handleButton(interaction, { store }) {
  const lang = store.language(interaction.guildId);
  const id = String(interaction.customId ?? '');
  try {
    const helpLang = store.languageFor?.(interaction.guildId, interaction.user?.id) ?? lang;
    if (await handleHelpButton(interaction, { lang: helpLang })) return true;
    if (id.startsWith(HELP_BUTTON)) {
      await openHelp(interaction, lang);
      return true;
    }
    if (id.startsWith(PING_ROLE_BUTTON)) {
      await togglePingRole(interaction, { store, lang });
      return true;
    }
    if (id.startsWith(TOGGLE_PREFIX)) {
      return await toggleRoleButton(interaction, { lang });
    }
    return false;
  } catch (error) {
    logError('button', error);
    if (!interaction.replied && !interaction.deferred) {
      await interaction.reply({ embeds: [errorCard(lang, t(lang, 'common.somethingWrong'))], flags: E }).catch(() => {});
    }
    return true;
  }
}

async function openHelp(interaction, lang) {
  await deferFirst(interaction, { ephemeral: true });
  const channel = interaction.channel;
  const member = interaction.member;
  const me = interaction.guild.members.me;
  const canThread = me?.permissionsIn?.(channel)?.has?.(PermissionFlagsBits.CreatePrivateThreads) !== false;

  if (canThread && channel?.threads?.create) {
    try {
      const thread = await channel.threads.create({
        name: t(lang, 'helpButton.threadName', { name: cleanName(member.user.username) }),
        type: ChannelType.PrivateThread,
        invitable: false,
        autoArchiveDuration: 1440,
        reason: `Help for ${member.user.username}`,
      });
      if (thread.members?.add) await thread.members.add(member.id).catch(() => {});
      await thread
        .send({
          embeds: [
            card({
              lang,
              title: t(lang, 'helpButton.button'),
              intro: t(lang, 'helpButton.threadIntro', { user: `<@${member.id}>` }),
            }),
          ],
          allowedMentions: { users: [member.id] },
        })
        .catch(() => {});
      await replyAfter(interaction, {
        embeds: [okCard(lang, t(lang, 'helpButton.button'), t(lang, 'helpButton.threadCreated', { thread: `<#${thread.id}>` }))],
        flags: E,
      });
      return;
    } catch (error) {
      logError('help thread', error);
    }
  }

  // Fallback: a private help channel under the Staff category.
  try {
    const staff = findInCache(interaction.guild.channels.cache, 'Staff');
    const adminRole = findRole(interaction.guild, 'Admin');
    const overwrites = [
      { id: interaction.guild.roles.everyone.id, deny: [PermissionFlagsBits.ViewChannel] },
      {
        id: member.id,
        allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory],
      },
      {
        id: interaction.client.user.id,
        allow: [
          PermissionFlagsBits.ViewChannel,
          PermissionFlagsBits.SendMessages,
          PermissionFlagsBits.ReadMessageHistory,
          PermissionFlagsBits.ManageMessages,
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
    const helpChannel = await interaction.guild.channels.create({
      name: t(lang, 'helpButton.threadName', { name: cleanName(member.user.username) }),
      type: ChannelType.GuildText,
      parent: staff?.id,
      permissionOverwrites: overwrites,
      reason: `Help channel for ${member.user.username}`,
    });
    await helpChannel
      .send({
        embeds: [
          card({
            lang,
            title: t(lang, 'helpButton.button'),
            intro: t(lang, 'helpButton.threadIntro', { user: `<@${member.id}>` }),
          }),
        ],
        allowedMentions: { users: [member.id] },
      })
      .catch(() => {});
    await replyAfter(interaction, {
      embeds: [okCard(lang, t(lang, 'helpButton.button'), t(lang, 'helpButton.threadCreated', { thread: `<#${helpChannel.id}>` }))],
      flags: E,
    });
  } catch (error) {
    logError('help channel fallback', error);
    await replyAfter(interaction, { embeds: [errorCard(lang, t(lang, 'helpButton.threadFailed'))], flags: E });
  }
}

async function togglePingRole(interaction, { store, lang }) {
  await deferFirst(interaction, { ephemeral: true });
  const role = findRole(interaction.guild, 'Ping me') ?? (await fetchRole(interaction.guild, 'Ping me'));
  if (!role) {
    await replyAfter(interaction, { embeds: [errorCard(lang, t(lang, 'pingRole.missingRole'))], flags: E });
    return;
  }

  const member = interaction.member;
  const hasRole = member.roles.cache.has(role.id);
  try {
    if (hasRole) await member.roles.remove(role, 'Ping me role off');
    else await member.roles.add(role, 'Ping me role on');
  } catch (error) {
    logError('ping role toggle', error);
    await replyAfter(interaction, {
      embeds: [errorCard(lang, t(lang, 'common.needBotPerm', { perm: 'Manage Roles' }))],
      flags: E,
    });
    return;
  }
  store.save?.();
  await replyAfter(interaction, {
    embeds: [okCard(lang, t(lang, 'pingRole.title'), t(lang, hasRole ? 'pingRole.removed' : 'pingRole.added'))],
    flags: E,
  });
}

export async function handleReaction(reaction, user, added, { store }) {
  if (!user || user.bot) return;
  try {
    if (reaction.partial) await reaction.fetch();
    const message = reaction.message;
    if (!message?.guild) return;
    if (reaction.emoji?.name !== PING_EMOJI) return;

    const lang = store.language(message.guild.id);
    const storedId = store.ids(message.guild.id)['message.pingRole'];
    if (!storedId || String(message.id) !== String(storedId)) return;

    const role = findRole(message.guild, 'Ping me') ?? (await fetchRole(message.guild, 'Ping me'));
    if (!role) return;

    const member = await message.guild.members.fetch(user.id).catch(() => null);
    if (!member) return;

    if (added) await member.roles.add(role, 'Ping me reaction').catch(() => {});
    else await member.roles.remove(role, 'Ping me reaction').catch(() => {});

    const channel = message.channel;
    if (channel?.send) {
      const notice = await channel
        .send({
          embeds: [
            card({
              lang,
              title: t(lang, 'pingRole.title'),
              intro: `<@${user.id}> ${t(lang, added ? 'pingRole.added' : 'pingRole.removed')}`,
            }),
          ],
          allowedMentions: { users: [user.id] },
        })
        .catch(() => null);
      if (notice) setTimeout(() => notice.delete().catch(() => {}), 6000).unref?.();
    }
  } catch (error) {
    logError('reaction role', error);
  }
}

async function fetchRole(guild, name) {
  try {
    const roles = await guild.roles.fetch();
    return findInCache(roles, name);
  } catch {
    return null;
  }
}

function cleanName(name) {
  return (
    String(name ?? 'member')
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 40) || 'member'
  );
}

// Basic automod: invite links from non-admins, and 5 messages in 5 seconds = spam.
// Every hit is logged to #mod-log.

import { PermissionFlagsBits } from 'discord.js';
import { t } from '../i18n.js';
import { isStaff } from '../guards.js';
import { logAction, COLORS } from './log.js';
import { card } from '../ui/embeds.js';
import { logError } from '../logger.js';

const INVITE_PATTERN = /(?:https?:\/\/)?(?:www\.)?(?:discord\.(?:gg|me)|discord(?:app)?\.com\/invite)\/[\w-]{2,}/i;
const SPAM_WINDOW_MS = 5000;
const SPAM_LIMIT = 5;
const SPAM_TIMEOUT_MS = 10 * 60 * 1000;

export function createAutomod({ store }) {
  const buckets = new Map();

  async function handleMessage(message) {
    if (!message || !message.guild || message.author?.bot) return;
    const guild = message.guild;
    const lang = store.language(guild.id);
    const member = message.member ?? (await guild.members?.fetch?.(message.author.id).catch(() => null));
    if (!member) return;
    if (isStaff(member)) return;

    if (INVITE_PATTERN.test(String(message.content ?? ''))) {
      await handleInvite({ message, member, lang });
      return;
    }
    await handleSpam({ message, member, lang });
  }

  async function handleInvite({ message, member, lang }) {
    const deleted = await message.delete().catch(() => null);
    if (!deleted) {
      logError('automod invite delete', new Error('cannot delete message (missing Manage Messages?)'));
    }
    await notify(message, t(lang, 'automod.inviteDeleted', { user: member.toString() }), lang);
    await logAction(
      message.guild,
      {
        color: COLORS.automod,
        title: t(lang, 'automod.logTitle'),
        fields: [
          { name: t(lang, 'log.action'), value: t(lang, 'automod.inviteField'), inline: false },
          { name: t(lang, 'log.target'), value: `${member} (${member.id})` },
          { name: t(lang, 'log.channel'), value: `<#${message.channelId}>` },
          { name: t(lang, 'log.detail'), value: truncate(message.content, 900), inline: false },
        ],
      },
      lang,
    );
  }

  async function handleSpam({ message, member, lang }) {
    const now = Date.now();
    const recent = (buckets.get(member.id) ?? []).filter((stamp) => now - stamp < SPAM_WINDOW_MS);
    recent.push(now);
    buckets.set(member.id, recent);
    if (recent.length < SPAM_LIMIT) return;
    buckets.delete(member.id);

    // Remove what we can see from this member in the last 30 seconds.
    try {
      const recentMessages = await message.channel.messages.fetch({ limit: 20 });
      const mine = [...recentMessages.values()].filter(
        (candidate) =>
          candidate.author?.id === member.id &&
          now - (candidate.createdTimestamp ?? now) < 30_000,
      );
      if (mine.length > 1 && message.channel.bulkDelete) {
        await message.channel.bulkDelete(mine, true).catch(() => {});
      } else if (mine.length === 1) {
        await mine[0].delete().catch(() => {});
      }
    } catch (error) {
      logError('automod spam cleanup', error);
    }

    const canTimeout =
      member.moderatable !== false &&
      message.guild.members?.me?.permissions?.has?.(PermissionFlagsBits.ModerateMembers) !== false;
    if (canTimeout && member.timeout) {
      await member.timeout(SPAM_TIMEOUT_MS, 'Automod: spam').catch((error) => logError('automod timeout', error));
    }

    await notify(
      message,
      t(lang, 'automod.spamTimeout', { user: member.toString(), minutes: Math.round(SPAM_TIMEOUT_MS / 60000) }),
    );
    await logAction(
      message.guild,
      {
        color: COLORS.automod,
        title: t(lang, 'automod.logTitle'),
        fields: [
          { name: t(lang, 'log.action'), value: t(lang, 'automod.spamField'), inline: false },
          { name: t(lang, 'log.target'), value: `${member} (${member.id})` },
          { name: t(lang, 'log.channel'), value: `<#${message.channelId}>` },
          {
            name: t(lang, 'log.detail'),
            value: `${SPAM_LIMIT} messages in ${SPAM_WINDOW_MS / 1000}s`,
            inline: false,
          },
        ],
      },
      lang,
    );
  }

  async function notify(message, text, lang = 'en') {
    try {
      // v1.30.0: the notice is one card, never a plain line.
      const sent = await message.channel.send({
        embeds: [card({ lang, title: t(lang, 'automod.title'), fields: [{ name: t(lang, 'common.note'), value: text }] })],
        allowedMentions: { parse: [] },
      });
      setTimeout(() => sent.delete().catch(() => {}), 8000).unref?.();
    } catch (error) {
      logError('automod notice', error);
    }
  }

  return { handleMessage };
}

function truncate(text, max) {
  const value = String(text ?? '');
  return value.length > max ? `${value.slice(0, max - 3)}...` : value;
}

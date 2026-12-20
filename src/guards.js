// Permission and target checks with friendly, localized error texts.

import { PermissionFlagsBits } from 'discord.js';
import { t } from './i18n.js';

const PERM_NAMES = {
  KickMembers: 'Kick Members',
  BanMembers: 'Ban Members',
  ManageMessages: 'Manage Messages',
  ManageChannels: 'Manage Channels',
  ManageGuild: 'Manage Server',
  ModerateMembers: 'Timeout Members',
  ManageRoles: 'Manage Roles',
  ManageThreads: 'Manage Threads',
  CreatePrivateThreads: 'Create Private Threads',
  ViewChannel: 'View Channels',
  SendMessages: 'Send Messages',
};

const PERM_NAMES_DE = {
  KickMembers: 'Mitglieder kicken',
  BanMembers: 'Mitglieder bannen',
  ManageMessages: 'Nachrichten verwalten',
  ManageChannels: 'Kanäle verwalten',
  ManageGuild: 'Server verwalten',
  ModerateMembers: 'Mitglieder moderieren',
  ManageRoles: 'Rollen verwalten',
  ManageThreads: 'Threads verwalten',
  CreatePrivateThreads: 'Private Threads erstellen',
  ViewChannel: 'Kanäle sehen',
  SendMessages: 'Nachrichten senden',
};

export function permName(flagName, lang = 'en') {
  if (String(lang).toLowerCase().startsWith('de')) return PERM_NAMES_DE[flagName] ?? 'benötigte Berechtigung';
  return PERM_NAMES[flagName] ?? 'needed permission';
}

export function isAdmin(member) {
  if (!member?.guild) return false;
  if (member.id === member.guild.ownerId) return true;
  return Boolean(member.permissions?.has?.(PermissionFlagsBits.Administrator));
}

export function isStaff(member) {
  if (!member) return false;
  if (isAdmin(member)) return true;
  const perms = member.permissions;
  if (!perms?.has) return false;
  return Boolean(
    perms.has(PermissionFlagsBits.ModerateMembers) ||
      perms.has(PermissionFlagsBits.ManageGuild) ||
      perms.has(PermissionFlagsBits.ManageMessages),
  );
}

export function hasPerm(member, flagName) {
  if (isAdmin(member)) return true;
  return Boolean(member?.permissions?.has?.(PermissionFlagsBits[flagName]));
}

// v1.30.0: one slow down for the three checks. Returns null when the member may
// run it now, or the seconds still to wait. A store without the rate table (a
// test double) never blocks.
export const CHECK_COOLDOWN_MS = 10_000;

export function cooldownWait(store, guildId, userId, key = 'check', ms = CHECK_COOLDOWN_MS) {
  if (!store?.allow || !store?.rateLeft || !guildId || !userId) return null;
  const mark = `cooldown:${key}:${userId}`;
  if (store.allow(guildId, mark, ms)) return null;
  return Math.max(1, Math.ceil(store.rateLeft(guildId, mark, ms) / 1000));
}

// Returns a ready-to-send error string, or null when the member may continue.
export function permissionError(member, flagName, lang) {
  if (hasPerm(member, flagName)) return null;
  return t(lang, 'common.needPerm', { perm: permName(flagName, lang) });
}

// Returns null when the bot has the permission, or when permissions are unknown.
export function botPermissionError(guild, flagName, lang) {
  const me = guild?.members?.me;
  if (!me?.permissions?.has) return null;
  if (me.permissions.has(PermissionFlagsBits[flagName])) return null;
  return t(lang, 'common.needBotPerm', { perm: permName(flagName, lang) });
}

// Checks one member against another: self, bots, owner, role hierarchy.
export function targetError(guild, callerMember, targetMember, lang) {
  if (!targetMember) return t(lang, 'common.memberNotFound');
  if (callerMember && targetMember.id === callerMember.id) return t(lang, 'common.targetSelf');
  if (targetMember.user?.bot) return t(lang, 'common.targetBot');
  if (guild?.ownerId && targetMember.id === guild.ownerId) return t(lang, 'common.targetOwner');

  const me = guild?.members?.me;
  const targetTop = targetMember.roles?.highest;
  if (me?.roles?.highest && targetTop && me.roles.highest.comparePositionTo(targetTop) <= 0) {
    return t(lang, 'common.hierarchy');
  }
  if (
    callerMember &&
    callerMember.id !== guild?.ownerId &&
    callerMember.roles?.highest &&
    targetTop &&
    callerMember.roles.highest.comparePositionTo(targetTop) <= 0
  ) {
    return t(lang, 'common.hierarchy');
  }
  return null;
}

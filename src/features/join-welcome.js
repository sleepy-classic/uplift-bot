// The first minute in a new server.
//
// When Uplift is added to a guild, it sends one short card in the first channel
// it may post in. If there is no such channel, it falls back to the system
// channel, then to a DM to the person who added the bot.
//
// The one Primary button opens a short flow: choose the server language, then
// offer the first upgrade run. A configured language skips that step, and a
// flow that was left open resumes where it stopped.

import { AuditLogEvent, ButtonStyle, ChannelType, MessageFlags, PermissionFlagsBits } from 'discord.js';
import { config } from '../config.js';
import { normalizeLang, t } from '../i18n.js';
import { logError } from '../logger.js';
import { linkButton } from '../ui/components.js';
import { actionButton, buildPanelPayload, buttonRow, page } from '../ui/panel.js';
import { startUpgrade } from './flow.js';
import { helpView } from './help-pages.js';
import { deferUpdateFirst } from './network-reply.js';

export const FIRST_SETUP_PREFIX = 'first:setup:';
export const FIRST_LANG_PREFIX = 'first:lang:';
export const FIRST_RUN_PREFIX = 'first:run:';
export const FIRST_HELP_PREFIX = 'first:help:';
export const SETUP_BUTTON_MAX = 34;
export const JOIN_FRESH_MS = 10 * 60 * 1000;

const E = MessageFlags.Ephemeral;
const flows = new Map();

function flowKey(guildId, userId) {
  return `${guildId}:${userId}`;
}

export function getSetupFlow(guildId, userId) {
  return flows.get(flowKey(guildId, userId)) ?? null;
}

export function resetSetupFlows() {
  flows.clear();
}

function guildIdFrom(interaction, prefix) {
  const rest = String(interaction.customId ?? '').slice(prefix.length);
  return rest.split(':')[0] || interaction.guildId || '';
}

function languageOf(store, guildId, fallback = 'en') {
  return normalizeLang(store?.language?.(guildId) ?? fallback);
}

function languageConfigured(store, guildId) {
  if (!guildId) return false;
  if (typeof store?.languageSet === 'function') return Boolean(store.languageSet(guildId));
  return Boolean(store?.data?.guilds?.[String(guildId)]?.languageSet);
}

// --------------------------------------------------------------- the card

export function joinWelcomeSpec(lang = 'en', { guildId = '', siteUrl = config.siteUrl } = {}) {
  const code = normalizeLang(lang);
  const setupLabel = t(code, 'firstMinute.setup');
  return {
    lang: code,
    image: 'icon',
    picture: 'small',
    pages: [
      page({
        title: t(code, 'firstMinute.title'),
        intro: t(code, 'firstMinute.intro'),
        sections: [],
      }),
    ],
    buttons: [
      buttonRow(actionButton(`${FIRST_SETUP_PREFIX}${guildId}`, setupLabel, ButtonStyle.Primary)),
      buttonRow(
        linkButton(t(code, 'firstMinute.site'), siteUrl),
        actionButton(`${FIRST_HELP_PREFIX}${guildId}`, t(code, 'firstMinute.help'), ButtonStyle.Secondary),
      ),
    ],
  };
}

export function joinWelcomePayload(lang = 'en', options = {}) {
  return buildPanelPayload(joinWelcomeSpec(lang, options), 0, null);
}

function setupReply(interaction, spec) {
  const payload = buildPanelPayload(spec, 0, null);
  return interaction.reply({ ...payload, flags: (payload.flags ?? 0) | E });
}

function setupUpdate(interaction, spec) {
  return interaction.update(buildPanelPayload(spec, 0, null));
}

// ------------------------------------------------------------ the channel

export function canPost(channel, me) {
  if (!channel) return false;
  const allowedTypes = [ChannelType.GuildText, ChannelType.GuildAnnouncement].filter((value) => value !== undefined);
  if (channel.type !== undefined && allowedTypes.length > 0 && !allowedTypes.includes(channel.type)) return false;
  if (typeof channel.permissionsFor !== 'function') return typeof channel.send === 'function';
  let perms = null;
  try {
    perms = channel.permissionsFor(me);
  } catch {
    perms = null;
  }
  if (!perms || typeof perms.has !== 'function') return false;
  return perms.has(PermissionFlagsBits.ViewChannel) && perms.has(PermissionFlagsBits.SendMessages);
}

function channelsOf(guild) {
  const cache = guild?.channels?.cache;
  if (cache && typeof cache.values === 'function') return [...cache.values()];
  if (Array.isArray(guild?.channels)) return guild.channels;
  return [];
}

export function findPostableChannel(guild, me = null) {
  if (!guild) return null;
  const ordered = channelsOf(guild)
    .slice()
    .sort(
      (a, b) =>
        Number(a.rawPosition ?? a.position ?? 0) - Number(b.rawPosition ?? b.position ?? 0) ||
        String(a.id ?? '').localeCompare(String(b.id ?? '')),
    );
  for (const channel of ordered) {
    if (canPost(channel, me)) return channel;
  }
  const system = guild.systemChannel ?? null;
  if (system && canPost(system, me)) return system;
  return null;
}

export function welcomeChannels(guild, me = null) {
  const list = [findPostableChannel(guild, me)];
  if (guild?.systemChannel && canPost(guild.systemChannel, me)) list.push(guild.systemChannel);
  return list.filter(Boolean).filter((channel, index, all) => all.findIndex((entry) => String(entry.id) === String(channel.id)) === index);
}

export async function findInviter(guild, client) {
  const botId = client?.user?.id ?? guild?.client?.user?.id ?? null;
  const fetchUser = async (id) => {
    if (!id) return null;
    const fromClient = await client?.users?.fetch?.(id).catch(() => null);
    if (fromClient) return fromClient;
    const member = await guild?.members?.fetch?.(id).catch(() => null);
    if (member?.user) return member.user;
    return null;
  };

  try {
    const logs = await guild?.fetchAuditLogs?.({ type: AuditLogEvent.BotAdd, limit: 10 });
    const entries = logs?.entries ? [...logs.entries.values()] : [];
    const entry =
      entries.find((item) => !botId || !item?.targetId || String(item.targetId) === String(botId)) ?? entries[0] ?? null;
    if (entry?.executorId) {
      const user = await fetchUser(entry.executorId);
      if (user) return user;
      if (entry.executor) return entry.executor;
      return { id: entry.executorId };
    }
  } catch {
    // The audit log may be closed to the bot. The owner is the next best person.
  }

  if (guild?.ownerId) {
    const owner = await fetchUser(guild.ownerId);
    if (owner) return owner;
    const fetched = await guild.fetchOwner?.().catch(() => null);
    if (fetched?.user) return fetched.user;
  }
  return null;
}

export async function sendJoinWelcome(guild, { store = null, client = null, inviter = null, lang = null } = {}) {
  if (!guild?.id) return { sent: false, reason: 'noGuild' };
  const code = normalizeLang(lang ?? languageOf(store, guild.id));
  const payload = joinWelcomePayload(code, { guildId: guild.id });
  const me = guild.members?.me ?? guild.client?.user ?? client?.user ?? null;

  for (const channel of welcomeChannels(guild, me)) {
    if (typeof channel?.send !== 'function') continue;
    try {
      await channel.send(payload);
      return { sent: true, via: 'channel', channelId: channel.id ?? null };
    } catch (error) {
      logError('join welcome channel', error);
    }
  }

  const person = inviter ?? (await findInviter(guild, client));
  if (person && typeof person.send === 'function') {
    try {
      await person.send(payload);
      return { sent: true, via: 'dm', userId: person.id ?? null };
    } catch (error) {
      logError('join welcome dm', error);
      return { sent: false, reason: 'dmClosed' };
    }
  }
  return { sent: false, reason: 'noTarget' };
}

// A restart sees old guilds again. Only a fresh join gets the welcome, and only once.
export async function onGuildCreate(guild, { store = null, client = null, inviter = null } = {}) {
  if (!guild?.id) return { sent: false, reason: 'noGuild' };
  const stamp = Number.isFinite(guild.joinedTimestamp) ? guild.joinedTimestamp : null;
  if (stamp && Date.now() - stamp > JOIN_FRESH_MS) return { sent: false, reason: 'notNew' };
  const marker = store?.meta?.(guild.id)?.['join.welcomeAt'];
  if (stamp && marker === stamp) return { sent: false, reason: 'already' };
  const result = await sendJoinWelcome(guild, { store, client, inviter });
  if (result.sent) store?.setMeta?.(guild.id, 'join.welcomeAt', stamp ?? Date.now());
  return result;
}

// -------------------------------------------------------------- the flow

export function languageStepSpec(lang = 'en', guildId = '') {
  const code = normalizeLang(lang);
  return {
    lang: code,
    image: 'icon',
    picture: 'small',
    ephemeral: true,
    pages: [
      page({
        title: t(code, 'firstMinute.languageTitle'),
        intro: t(code, 'firstMinute.languageIntro'),
        sections: [],
      }),
    ],
    buttons: [
      buttonRow(
        actionButton(`${FIRST_LANG_PREFIX}${guildId}:en`, t(code, 'firstMinute.english'), ButtonStyle.Primary),
        actionButton(`${FIRST_LANG_PREFIX}${guildId}:de`, t(code, 'firstMinute.german'), ButtonStyle.Secondary),
      ),
    ],
  };
}

export function offerStepSpec(lang = 'en', guildId = '') {
  const code = normalizeLang(lang);
  return {
    lang: code,
    image: 'sites',
    picture: 'small',
    ephemeral: true,
    pages: [
      page({
        title: t(code, 'firstMinute.offerTitle'),
        intro: t(code, 'firstMinute.offerIntro'),
        sections: [],
      }),
    ],
    buttons: [buttonRow(actionButton(`${FIRST_RUN_PREFIX}${guildId}`, t(code, 'firstMinute.run'), ButtonStyle.Primary))],
  };
}

export function setupStateFor(store, guildId, userId) {
  const existing = flows.get(flowKey(guildId, userId));
  const configured = languageConfigured(store, guildId);
  const lang = languageOf(store, guildId, existing?.lang ?? 'en');
  if (existing && existing.guildId === guildId) {
    if (configured && existing.step !== 'offer') {
      const next = { ...existing, step: 'offer', lang, chosen: true };
      flows.set(flowKey(guildId, userId), next);
      return next;
    }
    return existing;
  }
  const state = {
    guildId,
    userId,
    step: configured ? 'offer' : 'language',
    lang,
    chosen: configured,
  };
  flows.set(flowKey(guildId, userId), state);
  return state;
}

export async function startSetupFlow(interaction, { store = null } = {}) {
  const guildId = guildIdFrom(interaction, FIRST_SETUP_PREFIX);
  const userId = interaction.user?.id ?? 'guest';
  const state = setupStateFor(store, guildId, userId);
  const spec = state.step === 'offer' ? offerStepSpec(state.lang, guildId) : languageStepSpec(state.lang, guildId);
  await setupReply(interaction, spec);
  return state;
}

export async function chooseSetupLanguage(interaction, { store = null } = {}) {
  const rest = String(interaction.customId ?? '').slice(FIRST_LANG_PREFIX.length);
  const parts = rest.split(':');
  const code = normalizeLang(parts.pop() ?? 'en');
  const guildId = parts.join(':') || interaction.guildId || '';
  const userId = interaction.user?.id ?? 'guest';
  if (guildId && typeof store?.setLanguage === 'function') store.setLanguage(guildId, code);
  const state = { guildId, userId, step: 'offer', lang: code, chosen: true };
  flows.set(flowKey(guildId, userId), state);
  await setupUpdate(interaction, offerStepSpec(code, guildId));
  return state;
}

export async function runFirstUpgrade(interaction, { store = null } = {}) {
  const guildId = guildIdFrom(interaction, FIRST_RUN_PREFIX) || interaction.guildId || '';
  const lang = languageOf(store, guildId);
  await deferUpdateFirst(interaction);
  await startUpgrade(interaction, { lang });
  return true;
}

// Answers every button of the first-minute card and its flow.
export async function handleJoinInteraction(interaction, { store = null, client = null } = {}) {
  const id = String(interaction.customId ?? '');
  if (id.startsWith(FIRST_SETUP_PREFIX)) {
    await startSetupFlow(interaction, { store });
    return true;
  }
  if (id.startsWith(FIRST_LANG_PREFIX)) {
    await chooseSetupLanguage(interaction, { store });
    return true;
  }
  if (id.startsWith(FIRST_RUN_PREFIX)) {
    await runFirstUpgrade(interaction, { store });
    return true;
  }
  if (id.startsWith(FIRST_HELP_PREFIX)) {
    const guildId = guildIdFrom(interaction, FIRST_HELP_PREFIX) || interaction.guildId || '';
    const guildLang = languageOf(store, guildId);
    const lang = normalizeLang(store?.languageFor?.(guildId, interaction.user?.id) ?? guildLang);
    const payload = helpView(lang, 'home', { guildLang });
    await interaction.reply({ ...payload, flags: (payload.flags ?? 0) | E });
    return true;
  }
  return false;
}

export function setupButtonLabel(lang = 'en') {
  return { label: t(lang, 'firstMinute.setup'), max: SETUP_BUTTON_MAX };
}

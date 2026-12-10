// The server reset: remove what the setup made, then build it again.
// Safety rules:
//  - only objects listed in the manifest are removed, nothing else;
//  - the owner must type RESET in a modal before anything happens;
//  - one reset per ten minutes per server.
// The plan is built without a Discord call, so it can be shown first.

import { ChannelType } from 'discord.js';
import { t } from '../i18n.js';
import { LAYOUT, setupGuild } from '../setup.js';
import { logError } from '../logger.js';
import { actionButton, buttonRow, page, section } from '../ui/panel.js';
import { ButtonStyle } from 'discord.js';

export const RESET_THROTTLE_MS = 10 * 60 * 1000;
export const CONFIRM_WORD = 'RESET';
export const RESET_RATE_KEY = 'server-reset';
export const RESET_WORD_MODAL = 'reset:confirm';

export function isConfirmWord(input) {
  return String(input ?? '').trim().toUpperCase() === CONFIRM_WORD;
}

function allChannels(guild) {
  return [...(guild?.channels?.cache?.values?.() ?? [])];
}

function allRoles(guild) {
  return [...(guild?.roles?.cache?.values?.() ?? [])];
}

// What goes, what stays and what comes back. A pure function: no Discord call.
export function buildResetPlan(guild, manifest, guildId = guild?.id) {
  const channels = allChannels(guild);
  const roles = allRoles(guild);
  const everyoneId = guild?.roles?.everyone?.id;
  // v1.10.0: the voice room is a room of the layout too, so a reset removes it.
  const text = channels.filter(
    (channel) => channel.type === ChannelType.GuildText || channel.type === ChannelType.GuildVoice,
  );
  const categories = channels.filter((channel) => channel.type === ChannelType.GuildCategory);

  const remove = { channels: [], categories: [], roles: [] };
  const protectedRoles = [];

  for (const entry of manifest?.entries?.(guildId, 'channels') ?? []) {
    const found = text.find((channel) => String(channel.id) === String(entry.id));
    if (found) remove.channels.push({ name: found.name, id: String(found.id) });
  }
  for (const entry of manifest?.entries?.(guildId, 'categories') ?? []) {
    const found = categories.find((channel) => String(channel.id) === String(entry.id));
    if (found) remove.categories.push({ name: found.name, id: String(found.id) });
  }
  for (const entry of manifest?.entries?.(guildId, 'roles') ?? []) {
    const found = roles.find((role) => String(role.id) === String(entry.id));
    if (!found) continue;
    if (found.managed || found.id === everyoneId || found.name === '@everyone') {
      protectedRoles.push(found.name);
      continue;
    }
    remove.roles.push({ name: found.name, id: String(found.id) });
  }

  const goneChannels = new Set(remove.channels.map((entry) => entry.id));
  const goneCategories = new Set(remove.categories.map((entry) => entry.id));
  const goneRoles = new Set(remove.roles.map((entry) => entry.id));

  const kept = {
    channels: text.filter((channel) => !goneChannels.has(String(channel.id))).length,
    categories: categories.filter((channel) => !goneCategories.has(String(channel.id))).length,
    roles: roles.filter((role) => !goneRoles.has(String(role.id)) && role.id !== everyoneId && role.name !== '@everyone').length,
  };

  const create = {
    channels: LAYOUT.channels.filter((def) => !remove.channels.some((entry) => entry.name === def.name)).map((def) => def.name),
    categories: LAYOUT.categories.filter((def) => !remove.categories.some((entry) => entry.name === def.name)).map((def) => def.name),
    roles: LAYOUT.roles.filter((def) => !remove.roles.some((entry) => entry.name === def.name)).map((def) => def.name),
  };

  return {
    remove,
    kept,
    create,
    protectedRoles,
    total: remove.channels.length + remove.categories.length + remove.roles.length,
    missing: (manifest?.entries?.(guildId, 'channels') ?? []).length - remove.channels.length,
  };
}

// True when a reset already ran inside the last ten minutes.
export function resetThrottle(store, guildId, now = Date.now()) {
  const last = Number(store?.rateAt?.(guildId, RESET_RATE_KEY) ?? 0);
  const left = last > 0 ? Math.max(0, RESET_THROTTLE_MS - (now - last)) : 0;
  return { blocked: left > 0, leftMs: left, minutes: Math.max(1, Math.ceil(left / 60_000)) };
}

export function planLines(plan, lang = 'en') {
  const names = (list) => (list.length === 0 ? t(lang, 'reset.none') : list.map((entry) => `\u2022 ${entry.name ?? entry}`).join('\n'));
  return {
    remove: [names(plan.remove.channels), names(plan.remove.categories), names(plan.remove.roles)],
    keep: t(lang, 'reset.keepLine', {
      channels: plan.kept.channels,
      categories: plan.kept.categories,
      roles: plan.kept.roles,
    }),
    create: t(lang, 'reset.createLine', {
      channels: plan.create.channels.length,
      categories: plan.create.categories.length,
      roles: plan.create.roles.length,
    }),
  };
}

// The card that shows the plan before anything happens.
export function resetPlanSpec(lang, plan, pageId = null) {
  const lines = planLines(plan, lang);
  return {
    lang,
    image: 'support',
    picture: 'small',
    ephemeral: true,
    pages: [
      page({
        title: t(lang, 'reset.title'),
        intro: t(lang, 'reset.intro'),
        sections: [
          section(t(lang, 'reset.fieldRemoveChannels'), lines.remove[0]),
          section(t(lang, 'reset.fieldRemoveCategories'), lines.remove[1]),
          section(t(lang, 'reset.fieldRemoveRoles'), lines.remove[2]),
          section(t(lang, 'reset.fieldKeep'), lines.keep),
          section(t(lang, 'reset.fieldCreate'), lines.create),
        ],
      }),
    ],
    buttons: pageId
      ? [
          buttonRow(
            actionButton(`reset:dry:${pageId}`, t(lang, 'reset.dry'), ButtonStyle.Secondary),
            actionButton(`reset:go:${pageId}`, t(lang, 'reset.go'), ButtonStyle.Danger),
          ),
        ]
      : [],
  };
}

// The card after the reset: what went, what stayed, what is back.
export function resetReportSpec(lang, result) {
  const removed = result.removed ?? { channels: 0, categories: 0, roles: 0 };
  const created = Array.isArray(result.created) ? result.created : [];
  return {
    lang,
    image: 'support',
    picture: 'small',
    ephemeral: true,
    pages: [
      page({
        title: t(lang, 'reset.doneTitle'),
        intro: result.errors?.length ? t(lang, 'reset.doneIntroErrors', { count: result.errors.length }) : t(lang, 'reset.doneIntro'),
        sections: [
          section(t(lang, 'reset.fieldRemoved'), t(lang, 'reset.removedLine', { channels: removed.channels, categories: removed.categories, roles: removed.roles })),
          section(t(lang, 'reset.fieldKept'), t(lang, 'reset.keepLine', result.kept ?? { channels: 0, categories: 0, roles: 0 })),
          section(t(lang, 'reset.fieldCreated'), created.length === 0 ? t(lang, 'reset.none') : created.map((name) => `\u2022 ${name}`).join('\n').slice(0, 900)),
        ],
      }),
    ],
  };
}

export function resetWordModal(lang, guildId) {
  return {
    custom_id: `${RESET_WORD_MODAL}:${guildId}`,
    title: t(lang, 'reset.confirmTitle').slice(0, 45),
    components: [
      {
        type: 1,
        components: [
          {
            type: 4,
            custom_id: 'word',
            label: t(lang, 'reset.wordLabel').slice(0, 45),
            style: 1,
            min_length: 3,
            max_length: 10,
            required: true,
            placeholder: CONFIRM_WORD,
          },
        ],
      },
    ],
  };
}

// Removes only manifest objects, then rebuilds the default layout.
export async function performReset(guild, options = {}) {
  const { store, manifest, lang = 'en', botUserId = '', withIcon = false, setup = setupGuild } = options;
  const plan = buildResetPlan(guild, manifest, guild.id);
  const removed = { channels: 0, categories: 0, roles: 0 };
  const errors = [];

  const drop = async (kind, list, label) => {
    for (const entry of list) {
      try {
        const found =
          kind === 'roles'
            ? guild.roles?.cache?.get?.(entry.id)
            : guild.channels?.cache?.get?.(entry.id);
        if (!found?.delete) throw new Error(`${label} ${entry.name} is gone`);
        await found.delete('Uplift server reset');
        manifest?.forget?.(guild.id, kind, entry.name);
        removed[kind] += 1;
      } catch (error) {
        errors.push(`${label} ${entry.name}: ${error?.message ?? error}`);
        logError(`reset ${label}`, error);
      }
    }
  };

  await drop('channels', plan.remove.channels, 'channel');
  await drop('categories', plan.remove.categories, 'category');
  await drop('roles', plan.remove.roles, 'role');

  let summary = null;
  try {
    summary = await setup(guild, { store, manifest, botUserId, lang, withIcon });
  } catch (error) {
    errors.push(`rebuild: ${error?.message ?? error}`);
    logError('reset rebuild', error);
  }

  store?.setResetAt?.(guild.id, Date.now());

  return {
    removed,
    kept: plan.kept,
    created: summary?.created ?? [],
    errors: [...errors, ...(summary?.errors ?? [])],
    plan,
  };
}

export { LAYOUT };

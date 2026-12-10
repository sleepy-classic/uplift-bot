// First-start setup. Idempotent: it only creates what is missing, edits a card
// that changed, and never posts the same card twice.
// Everything it needs from Discord goes through a small set of guild/channel
// methods, so the dry test can run it against a fake guild.

import fs from 'node:fs';
import { ChannelType, PermissionFlagsBits } from 'discord.js';
import { t } from './i18n.js';
import { logError, logWarn } from './logger.js';
import { ensureAssets } from './ui/assets.js';
import { postFile } from './features/post-sync.js';
import { ensureStatsPanel } from './features/live-stats.js';
import { ensureWallPanel } from './features/wall.js';
import {
  BANNER_PATH,
  ICON_PATH,
  buildPost,
  sectionHeader,
  ANNOUNCEMENT_TEXT,
  WELCOME_TEXT,
} from './ui/posts.js';

export { WELCOME_TEXT, ANNOUNCEMENT_TEXT };

export const LAYOUT = {
  roles: [
    { key: 'member', name: 'Member', color: 0x5865f2, mentionable: true, hoist: false },
    {
      key: 'admin',
      name: 'Admin',
      color: 0xeb459e,
      mentionable: true,
      hoist: true,
      // Only rights the bot has itself. No Administrator: the owner already has every right.
      permissions: [
        PermissionFlagsBits.ManageGuild,
        PermissionFlagsBits.ManageMessages,
        PermissionFlagsBits.ManageChannels,
        PermissionFlagsBits.ManageThreads,
        PermissionFlagsBits.KickMembers,
        PermissionFlagsBits.BanMembers,
        PermissionFlagsBits.ModerateMembers,
      ],
    },
    { key: 'ping', name: 'Ping me', color: 0x99aab5, mentionable: false, hoist: false },
    { key: 'owner', name: 'Site owner', color: 0xc08a2e, mentionable: false, hoist: false },
    { key: 'designer', name: 'Designer', color: 0xb04a3f, mentionable: false, hoist: false },
    { key: 'developer', name: 'Developer', color: 0x4f8a5b, mentionable: false, hoist: false },
    { key: 'looking', name: 'Just looking', color: 0x82622a, mentionable: false, hoist: false },
  ],
  categories: [
    { key: 'start', name: 'Start Here', staffOnly: false },
    { key: 'uplift', name: 'Uplift', staffOnly: false },
    { key: 'community', name: 'Community', staffOnly: false },
    { key: 'staff', name: 'Staff', staffOnly: true },
  ],
  channels: [
    {
      name: 'welcome',
      category: 'start',
      readOnly: true,
      postKey: 'welcome',
      section: 'start',
      topicKey: 'welcome',
    },
    {
      name: 'rules',
      category: 'start',
      readOnly: true,
      postKey: 'rules',
      section: 'start',
      topicKey: 'rules',
    },
    {
      name: 'announcements',
      category: 'start',
      readOnly: true,
      postKey: 'announcement',
      section: 'start',
      topicKey: 'announcements',
    },
    {
      name: 'show-your-site',
      category: 'uplift',
      postKey: 'showSite',
      section: 'uplift',
      topicKey: 'showYourSite',
    },
    {
      name: 'design-talk',
      category: 'uplift',
      postKey: 'design',
      section: 'uplift',
      topicKey: 'designTalk',
    },
    { name: 'help', category: 'uplift', postKey: 'help', section: 'uplift', topicKey: 'help' },
    { name: 'bugs', category: 'uplift', postKey: 'bugs', section: 'uplift', topicKey: 'bugs' },
    // v1.9.0: the live dashboard and the wall each hold one pinned panel.
    { name: 'stats', category: 'uplift', readOnly: true, topicKey: 'stats' },
    { name: 'wall', category: 'uplift', topicKey: 'wall' },
    {
      name: 'general',
      category: 'community',
      postKey: 'pingRole',
      section: 'community',
      topicKey: 'general',
    },
    { name: 'mod-log', category: 'staff', staffOnly: true, topicKey: 'modLog' },
    { name: 'applications', category: 'staff', staffOnly: true, topicKey: 'applications' },
  ],
};

export function findInCache(cache, name) {
  if (!cache?.values) return null;
  const wanted = String(name).toLowerCase();
  for (const item of cache.values()) {
    if (typeof item?.name === 'string' && item.name.toLowerCase() === wanted) return item;
  }
  return null;
}

export async function findChannel(guild, name) {
  const cached = findInCache(guild?.channels?.cache, name);
  if (cached) return cached;
  try {
    const fetched = await guild.channels.fetch();
    return findInCache(fetched, name);
  } catch {
    return null;
  }
}

export function findRole(guild, name) {
  return findInCache(guild?.roles?.cache, name);
}

// Main entry. Returns a summary so the caller can log what happened.
export async function setupGuild(guild, options = {}) {
  const { store, manifest = null, botUserId = '', lang: forcedLang = null, log = () => {}, withIcon = true } = options;
  const lang = forcedLang ?? store?.language?.(guild.id) ?? 'en';
  const summary = {
    created: [],
    edited: [],
    skipped: [],
    errors: [],
    posts: [],
    channels: {},
    roles: {},
    icon: { status: 'skipped', detail: '' },
  };

  const safe = async (label, work) => {
    try {
      return await work();
    } catch (error) {
      summary.errors.push(`${label}: ${error?.message ?? error}`);
      logError(`setup ${label}`, error);
      return null;
    }
  };

  // The pictures are drawn here if the checkout does not carry them yet.
  await safe('draw the pictures', async () => ensureAssets());

  const everyoneId = guild.roles?.everyone?.id ?? guild.id;
  const ctx = { everyoneId, botUserId, adminRoleId: null };

  // v1.8.0: the graph of what the setup made lives in the manifest. On the first
  // run with an empty manifest, objects that match the layout exactly are adopted,
  // so a reset can remove them later. Nothing else is ever adopted.
  const adoptExisting = Boolean(
    manifest &&
      store?.meta &&
      !store.meta(guild.id)['manifest.adopted'] &&
      Object.values(manifest.summary(guild.id)).every((count) => count === 0),
  );

  await safe('fetch roles', () => guild.roles?.fetch?.());
  await safe('fetch channels', () => guild.channels?.fetch?.());

  // 1) Roles ---------------------------------------------------------------
  for (const def of LAYOUT.roles) {
    const existing = findRole(guild, def.name);
    if (existing) {
      summary.skipped.push(`role ${def.name}`);
      summary.roles[def.key] = existing;
      if (def.key === 'admin') ctx.adminRoleId = existing.id;
      if (adoptExisting) manifest.record(guild.id, 'roles', { name: def.name, id: existing.id });
      continue;
    }
    const created = await safe(`create role ${def.name}`, () =>
      guild.roles.create({
        name: def.name,
        colors: { primaryColor: def.color },
        hoist: Boolean(def.hoist),
        mentionable: Boolean(def.mentionable),
        permissions: def.permissions ?? undefined,
        reason: 'Uplift setup',
      }),
    );
    if (created) {
      summary.created.push(`role ${def.name}`);
      summary.roles[def.key] = created;
      if (def.key === 'admin') ctx.adminRoleId = created.id;
      manifest?.record?.(guild.id, 'roles', { name: def.name, id: created.id });
    }
  }

  // 2) Categories ----------------------------------------------------------
  const categories = new Map();
  for (const def of LAYOUT.categories) {
    const existing = findInCache(guild.channels?.cache, def.name);
    if (existing && existing.type === ChannelType.GuildCategory) {
      categories.set(def.key, existing);
      summary.skipped.push(`category ${def.name}`);
      if (adoptExisting) manifest.record(guild.id, 'categories', { name: def.name, id: existing.id });
      continue;
    }
    const created = await safe(`create category ${def.name}`, () =>
      guild.channels.create({
        name: def.name,
        type: ChannelType.GuildCategory,
        permissionOverwrites: categoryOverwrites(def, ctx),
        reason: 'Uplift setup',
      }),
    );
    if (created) {
      categories.set(def.key, created);
      summary.created.push(`category ${def.name}`);
      manifest?.record?.(guild.id, 'categories', { name: def.name, id: created.id });
    }
  }

  // 3) Text channels, and the topic line that matches the card ------------
  for (const def of LAYOUT.channels) {
    let channel = findInCache(guild.channels?.cache, def.name);
    if (!channel) {
      channel = await safe(`create #${def.name}`, () =>
        guild.channels.create({
          name: def.name,
          type: ChannelType.GuildText,
          parent: categories.get(def.category)?.id,
          topic: topicFor(lang, def),
          permissionOverwrites: channelOverwrites(def, ctx),
          reason: 'Uplift setup',
        }),
      );
      if (channel) {
        summary.created.push(`#${def.name}`);
        manifest?.record?.(guild.id, 'channels', { name: def.name, id: channel.id });
      }
    } else {
      summary.skipped.push(`#${def.name}`);
      // Adoption needs the exact topic line too: a member channel with the same
      // name but another topic stays out of the manifest and is never removed.
      if (adoptExisting && (!def.topicKey || channel.topic === topicFor(lang, def))) {
        manifest.record(guild.id, 'channels', { name: def.name, id: channel.id });
      }
    }
    if (!channel) continue;
    summary.channels[def.name] = channel;

    const wanted = topicFor(lang, def);
    if (wanted && channel.topic !== wanted && channel.setTopic) {
      const changed = await safe(`topic #${def.name}`, () => channel.setTopic(wanted, 'Uplift setup'));
      if (changed !== null) summary.edited.push(`topic in #${def.name}`);
    }
  }

  // 4) The pinned cards, one per channel, plus the small section header ----
  const statsUrl = summary.channels.stats
    ? `https://discord.com/channels/${guild.id}/${summary.channels.stats.id}`
    : null;
  for (const def of LAYOUT.channels) {
    const channel = summary.channels[def.name];
    if (!channel || !def.postKey) continue;
    const payload = buildPost(def.postKey, lang, { statsUrl });
    const card = await safe(`card in #${def.name}`, () =>
      postFile(channel, guild.id, def.postKey, payload, {
        summary,
        store,
        label: `card in #${def.name}`,
        pin: true,
      }),
    );
    if (card) {
      summary.posts.push({
        key: def.postKey,
        channel: def.name,
        id: card.id,
        image: Boolean(payload.embeds?.[0]?.image),
        components: (payload.components ?? []).length,
      });
    }

    if (def.section) {
      const header = {
        content: sectionHeader(lang, def.section),
        embeds: [],
        components: [],
        files: [],
      };
      await safe(`header in #${def.name}`, () =>
        postFile(channel, guild.id, `${def.postKey}.header`, header, {
          summary,
          store,
          label: `header in #${def.name}`,
        }),
      );
    }

    if (def.postKey === 'pingRole' && card?.react && !card.reactions?.cache?.has?.('🔔')) {
      await card.react('🔔').catch((error) => logError('ping role reaction', error));
    }
  }

  // 4b) The live panel in #stats and the wall panel in #wall. Both live in one
  // message each: a second run edits that message and never posts another.
  if (summary.channels.stats) {
    const view = { status: 'warm', data: null, history: store?.live?.(guild.id)?.history ?? [] };
    await safe('stats panel', () => ensureStatsPanel(summary.channels.stats, { store, lang, view }));
  }
  if (summary.channels.wall) {
    await safe('wall panel', () =>
      ensureWallPanel(summary.channels.wall, {
        store,
        lang,
        sites: store?.meta?.(guild.id)?.['wall.sites'] ?? [],
      }),
    );
  }

  // 5) The server icon. A banner needs boost level 2, so we do not touch it.
  if (withIcon && guild.setIcon) {
    if (!fs.existsSync(ICON_PATH)) {
      summary.icon = { status: 'skipped', detail: 'docs/assets/icon.png is missing' };
    } else {
      try {
        await guild.setIcon(ICON_PATH, 'Uplift setup');
        summary.icon = { status: 'set', detail: 'docs/assets/icon.png' };
      } catch (error) {
        summary.icon = { status: 'refused', detail: error?.message ?? String(error) };
        logWarn('Setup could not set the server icon. The owner can set it by hand.');
      }
    }
  }

  if (adoptExisting) {
    store.setMeta(guild.id, 'manifest.adopted', Date.now());
    summary.adopted = manifest.summary(guild.id);
  }

  log(
    `Setup: ${summary.created.length} created, ${summary.edited.length} edited, ${summary.skipped.length} already there.`,
  );
  if (summary.errors.length > 0) {
    logWarn(`Setup finished with ${summary.errors.length} problem(s): ${summary.errors.join(' | ')}`);
  }
  return summary;
}

function topicFor(lang, def) {
  return def.topicKey ? t(lang, `topics.${def.topicKey}`) : '';
}

function categoryOverwrites(def, ctx) {
  if (!def.staffOnly) return [];
  const overwrites = [{ id: ctx.everyoneId, deny: [PermissionFlagsBits.ViewChannel] }];
  if (ctx.adminRoleId) {
    overwrites.push({
      id: ctx.adminRoleId,
      allow: [
        PermissionFlagsBits.ViewChannel,
        PermissionFlagsBits.SendMessages,
        PermissionFlagsBits.ReadMessageHistory,
        PermissionFlagsBits.ManageMessages,
      ],
    });
  }
  if (ctx.botUserId) overwrites.push(botOverwrite(ctx.botUserId));
  return overwrites;
}

function channelOverwrites(def, ctx) {
  if (def.staffOnly) return categoryOverwrites({ staffOnly: true }, ctx);
  if (!def.readOnly) return [];
  const overwrites = [{ id: ctx.everyoneId, deny: [PermissionFlagsBits.SendMessages] }];
  if (ctx.botUserId) overwrites.push(botOverwrite(ctx.botUserId));
  return overwrites;
}

function botOverwrite(botUserId) {
  return {
    id: botUserId,
    allow: [
      PermissionFlagsBits.ViewChannel,
      PermissionFlagsBits.SendMessages,
      PermissionFlagsBits.EmbedLinks,
      PermissionFlagsBits.ReadMessageHistory,
      PermissionFlagsBits.ManageMessages,
      PermissionFlagsBits.AddReactions,
    ],
  };
}

export function hasCustomId(message, customId) {
  try {
    return JSON.stringify(message?.components ?? []).includes(customId);
  } catch {
    return false;
  }
}

export { BANNER_PATH, ICON_PATH };

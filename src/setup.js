// First-start setup. Idempotent: it only creates what is missing, edits a card
// that changed, and never posts the same card twice.
// Everything it needs from Discord goes through a small set of guild/channel
// methods, so the dry test can run it against a fake guild.

import fs from 'node:fs';
import { ChannelType, PermissionFlagsBits } from 'discord.js';
import { t } from './i18n.js';
import { logError, logWarn } from './logger.js';
import { card as sectionCard } from './ui/embeds.js';
import { ensureAssets } from './ui/assets.js';
import { ensureHeader } from './ui/header.js';
import { postFile } from './features/post-sync.js';
import { ensureStatsPanel } from './features/live-stats.js';
import { ensureWallPanel } from './features/wall.js';
// Piece 41: the one main panel, posted once and edited on every boot.
import { ensureMainPanel } from './features/main-panel.js';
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
  // v1.10.0: four categories, in the order the server reads.
  // `from` is the old default name: an owned category is renamed, never doubled.
  categories: [
    { key: 'support', name: 'Support', from: 'Start Here', staffOnly: false },
    { key: 'uplift', name: 'Uplift', staffOnly: false },
    { key: 'community', name: 'Community', staffOnly: false },
    { key: 'staff', name: 'Staff', staffOnly: true },
  ],
  // The order here is the order Discord shows: support, uplift, community, staff.
  // `from` names the 1.9.0 room this one replaces, so the bot renames its own
  // room instead of posting a second one.
  channels: [
    // ---------------------------------------------------------------- SUPPORT
    // Piece 41: one room holds the one panel of the whole bot.
    { name: 'panel', category: 'support', readOnly: true, topicKey: 'panel' },
    {
      name: 'start-here',
      category: 'support',
      from: 'welcome',
      readOnly: true,
      postKey: 'welcome',
      section: 'support',
      topicKey: 'startHere',
    },
    {
      name: 'rules',
      category: 'support',
      readOnly: true,
      postKey: 'rules',
      topicKey: 'rules',
    },
    {
      name: 'announcements',
      category: 'support',
      readOnly: true,
      postKey: 'announcement',
      topicKey: 'announcements',
    },
    {
      name: 'changelog',
      category: 'support',
      readOnly: true,
      postKey: 'changelog',
      topicKey: 'changelog',
    },
    {
      name: 'support',
      category: 'support',
      from: 'help',
      postKey: 'help',
      section: 'support',
      topicKey: 'support',
    },
    { name: 'ask-the-assistant', category: 'support', postKey: 'askAssistant', topicKey: 'askAssistant' },
    { name: 'open-a-ticket', category: 'support', postKey: 'ticket', topicKey: 'ticket' },
    { name: 'faq', category: 'support', readOnly: true, postKey: 'faq', topicKey: 'faq' },
    // ----------------------------------------------------------------- UPLIFT
    { name: 'uplift', category: 'uplift', postKey: 'uplift', section: 'uplift', topicKey: 'uplift' },
    { name: 'wall', category: 'uplift', topicKey: 'wall' },
    // v1.9.0: the live dashboard holds one pinned panel and nothing else.
    { name: 'stats', category: 'uplift', readOnly: true, topicKey: 'stats' },
    { name: 'demos', category: 'uplift', readOnly: true, postKey: 'demos', topicKey: 'demos' },
    { name: 'styles', category: 'uplift', readOnly: true, postKey: 'styles', topicKey: 'styles' },
    // -------------------------------------------------------------- COMMUNITY
    {
      name: 'general',
      category: 'community',
      postKey: 'pingRole',
      section: 'community',
      topicKey: 'general',
    },
    { name: 'introduce-yourself', category: 'community', postKey: 'introduce', topicKey: 'introduce' },
    { name: 'design-talk', category: 'community', postKey: 'design', topicKey: 'designTalk' },
    { name: 'show-your-site', category: 'community', postKey: 'showSite', topicKey: 'showYourSite' },
    { name: 'off-topic', category: 'community', postKey: 'offTopic', topicKey: 'offTopic' },
    { name: 'Lounge', category: 'community', type: 'voice', topicKey: 'lounge' },
    // ------------------------------------------------------------------ STAFF
    { name: 'mod-log', category: 'staff', staffOnly: true, topicKey: 'modLog' },
    { name: 'applications', category: 'staff', staffOnly: true, topicKey: 'applications' },
    { name: 'reports', category: 'staff', staffOnly: true, postKey: 'reports', topicKey: 'reports' },
    // v1.10.0: #bugs sits with the team, but a member can still read and write it.
    { name: 'bugs', category: 'staff', staffOnly: true, open: true, postKey: 'bugs', topicKey: 'bugs' },
    { name: 'staff-notes', category: 'staff', staffOnly: true, postKey: 'staffNotes', topicKey: 'staffNotes' },
    { name: 'team-chat', category: 'staff', staffOnly: true, postKey: 'teamChat', topicKey: 'teamChat' },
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

// A channel by name, never a category that happens to share the name.
// v1.10.0: the category "Support" and the room "#support" are two things.
export function findChannelIn(cache, name, types = null) {
  if (!cache?.values) return null;
  const wanted = String(name).toLowerCase();
  for (const item of cache.values()) {
    if (item?.type === ChannelType.GuildCategory) continue;
    // v1.10.0: the voice room "General" is not the room #general.
    if (types && !types.includes(item?.type)) continue;
    if (typeof item?.name === 'string' && item.name.toLowerCase() === wanted) return item;
  }
  return null;
}

export async function findChannel(guild, name) {
  const cached = findChannelIn(guild?.channels?.cache, name);
  if (cached) return cached;
  try {
    const fetched = await guild.channels.fetch();
    return findChannelIn(fetched, name);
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
  // v1.26.0: the header picture ships with the repo; this fills a gap only.
  await safe('draw the header picture', async () => ensureHeader());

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
  // v1.10.0: only a category counts here. "Support" as a category and "#support"
  // as a room share a name, and matching the room would build a new category
  // on every start.
  const findCategoryIn = (name) => {
    const wanted = String(name).toLowerCase();
    for (const item of guild.channels?.cache?.values?.() ?? []) {
      if (item?.type === ChannelType.GuildCategory && item.name?.toLowerCase() === wanted) return item;
    }
    return null;
  };
  const categories = new Map();
  for (const def of LAYOUT.categories) {
    let existing = findCategoryIn(def.name);
    // v1.10.0: the old default category is renamed, so no second one appears.
    if (!existing && def.from) {
      const older = findCategoryIn(def.from);
      if (older && older.setName) {
        existing = await safe(`rename category ${def.from}`, async () => {
          await older.setName(def.name, 'Uplift 1.10.0 layout');
          return older;
        });
        if (existing) {
          summary.edited.push(`category ${def.from} → ${def.name}`);
          manifest?.forget?.(guild.id, 'categories', def.from);
          manifest?.record?.(guild.id, 'categories', { name: def.name, id: existing.id });
        }
      }
    }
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
  const TextTypes = [ChannelType.GuildText, ChannelType.GuildAnnouncement];
  const kindsFor = (def) => (def.type === 'voice' ? [ChannelType.GuildVoice] : TextTypes);

  for (const def of LAYOUT.channels) {
    let channel = findChannelIn(guild.channels?.cache, def.name, kindsFor(def));
    // v1.10.0: a room that only changed its name keeps its id, its pins and its card.
    if (!channel && def.from) {
      // A room with the old name is renamed in place, never doubled. Renaming
      // removes nothing, so a manifest that lost the id cannot make a mess here.
      const older = findChannelIn(guild.channels?.cache, def.from, kindsFor(def));
      if (older && older.setName) {
        channel = await safe(`rename #${def.from}`, async () => {
          await older.setName(def.name, 'Uplift 1.10.0 layout');
          return older;
        });
        if (channel) {
          summary.edited.push(`#${def.from} → #${def.name}`);
          manifest?.forget?.(guild.id, 'channels', def.from);
          manifest?.record?.(guild.id, 'channels', { name: def.name, id: channel.id });
        }
      }
    }
    if (!channel) {
      const voice = def.type === 'voice';
      channel = await safe(`create #${def.name}`, () =>
        guild.channels.create({
          name: def.name,
          type: voice ? ChannelType.GuildVoice : ChannelType.GuildText,
          parent: categories.get(def.category)?.id,
          topic: voice ? undefined : topicFor(lang, def),
          permissionOverwrites: voice ? [] : channelOverwrites(def, ctx),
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

    // v1.10.0: a room that changed category is moved, never rebuilt.
    const parent = categories.get(def.category);
    if (parent && channel.parentId !== parent.id && channel.setParent) {
      const moved = await safe(`move #${def.name}`, () => channel.setParent(parent.id, { lockPermissions: false }));
      if (moved) summary.edited.push(`moved #${def.name} to ${parent.name}`);
    }

    // v1.10.0: #bugs sits in the Staff category and stays open to members.
    if (def.open && channel.permissionOverwrites?.edit) {
      await safe(`open #${def.name}`, () =>
        channel.permissionOverwrites.edit(
          ctx.everyoneId,
          {
            ViewChannel: true,
            SendMessages: true,
            ReadMessageHistory: true,
          },
          { reason: 'Uplift setup' },
        ),
      );
    }

    if (def.type === 'voice') continue;
    const wanted = topicFor(lang, def);
    if (wanted && channel.topic !== wanted && channel.setTopic) {
      const changed = await safe(`topic #${def.name}`, () => channel.setTopic(wanted, 'Uplift setup'));
      if (changed !== null) summary.edited.push(`topic in #${def.name}`);
    }
  }

  // 3b) Reading order: the categories in layout order, the rooms in card order.
  for (const [index, def] of LAYOUT.categories.entries()) {
    const category = categories.get(def.key);
    if (category && category.position !== index && category.setPosition) {
      const moved = await safe(`order category ${def.name}`, () => category.setPosition(index));
      if (moved !== null) summary.edited.push(`order: ${def.name} at ${index + 1}`);
    }
  }
  for (const def of LAYOUT.channels) {
    const channel = summary.channels[def.name];
    if (!channel || !channel.setPosition) continue;
    const siblings = LAYOUT.channels.filter((entry) => entry.category === def.category && (entry.type === 'voice') === (def.type === 'voice'));
    const index = siblings.findIndex((entry) => entry.name === def.name);
    if (channel.position !== index) {
      await safe(`order #${def.name}`, () => channel.setPosition(index));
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
      // v1.30.0: the section header is one short card, never plain text.
      const header = {
        embeds: [sectionCard({ lang, title: t(lang, `posts.section.${def.section}`) })],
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
  // Piece 41: the main panel in #panel. One message, edited and never doubled.
  if (summary.channels.panel) {
    const result = await safe('main panel', () =>
      ensureMainPanel(summary.channels.panel, { store, guildId: guild.id, lang }),
    );
    if (result?.status === 'posted') summary.created.push('main panel in #panel');
    else if (result?.status === 'edited') summary.edited.push('main panel in #panel');
    else if (result?.status === 'skipped') summary.skipped.push('main panel in #panel');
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
  // v1.10.0: a staff room the members may still read and write, such as #bugs.
  if (def.open) {
    const overwrites = [
      {
        id: ctx.everyoneId,
        allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory],
      },
    ];
    if (ctx.botUserId) overwrites.push(botOverwrite(ctx.botUserId));
    return overwrites;
  }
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

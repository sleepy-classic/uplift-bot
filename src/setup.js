// First-start setup. Idempotent: it only creates what is missing and never posts twice.
// Everything it needs from Discord goes through a small set of guild/channel methods,
// so the dry test can run it against a fake guild.

import { ChannelType, PermissionFlagsBits } from 'discord.js';
import { t } from './i18n.js';
import { card } from './ui/embeds.js';
import { logError, logWarn } from './logger.js';

export const WELCOME_TEXT = `Welcome to Uplift.
We make websites look better and work better.
Post your site in #show-your-site. We will check it and tell you the score.
Ask anything in #help. We answer fast.
Talk design in #design-talk.
Report problems in #bugs.
Be kind. No spam. Enjoy.`;

export const ANNOUNCEMENT_TEXT = `Uplift is open.
Send a link to your site. We check it in under a minute.
You get a score out of 100 and a clear list of what to fix.
Then we build the new version for you.
Free to look: https://uplift-nro00c.freebuff.site
Try it and tell us what you think.`;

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
  ],
  categories: [
    { key: 'start', name: 'Start Here', staffOnly: false },
    { key: 'uplift', name: 'Uplift', staffOnly: false },
    { key: 'community', name: 'Community', staffOnly: false },
    { key: 'staff', name: 'Staff', staffOnly: true },
  ],
  channels: [
    { name: 'welcome', category: 'start', readOnly: true, topic: 'Start here. Rules and first steps.' },
    { name: 'rules', category: 'start', readOnly: true, topic: 'Short rules. Follow them and enjoy.' },
    { name: 'announcements', category: 'start', readOnly: true, topic: 'News from Uplift.' },
    { name: 'show-your-site', category: 'uplift', topic: 'Post your link. We score it out of 100.' },
    { name: 'design-talk', category: 'uplift', topic: 'Type, color, layout. Talk about it.' },
    { name: 'help', category: 'uplift', topic: 'Ask anything. Press "Get help" for a private thread.' },
    { name: 'bugs', category: 'uplift', topic: 'Something broken? Tell us here.' },
    { name: 'general', category: 'community', topic: 'Talk about anything.' },
    { name: 'mod-log', category: 'staff', staffOnly: true, topic: 'Every mod action lands here.' },
  ],
};

const BUTTON_HELP = 'help:open';
const BUTTON_PING_ROLE = 'pingrole:toggle';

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
  const { store, botUserId = '', lang: forcedLang = null, log = () => {} } = options;
  const lang = forcedLang ?? store?.language?.(guild.id) ?? 'en';
  const summary = { created: [], reused: [], posts: [], errors: [], channels: {}, roles: {} };

  const safe = async (label, work) => {
    try {
      return await work();
    } catch (error) {
      summary.errors.push(`${label}: ${error?.message ?? error}`);
      logError(`setup ${label}`, error);
      return null;
    }
  };

  const everyoneId = guild.roles?.everyone?.id ?? guild.id;
  const ctx = { everyoneId, botUserId, adminRoleId: null };

  await safe('fetch roles', () => guild.roles?.fetch?.());
  await safe('fetch channels', () => guild.channels?.fetch?.());

  // 1) Roles ---------------------------------------------------------------
  for (const def of LAYOUT.roles) {
    const existing = findRole(guild, def.name);
    if (existing) {
      summary.reused.push(`role ${def.name}`);
      summary.roles[def.key] = existing;
      if (def.key === 'admin') ctx.adminRoleId = existing.id;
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
    }
  }

  // 2) Categories ----------------------------------------------------------
  const categories = new Map();
  for (const def of LAYOUT.categories) {
    const existing = findInCache(guild.channels?.cache, def.name);
    if (existing && existing.type === ChannelType.GuildCategory) {
      categories.set(def.key, existing);
      summary.reused.push(`category ${def.name}`);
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
    }
  }

  // 3) Text channels -------------------------------------------------------
  for (const def of LAYOUT.channels) {
    const existing = findInCache(guild.channels?.cache, def.name);
    if (existing) {
      summary.channels[def.name] = existing;
      summary.reused.push(`#${def.name}`);
      continue;
    }
    const created = await safe(`create #${def.name}`, () =>
      guild.channels.create({
        name: def.name,
        type: ChannelType.GuildText,
        parent: categories.get(def.category)?.id,
        topic: def.topic,
        permissionOverwrites: channelOverwrites(def, ctx),
        reason: 'Uplift setup',
      }),
    );
    if (created) {
      summary.channels[def.name] = created;
      summary.created.push(`#${def.name}`);
    }
  }

  // 4) Pinned texts and interactive posts ---------------------------------
  const welcomeChannel = summary.channels.welcome;
  if (welcomeChannel) {
    await safe('post #welcome', () =>
      ensurePost({
        guild,
        store,
        channel: welcomeChannel,
        key: 'welcome',
        payload: { content: WELCOME_TEXT },
        matcher: (message) => String(message.content ?? '').startsWith('Welcome to Uplift.'),
        summary,
        log,
      }),
    );
  }

  const announceChannel = summary.channels.announcements;
  if (announceChannel) {
    await safe('post #announcements', () =>
      ensurePost({
        guild,
        store,
        channel: announceChannel,
        key: 'announcement',
        payload: { content: ANNOUNCEMENT_TEXT, allowedMentions: { parse: [] } },
        matcher: (message) => String(message.content ?? '').startsWith('Uplift is open.'),
        summary,
        log,
      }),
    );
  }

  const rulesChannel = summary.channels.rules;
  if (rulesChannel) {
    await safe('post #rules', () =>
      ensurePost({
        guild,
        store,
        channel: rulesChannel,
        key: 'rules',
        payload: {
          embeds: [
            card({
              lang: 'en',
              title: `${t('en', 'rules.title')} · ${t('de', 'rules.title')}`,
              intro: t('en', 'rules.intro'),
              fields: [
                {
                  name: `${t('en', 'welcome.rulesTitle')} · ${t('de', 'welcome.rulesTitle')}`,
                  value: `**EN**\n${t('en', 'welcome.rulesBody')}\n\n**DE**\n${t('de', 'welcome.rulesBody')}`,
                },
              ],
            }).toJSON(),
          ],
        },
        matcher: (message) => hasCustomId(message, 'rules-post') || message.author?.bot,
        summary,
        log,
      }),
    );
  }

  const helpChannel = summary.channels.help;
  if (helpChannel) {
    await safe('post #help', () =>
      ensurePost({
        guild,
        store,
        channel: helpChannel,
        key: 'help',
        payload: {
          embeds: [card({ lang, title: t(lang, 'helpButton.button'), intro: t(lang, 'helpButton.intro') }).toJSON()],
          components: [buttonRow(BUTTON_HELP, t(lang, 'helpButton.button'), 1)],
        },
        matcher: (message) => hasCustomId(message, BUTTON_HELP),
        summary,
        log,
      }),
    );
  }

  const generalChannel = summary.channels.general;
  if (generalChannel) {
    await safe('post #general', async () => {
      const message = await ensurePost({
        guild,
        store,
        channel: generalChannel,
        key: 'pingRole',
        payload: {
          embeds: [
            card({
              lang,
              title: t(lang, 'pingRole.title'),
              intro: t(lang, 'pingRole.intro'),
              fields: [{ name: t(lang, 'common.note'), value: t(lang, 'pingRole.description') }],
            }).toJSON(),
          ],
          components: [buttonRow(BUTTON_PING_ROLE, t(lang, 'pingRole.title'), 2)],
        },
        matcher: (candidate) => hasCustomId(candidate, BUTTON_PING_ROLE),
        summary,
        log,
      });
      if (message?.react) {
        await message.react('🔔').catch(() => {});
      }
      return message;
    });
  }

  if (summary.created.length === 0) {
    log('Setup: everything is already in place.');
  } else {
    log(`Setup: created ${summary.created.join(', ')}`);
  }
  if (summary.errors.length > 0) {
    logWarn(`Setup finished with ${summary.errors.length} problem(s): ${summary.errors.join(' | ')}`);
  }
  return summary;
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

// ButtonStyle: 1 primary, 2 secondary, 3 success, 4 danger.
function buttonRow(customId, label, style = 1) {
  return {
    type: 1,
    components: [{ type: 2, style, custom_id: customId, label }],
  };
}

export function hasCustomId(message, customId) {
  try {
    return JSON.stringify(message?.components ?? []).includes(customId);
  } catch {
    return false;
  }
}

async function ensurePost({ guild, store, channel, key, payload, matcher, summary, log }) {
  let message = null;
  const storedId = store?.ids?.(guild.id)?.[`message.${key}`];

  if (storedId) {
    try {
      const fetched = await channel.messages.fetch(storedId);
      if (matcher(fetched)) message = fetched;
    } catch {
      // Message is gone. We post a new one below.
    }
  }

  if (!message) {
    try {
      const recent = await channel.messages.fetch({ limit: 50 });
      message = [...recent.values()].find((candidate) => candidate?.author?.bot && matcher(candidate)) ?? null;
    } catch {
      message = null;
    }
  }

  if (message) {
    summary.reused.push(`pinned post in #${channel.name}`);
  } else {
    message = await channel.send(payload);
    summary.created.push(`pinned post in #${channel.name}`);
    log(`Setup: posted in #${channel.name}`);
  }

  if (message.pin && !message.pinned) {
    await message.pin().catch((error) => logWarn(`Cannot pin in #${channel.name}`, error.message));
  }
  store?.remember?.(guild.id, `message.${key}`, message.id);
  summary.posts.push({ key, channel: channel.name, id: message.id });
  return message;
}

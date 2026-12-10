// Compares the live server with the plan the bot builds on first start.
// Read-only: /setup-check shows the gaps, the "Fix it" button runs the setup again.

import { PermissionFlagsBits } from 'discord.js';
import { LAYOUT, findInCache } from '../setup.js';
import { t } from '../i18n.js';

export const REQUIRED_PERMS = [
  'ViewChannel',
  'SendMessages',
  'EmbedLinks',
  'ManageMessages',
  'ManageChannels',
  'ManageRoles',
];

const PINNED = [
  { key: 'welcome', channel: 'welcome' },
  { key: 'announcement', channel: 'announcements' },
];

export async function checkSetup(guild, { store, lang }) {
  const channels = LAYOUT.channels.map((def) => {
    const found = findInCache(guild.channels?.cache, def.name);
    return {
      pass: Boolean(found),
      text: found ? `#${def.name}` : t(lang, 'setupCheck.missingChannel', { name: def.name }),
    };
  });

  const roles = LAYOUT.roles.map((def) => {
    const found = findInCache(guild.roles?.cache, def.name);
    return {
      pass: Boolean(found),
      text: found ? def.name : t(lang, 'setupCheck.missingRole', { name: def.name }),
    };
  });

  const posts = [];
  for (const entry of PINNED) {
    const channel = findInCache(guild.channels?.cache, entry.channel);
    let pass = false;
    if (channel?.messages?.fetch) {
      const storedId = store?.ids?.(guild.id)?.[`message.${entry.key}`];
      const message = storedId ? await channel.messages.fetch(storedId).catch(() => null) : null;
      pass = message?.pinned === true;
    }
    posts.push({
      pass,
      text: pass ? `#${entry.channel}` : t(lang, 'setupCheck.missingPost', { name: entry.channel }),
    });
  }

  const bot = guild.members?.me;
  const perms = REQUIRED_PERMS.map((flag) => {
    const has = bot?.permissions?.has?.(PermissionFlagsBits[flag]);
    return {
      pass: has !== false,
      text: has === false ? t(lang, 'setupCheck.missingPerm', { perm: flag }) : flag,
    };
  });

  const missing = [...channels, ...roles, ...posts, ...perms].filter((entry) => !entry.pass).length;
  return { channels, roles, posts, perms, missing };
}

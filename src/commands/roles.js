// /roles: one gold panel. The five self roles are a menu; the four pings are
// buttons. One tap adds a role, the next tap takes it off.
//
// v1.16.0: the four ping roles (Changelog, New sites, Help pings, Deutsch) are
// found by name, created once when missing, and never duplicated. Without the
// Manage Roles permission the bot answers one clear line and changes nothing.

import { PermissionFlagsBits } from 'discord.js';
import { t } from '../i18n.js';
import { SELF_ROLES, ensureSelfRoles, toggleSelfRole } from '../features/member-roles.js';
import { S } from '../ui/theme.js';
import { actionButton, buildPanelPayload, buttonRow, page, replyPanel, section, selectMenu, updatePanel } from '../ui/panel.js';
import { ButtonStyle } from 'discord.js';
import { deferFirst, deferUpdateFirst, updateAfter } from '../features/network-reply.js';

// The four ping roles. The name is what Discord shows and what the bot finds.
export const TOGGLE_ROLES = [
  { key: 'changelog', name: 'Changelog', color: 0xc08a2e },
  { key: 'newSites', name: 'New sites', color: 0x4f8a5b },
  { key: 'helpPings', name: 'Help pings', color: 0xb04a3f },
  { key: 'deutsch', name: 'Deutsch', color: 0x82622a },
];

export const TOGGLE_PREFIX = 'roles:toggle:';

export function toggleDefinition(key) {
  return TOGGLE_ROLES.find((role) => role.key === String(key)) ?? null;
}

function findByName(guild, name) {
  const wanted = String(name).toLowerCase();
  for (const role of guild?.roles?.cache?.values?.() ?? []) {
    if (String(role?.name ?? '').toLowerCase() === wanted) return role;
  }
  return null;
}

// The role, created once when it is missing. A second call finds the same one.
export async function ensureToggleRole(guild, key) {
  const definition = toggleDefinition(key);
  if (!definition) return null;
  const existing = findByName(guild, definition.name);
  if (existing) return existing;
  try {
    return await guild.roles.create({
      name: definition.name,
      colors: { primaryColor: definition.color },
      mentionable: false,
      hoist: false,
      reason: 'Uplift ping roles',
    });
  } catch {
    return null;
  }
}

// The four keys this member holds, by role name.
export function currentToggleKeys(member) {
  const names = new Set([...(member?.roles?.cache?.values?.() ?? [])].map((role) => String(role.name).toLowerCase()));
  return TOGGLE_ROLES.filter((role) => names.has(role.name.toLowerCase())).map((role) => role.key);
}

export function canManageRoles(guild) {
  const me = guild?.members?.me;
  if (!me) return true;
  const has = me.permissions?.has?.(PermissionFlagsBits.ManageRoles);
  return has !== false;
}

export function roleName(lang, key) {
  return t(lang, `roleToggle.${key}`);
}

function toggleButtons(lang, current) {
  return [
    buttonRow(
      ...TOGGLE_ROLES.map((role) =>
        actionButton(
          `${TOGGLE_PREFIX}${role.key}`,
          t(lang, `roleToggle.${role.key}`),
          current.includes(role.key) ? ButtonStyle.Primary : ButtonStyle.Secondary,
        ),
      ),
    ),
  ];
}

export function rolesSpec(lang, { current = [], toggles = [], guildName = '', note = '' } = {}) {
  const lines = SELF_ROLES.map((role) => {
    const mark = current.includes(role.key) ? S.tick : S.dot;
    return `${mark} ${t(lang, `roles.role.${role.key}`)} — ${t(lang, `roles.use.${role.key}`)}`;
  });
  const toggleLines = TOGGLE_ROLES.map((role) => {
    const mark = toggles.includes(role.key) ? S.tick : S.dot;
    return `${mark} ${t(lang, `roleToggle.${role.key}`)} — ${t(lang, `roleToggle.${role.key}Line`)}`;
  });
  const sections = [
    section(t(lang, 'roles.pick'), lines.join('\n')),
    section(
      t(lang, 'roles.have'),
      current.length === 0 ? t(lang, 'roles.none') : current.map((key) => t(lang, `roles.role.${key}`)).join(', '),
    ),
    section(t(lang, 'roleToggle.title'), `${t(lang, 'roleToggle.intro')}\n${toggleLines.join('\n')}`),
    section(
      t(lang, 'roleToggle.picks'),
      toggles.length === 0 ? t(lang, 'roleToggle.none') : toggles.map((key) => t(lang, `roleToggle.${key}`)).join(', '),
    ),
  ];
  if (note) sections.push(section(t(lang, 'roleToggle.picks'), note));
  return {
    lang,
    image: 'profile',
    footer: `${S.dot} ${guildName || t(lang, 'roles.footer')}`,
    pages: [
      page({
        title: t(lang, 'roles.title'),
        intro: t(lang, 'roles.intro'),
        sections,
      }),
    ],
    menus: [
      selectMenu(
        'roles:toggle',
        t(lang, 'roles.pick'),
        SELF_ROLES.map((role) => ({
          label: t(lang, `roles.role.${role.key}`),
          value: role.key,
          description: t(lang, `roles.use.${role.key}`).slice(0, 100),
        })),
      ),
    ],
    buttons: toggleButtons(lang, toggles),
  };
}

// One clear line when the bot may not change roles.
export function noPermissionSpec(lang) {
  return {
    lang,
    image: 'profile',
    picture: 'small',
    ephemeral: true,
    pages: [page({ title: t(lang, 'roles.title'), intro: t(lang, 'roleToggle.noPermission'), sections: [] })],
  };
}

export function currentSelfRoles(member) {
  const names = new Set([...(member?.roles?.cache?.values?.() ?? [])].map((role) => String(role.name).toLowerCase()));
  return SELF_ROLES.filter((role) => names.has(role.name.toLowerCase())).map((role) => role.key);
}

async function roles(interaction, { lang }) {
  await deferFirst(interaction);
  await ensureSelfRoles(interaction.guild);
  const current = currentSelfRoles(interaction.member);
  const toggles = currentToggleKeys(interaction.member);
  return replyPanel(interaction, rolesSpec(lang, { current, toggles, guildName: interaction.guild.name }));
}

// Used by the menu in the router: toggles one role and returns the new panel.
export async function toggleForPanel(interaction, { lang, key }) {
  await deferUpdateFirst(interaction);
  const result = await toggleSelfRole(interaction.guild, interaction.member, key);
  if (!result.ok) return { ok: false };
  const member = await interaction.guild.members.fetch(interaction.user.id).catch(() => interaction.member);
  const current = currentSelfRoles(member);
  const payload = buildPanelPayload(
    rolesSpec(lang, { current, toggles: currentToggleKeys(member), guildName: interaction.guild.name }),
    0,
    null,
  );
  await updateAfter(interaction, payload);
  return { ok: true, added: result.added, key };
}

// A tap on one of the four ping buttons. Adds the role, or takes it off.
export async function toggleRoleButton(interaction, { lang = 'en' } = {}) {
  const key = String(interaction.customId ?? '').slice(TOGGLE_PREFIX.length);
  const definition = toggleDefinition(key);
  if (!definition) return false;

  const guild = interaction.guild;
  // A member who left, or a bot, changes nothing.
  const member = interaction.member;
  if (!guild || !member?.roles?.cache || member.user?.bot) {
    await replyPanel(interaction, {
      lang,
      image: 'profile',
      picture: 'small',
      ephemeral: true,
      pages: [page({ title: t(lang, 'roles.title'), intro: t(lang, 'roleToggle.gone'), sections: [] })],
    });
    return true;
  }

  if (!canManageRoles(guild)) {
    await replyPanel(interaction, noPermissionSpec(lang));
    return true;
  }

  if (typeof interaction.deferUpdate === 'function') {
    try {
      await interaction.deferUpdate();
    } catch {
      // A test double without deferUpdate keeps the old update path.
    }
  }
  const role = await ensureToggleRole(guild, key);
  if (!role) {
    await replyPanel(interaction, noPermissionSpec(lang));
    return true;
  }

  const had = member.roles.cache.has(role.id);
  try {
    if (had) await member.roles.remove(role, 'Uplift role toggle');
    else await member.roles.add(role, 'Uplift role toggle');
  } catch {
    await replyPanel(interaction, noPermissionSpec(lang));
    return true;
  }

  // The panel shows the member's new picks, without waiting for a cache refresh.
  const held = new Set(currentToggleKeys(member));
  if (had) held.delete(key);
  else held.add(key);
  const toggles = TOGGLE_ROLES.filter((entry) => held.has(entry.key)).map((entry) => entry.key);
  const note = t(lang, had ? 'roleToggle.removed' : 'roleToggle.added', { role: roleName(lang, key) });
  const nextSpec = rolesSpec(lang, {
    current: currentSelfRoles(member),
    toggles,
    guildName: guild.name,
    note,
  });
  if (interaction.deferred && typeof interaction.editReply === 'function') {
    await interaction.editReply(buildPanelPayload(nextSpec, 0, null));
  } else {
    await updatePanel(interaction, nextSpec);
  }
  return true;
}

export const handlers = { roles };

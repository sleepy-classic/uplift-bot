// /roles: one panel, one menu. Each pick adds the role, the next pick removes it.

import { t } from '../i18n.js';
import { SELF_ROLES, ensureSelfRoles, toggleSelfRole } from '../features/member-roles.js';
import { S } from '../ui/theme.js';
import { buildPanelPayload, page, replyPanel, section, selectMenu } from '../ui/panel.js';

export function rolesSpec(lang, { current = [], guildName = '' } = {}) {
  const lines = SELF_ROLES.map((role) => {
    const mark = current.includes(role.key) ? S.tick : S.dot;
    return `${mark} ${t(lang, `roles.role.${role.key}`)} — ${t(lang, `roles.use.${role.key}`)}`;
  });
  return {
    lang,
    image: 'profile',
    footer: `${S.dot} ${guildName || t(lang, 'roles.footer')}`,
    pages: [
      page({
        title: t(lang, 'roles.title'),
        intro: t(lang, 'roles.intro'),
        sections: [
          section(t(lang, 'roles.pick'), lines.join('\n')),
          section(
            t(lang, 'roles.have'),
            current.length === 0
              ? t(lang, 'roles.none')
              : current.map((key) => t(lang, `roles.role.${key}`)).join(', '),
          ),
        ],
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
  };
}

export function currentSelfRoles(member) {
  const names = new Set([...(member?.roles?.cache?.values?.() ?? [])].map((role) => String(role.name).toLowerCase()));
  return SELF_ROLES.filter((role) => names.has(role.name.toLowerCase())).map((role) => role.key);
}

async function roles(interaction, { lang }) {
  await ensureSelfRoles(interaction.guild);
  const current = currentSelfRoles(interaction.member);
  return replyPanel(interaction, rolesSpec(lang, { current, guildName: interaction.guild.name }));
}

// Used by the menu in the router: toggles one role and returns the new panel.
export async function toggleForPanel(interaction, { lang, key }) {
  const result = await toggleSelfRole(interaction.guild, interaction.member, key);
  if (!result.ok) return { ok: false };
  const member = await interaction.guild.members.fetch(interaction.user.id).catch(() => interaction.member);
  const current = currentSelfRoles(member);
  const payload = buildPanelPayload(rolesSpec(lang, { current, guildName: interaction.guild.name }), 0, null);
  await interaction.update(payload);
  return { ok: true, added: result.added, key };
}

export const handlers = { roles };

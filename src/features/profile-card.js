// v1.31.0: the member menu. A right click on a member, then "Profile card":
// plan, sites checked, tickets and the last check, in one short card.

import { MessageFlags, PermissionFlagsBits } from 'discord.js';
import { S, formatNumber } from '../ui/theme.js';
import { buildPanelPayload, page, section } from '../ui/panel.js';
import { transcriptsOf } from './transcripts.js';

const E = MessageFlags.Ephemeral;

export const PROFILE_CARD_NAME = 'Profile card';

// One user command (type 2), registered next to the slash commands.
export function profileCardPayload() {
  return {
    name: PROFILE_CARD_NAME,
    type: 2,
    dm_permission: false,
    default_member_permissions: null,
  };
}

const WORDS = {
  en: {
    title: 'Profile',
    plan: 'Plan',
    free: 'Free',
    sites: 'Sites checked',
    last: 'Last check',
    tickets: 'Tickets',
    none: '-',
    member: 'Member since',
    footerNote: 'A context menu card.',
  },
  de: {
    title: 'Profil',
    plan: 'Plan',
    free: 'Kostenlos',
    sites: 'Geprüfte Seiten',
    last: 'Letzte Prüfung',
    tickets: 'Tickets',
    none: '-',
    member: 'Mitglied seit',
    footerNote: 'Eine Kontextmenü-Karte.',
  },
};

export function wordsOf(lang, key) {
  const table = WORDS[String(lang)] ?? WORDS.en;
  return table[key] ?? WORDS.en[key] ?? key;
}

// The facts the card shows. Each one comes from a file the bot already keeps.
export function factsOf(store, guildId, memberId) {
  const who = String(memberId ?? '');
  const checks = store?.checks?.(guildId) ?? {};
  const mine = checks[who]?.hosts ?? {};
  const hosts = Object.keys(mine);
  const times = Object.values(mine).map((at) => Number(at) || 0);
  const tickets = (() => {
    try {
      return transcriptsOf(who).length;
    } catch {
      return 0;
    }
  })();
  return {
    plan: store?.planOf?.(guildId, who) ?? null,
    sites: hosts.length,
    lastCheckAt: times.length > 0 ? Math.max(...times) : null,
    lastCheckHost: hosts.length > 0 ? hosts.sort((a, b) => (Number(mine[a]) || 0) - (Number(mine[b]) || 0)).at(-1) : null,
    tickets,
  };
}

function stamp(at) {
  if (!at) return null;
  return `<t:${Math.floor(Number(at) / 1000)}:R>`;
}

export function profileCardSpec(lang, { member, facts }) {
  const joined = member?.joinedTimestamp ? `<t:${Math.floor(member.joinedTimestamp / 1000)}:R>` : wordsOf(lang, 'none');
  const last = facts?.lastCheckAt
    ? `${facts.lastCheckHost ?? wordsOf(lang, 'none')} ${S.dot} ${stamp(facts.lastCheckAt)}`
    : wordsOf(lang, 'none');
  return {
    lang,
    image: 'profile',
    ephemeral: true,
    pages: [
      page({
        title: `${wordsOf(lang, 'title')} ${S.dot} ${member?.displayName ?? member?.user?.username ?? ''}`.trim(),
        intro: '',
        sections: [
          section(wordsOf(lang, 'plan'), facts?.plan ?? wordsOf(lang, 'free')),
          section(wordsOf(lang, 'sites'), formatNumber(facts?.sites ?? 0)),
          section(wordsOf(lang, 'tickets'), formatNumber(facts?.tickets ?? 0)),
          section(wordsOf(lang, 'last'), last),
          section(wordsOf(lang, 'member'), joined),
        ],
      }),
    ],
  };
}

// Kept so a unit test can check the payload without Discord.
export function isProfileCard(name) {
  return String(name) === PROFILE_CARD_NAME;
}

export { E };

// The right-click answer: say "thinking" at once, then edit in the card.
export async function handleProfileCard(interaction, { store = null, lang = 'en' } = {}) {
  await interaction.deferReply({ flags: E });
  const member = interaction.targetMember ?? interaction.targetUser ?? null;
  const id = interaction.targetId ?? interaction.targetUser?.id ?? member?.id;
  const facts = factsOf(store, interaction.guildId, id);
  const spec = profileCardSpec(lang, { member, facts });
  return interaction.editReply(buildPanelPayload(spec, 0, store));
}

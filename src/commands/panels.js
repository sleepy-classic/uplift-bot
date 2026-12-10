// The panel versions of the big commands: /score, /audit, /compare, /theme,
// /colors, /demos, /price, /rules, /serverinfo, /userinfo, /stats, /faq,
// /links, /invite, /status, /setup-check, /welcome-preview and /ideas.
// Each one is a container with a picture, a few short sections and its buttons.

import { ButtonStyle, MessageFlags } from 'discord.js';
import { t } from '../i18n.js';
import { config } from '../config.js';
import { scoreSite } from '../score.js';
import { checkSetup } from '../features/setupcheck.js';
import { levelInfo, rankOf } from '../features/levels.js';
import { isStaff } from '../guards.js';
import { fixText, verdict } from '../ui/embeds.js';
import { DESIGNS, PALETTE, S, VERSION, bar, formatDuration, formatNumber, hex, meter, mono, title as titleMark } from '../ui/theme.js';
import { linkButton, quietButton } from '../ui/components.js';
import { actionButton } from '../ui/panel.js';
import { page, replyPanel, section, selectMenu, buttonRow } from '../ui/panel.js';

const E = MessageFlags.Ephemeral;
const SITE = config.siteUrl;
const PIC = { commands: 'commands', sites: 'sites', banner: 'banner', support: 'support', profile: 'profile' };

function siteButton(lang, path = '/#check', label = null) {
  return linkButton(label ?? t(lang, 'score.openSite'), `${SITE}${path}`);
}

function scoreError(lang, result) {
  if (result.error === 'badUrl') return t(lang, 'score.badUrl');
  if (result.error === 'timeout') return t(lang, 'score.timeout');
  if (result.error === 'notHtml') return t(lang, 'score.notHtml');
  return t(lang, 'score.failFetch', { error: result.detail ?? 'unknown' });
}

function hostOf(url) {
  try {
    return new URL(String(url)).host || String(url);
  } catch {
    return String(url ?? '');
  }
}

function failPanel(interaction, lang, text) {
  return replyPanel(interaction, {
    lang,
    image: PIC.commands,
    pages: [page({ title: t(lang, 'common.errorTitle'), intro: text, sections: [] })],
    ephemeral: true,
  });
}

// ------------------------------------------------------------------ score family

async function score(interaction, { lang }) {
  const input = interaction.options.getString('url', true);
  await interaction.deferReply();
  const result = await scoreSite(input);
  if (result.error) return failPanel(interaction, lang, scoreError(lang, result));

  const failing = result.failing ?? [];
  return replyPanel(interaction, {
    lang,
    image: PIC.commands,
    pages: [
      page({
        title: t(lang, 'score.title'),
        intro: t(lang, 'score.intro', { host: hostOf(result.finalUrl ?? result.url) }),
        sections: [
          section(t(lang, 'score.fieldScore'), `${meter(result.score)}\n${verdict(lang, result.score)}`),
          section(
            t(lang, 'score.fieldFixes'),
            failing.length === 0
              ? `${S.tick} ${t(lang, 'score.allGood')}`
              : failing.slice(0, 4).map((key) => `${S.cross} ${t(lang, `check.${key}`)}`).join('\n'),
          ),
        ],
      }),
      page({
        title: t(lang, 'score.fieldChecks'),
        intro: t(lang, 'score.intro', { host: hostOf(result.finalUrl ?? result.url) }),
        sections: [
          section(
            t(lang, 'score.fieldChecks'),
            `${mono(`${result.passed}/${result.total}`)} ${bar(result.passed, result.total)}\n${t(lang, 'score.checksLine')}`,
          ),
          section(t(lang, 'score.fieldUrl'), `[${hostOf(result.finalUrl ?? result.url)}](${result.finalUrl ?? result.url})`),
          section(t(lang, 'audit.fieldNext'), t(lang, 'audit.nextLine')),
        ],
      }),
    ],
    buttons: [buttonRow(siteButton(lang), linkButton(t(lang, 'links.demos'), `${SITE}/#examples`))],
    thumbnail: `${SITE}/favicon.ico`,
  });
}

async function audit(interaction, { lang }) {
  const input = interaction.options.getString('url', true);
  await interaction.deferReply();
  const result = await scoreSite(input);
  if (result.error) return failPanel(interaction, lang, scoreError(lang, result));

  const rows = (result.results ?? []).map(
    (entry) => `${entry.pass ? S.tick : S.cross} ${mono(String(entry.weight).padStart(2, ' '))} ${t(lang, `check.${entry.key}`)}`,
  );
  const half = Math.ceil(rows.length / 2);
  const host = hostOf(result.finalUrl ?? result.url);

  return replyPanel(interaction, {
    lang,
    image: PIC.commands,
    pages: [
      page({
        title: t(lang, 'audit.title'),
        intro: t(lang, 'audit.intro', { host }),
        sections: [
          section(t(lang, 'audit.fieldScore'), `${meter(result.score)}\n${verdict(lang, result.score)}`),
          section(t(lang, 'audit.fieldChecks'), rows.slice(0, half).join('\n')),
        ],
      }),
      page({
        title: t(lang, 'audit.fieldChecks'),
        intro: `${mono(`${result.passed}/${result.total}`)} ${bar(result.passed, result.total, 8)}`,
        sections: [
          section(t(lang, 'audit.fieldChecks'), rows.slice(half).join('\n')),
          section(t(lang, 'audit.fieldNext'), t(lang, 'audit.nextLine')),
        ],
      }),
    ],
    buttons: [buttonRow(siteButton(lang), linkButton(t(lang, 'score.fixTitle'), `${SITE}/#check`))],
  });
}

async function compare(interaction, { lang }) {
  const input = interaction.options.getString('url', true);
  await interaction.deferReply();
  const result = await scoreSite(input);
  if (result.error) return failPanel(interaction, lang, scoreError(lang, result));

  const failing = result.failing ?? [];
  const host = hostOf(result.finalUrl ?? result.url);
  return replyPanel(interaction, {
    lang,
    image: PIC.sites,
    pages: [
      page({
        title: t(lang, 'compare.title'),
        intro: t(lang, 'compare.intro', { host }),
        sections: [
          section(t(lang, 'compare.fieldNow'), `${meter(result.score)}\n${t(lang, 'score.checks', { passed: result.passed, total: result.total })}`),
          section(
            t(lang, 'compare.fieldWouldFix'),
            failing.length === 0
              ? `${S.tick} ${t(lang, 'compare.none')}`
              : failing.slice(0, 4).map((key) => `${S.arrow} ${fixText(lang, key, result)}`).join('\n'),
          ),
        ],
      }),
      page({
        title: t(lang, 'compare.fieldKeep'),
        intro: t(lang, 'compare.intro', { host }),
        sections: [
          section(t(lang, 'compare.fieldKeep'), t(lang, 'compare.keep')),
          section(t(lang, 'score.fieldUrl'), `[${host}](${result.finalUrl ?? result.url})`),
        ],
      }),
    ],
    buttons: [buttonRow(linkButton(t(lang, 'compare.button'), SITE))],
  });
}

// ------------------------------------------------------------------ uplift pages

export function themeSpec(lang, design) {
  const chosen = design ?? DESIGNS[0];
  const others = DESIGNS.filter((entry) => entry.key !== chosen.key)
    .map((entry) => `${S.dot} ${entry.name} — ${entry.line}`)
    .join('\n');
  return {
    lang,
    image: PIC.banner,
    // The design is the point here, so this one panel keeps the big picture.
    picture: 'big',
    pages: [
      page({
        title: t(lang, 'themes.title', { name: chosen.name }),
        intro: t(lang, 'themes.intro'),
        sections: [
          section(t(lang, 'themes.fieldLine'), `${S.arrow} ${chosen.line}`),
          section(t(lang, 'themes.fieldAbout'), t(lang, `themes.design.${chosen.key}`)),
          section(t(lang, 'themes.fieldType'), mono(chosen.type)),
        ],
      }),
      page({
        title: t(lang, 'themes.fieldColors'),
        intro: t(lang, 'themes.intro'),
        sections: [
          section(
            t(lang, 'themes.fieldColors'),
            `${chosen.colors.map((color) => mono(hex(color))).join('  ')}\n${bar(3, 3, 8)}`,
          ),
          section(t(lang, 'themes.fieldOthers'), others),
        ],
      }),
    ],
    menus: [
      selectMenu(
        'theme:pick',
        t(lang, 'themes.pick'),
        DESIGNS.map((entry) => ({ label: entry.name, value: entry.key, description: entry.line })),
      ),
    ],
    buttons: [buttonRow(siteButton(lang, '/#designs'))],
  };
}

async function theme(interaction, { lang }) {
  return replyPanel(interaction, themeSpec(lang, DESIGNS[0]));
}

async function colors(interaction, { lang }) {
  const rows = PALETTE.map(
    (entry) => `${S.dot} ${t(lang, `colors.name.${entry.key}`)} — ${mono(hex(entry.color))} — ${t(lang, `colors.use.${entry.key}`)}`,
  );
  return replyPanel(interaction, {
    lang,
    image: PIC.commands,
    pages: [
      page({
        title: t(lang, 'colors.title'),
        intro: t(lang, 'colors.intro'),
        sections: [section(t(lang, 'colors.fieldPalette'), rows.slice(0, 3).join('\n'))],
      }),
      page({
        title: t(lang, 'colors.fieldNote'),
        intro: t(lang, 'colors.intro'),
        sections: [
          section(t(lang, 'colors.fieldPalette'), rows.slice(3).join('\n')),
          section(t(lang, 'colors.fieldNote'), t(lang, 'colors.note')),
        ],
      }),
    ],
    buttons: [buttonRow(siteButton(lang, '/#designs'))],
  });
}

const DEMOS = [
  { key: 'bakery', path: '/demos/sommer/', name: 'Bäckerei Sommer' },
  { key: 'electric', path: '/demos/meyer/', name: 'Elektro Meyer' },
  { key: 'nora', path: '/demos/feld/', name: 'Nora Feld' },
];

async function demos(interaction, { lang }) {
  return replyPanel(interaction, {
    lang,
    image: PIC.sites,
    pages: [
      page({
        title: t(lang, 'demos.title'),
        intro: t(lang, 'demos.intro'),
        sections: [
          section(t(lang, 'demos.fieldShops'), DEMOS.map((demo) => `${S.arrow} ${t(lang, `demos.${demo.key}`)}`).join('\n')),
          section(t(lang, 'demos.fieldWhat'), t(lang, 'demos.what')),
        ],
      }),
    ],
    buttons: [buttonRow(...DEMOS.map((demo) => linkButton(demo.name, `${SITE}${demo.path}`)))],
  });
}

async function price(interaction, { lang }) {
  return replyPanel(interaction, {
    lang,
    image: PIC.banner,
    pages: [
      page({
        title: t(lang, 'price.title'),
        intro: t(lang, 'price.intro'),
        sections: [
          section(t(lang, 'price.fieldLook'), t(lang, 'price.look')),
          section(t(lang, 'price.fieldKeep'), t(lang, 'price.keep')),
        ],
      }),
      page({
        title: t(lang, 'price.fieldNote'),
        intro: t(lang, 'price.intro'),
        sections: [section(t(lang, 'price.fieldNote'), t(lang, 'price.note'))],
      }),
    ],
    buttons: [buttonRow(siteButton(lang), linkButton(t(lang, 'links.price'), `${SITE}/#price`))],
  });
}

async function links(interaction, { lang }) {
  return replyPanel(interaction, {
    lang,
    image: PIC.banner,
    pages: [
      page({
        title: t(lang, 'links.title'),
        intro: t(lang, 'links.intro'),
        sections: [
          section(t(lang, 'links.fieldSite'), SITE),
          section(t(lang, 'links.fieldDemos'), `${SITE}/#examples`),
          section(t(lang, 'links.fieldOther'), t(lang, 'links.note')),
        ],
      }),
    ],
    buttons: [
      buttonRow(
        linkButton(t(lang, 'links.site'), SITE),
        linkButton(t(lang, 'links.demos'), `${SITE}/#examples`),
        linkButton(t(lang, 'links.discord'), config.discordInvite),
      ),
      buttonRow(
        linkButton(t(lang, 'links.price'), `${SITE}/#price`),
        linkButton(t(lang, 'links.questions'), `${SITE}/#questions`),
        linkButton(t(lang, 'links.audit'), `${SITE}/#check`),
      ),
    ],
  });
}

const FAQ_KEYS = ['1', '2', '3', '4', '5', '6'];

export function faqSpec(lang, key = '1') {
  const chosen = FAQ_KEYS.includes(String(key)) ? String(key) : '1';
  return {
    lang,
    image: PIC.support,
    pages: [
      page({
        title: t(lang, 'faq.title'),
        intro: t(lang, 'faq.intro'),
        sections: [
          section(t(lang, `faq.q${chosen}`), t(lang, `faq.a${chosen}`)),
          section(t(lang, 'faq.fieldAnswer'), t(lang, 'links.note')),
        ],
      }),
    ],
    menus: [
      selectMenu(
        'faq:pick',
        t(lang, 'faq.pick'),
        FAQ_KEYS.map((entry) => ({ label: t(lang, `faq.q${entry}`), value: entry })),
      ),
    ],
    buttons: [buttonRow(siteButton(lang))],
  };
}

async function faq(interaction, { lang }) {
  return replyPanel(interaction, faqSpec(lang, '1'));
}

async function rules(interaction, { lang }) {
  const lines = t(lang, 'posts.rules.lines').split('|').map((line) => line.trim()).filter(Boolean);
  return replyPanel(interaction, {
    lang,
    image: PIC.banner,
    pages: [
      page({
        title: t(lang, 'posts.rules.title'),
        intro: t(lang, 'rules.intro'),
        sections: [section(t(lang, 'rules.fieldRules'), lines.map((line) => `${S.arrow} ${line}`).join('\n'))],
      }),
    ],
    buttons: [buttonRow(linkButton(t(lang, 'links.discord'), config.discordInvite))],
  });
}

async function invite(interaction, { lang }) {
  return replyPanel(interaction, {
    lang,
    image: PIC.banner,
    pages: [
      page({
        title: t(lang, 'invite.title'),
        intro: t(lang, 'invite.intro'),
        sections: [section(t(lang, 'invite.field'), t(lang, 'invite.body'))],
      }),
    ],
    buttons: [buttonRow(linkButton(t(lang, 'actions.invite'), config.inviteUrl ?? config.discordInvite))],
  });
}

async function serverinfo(interaction, { lang }) {
  const guild = interaction.guild;
  const owner = await guild.fetchOwner?.().catch(() => null);
  const bots = guild.members?.cache?.filter?.((member) => member.user?.bot).size ?? 0;
  return replyPanel(interaction, {
    lang,
    image: PIC.commands,
    thumbnail: guild.iconURL?.({ size: 128 }) ?? undefined,
    pages: [
      page({
        title: t(lang, 'serverinfo.title', { name: guild.name }),
        intro: t(lang, 'serverinfo.intro'),
        sections: [
          section(
            t(lang, 'serverinfo.members'),
            `${mono(formatNumber(guild.memberCount ?? 0))} ${S.dot} ${t(lang, 'serverinfo.bots')} ${mono(String(bots))}`,
          ),
          section(
            t(lang, 'serverinfo.channels'),
            `${mono(String(guild.channels?.cache?.size ?? 0))} ${S.dot} ${t(lang, 'serverinfo.roles')} ${mono(String(guild.roles?.cache?.size ?? 0))}`,
          ),
        ],
      }),
      page({
        title: t(lang, 'serverinfo.created'),
        intro: t(lang, 'serverinfo.intro'),
        sections: [
          section(t(lang, 'serverinfo.boosts'), `${mono(String(guild.premiumSubscriptionCount ?? 0))} ${S.dot} ${t(lang, 'serverinfo.tier')} ${mono(String(guild.premiumTier ?? 0))}`),
          section(t(lang, 'serverinfo.owner'), owner ? `<@${owner.id ?? owner.user?.id}>` : `<@${guild.ownerId}>`),
          section(
            t(lang, 'serverinfo.created'),
            guild.createdTimestamp ? `<t:${Math.floor(guild.createdTimestamp / 1000)}:D>` : t(lang, 'common.unknown'),
          ),
        ],
      }),
    ],
    buttons: [buttonRow(linkButton(t(lang, 'links.site'), SITE))],
  });
}

async function userinfo(interaction, { lang, store }) {
  const staff = isStaff(interaction.member);
  const user = interaction.options.getUser('user') ?? interaction.user;
  const member =
    user.id === interaction.user.id ? interaction.member : await interaction.guild.members.fetch(user.id).catch(() => null);
  if (!member) return failPanel(interaction, lang, t(lang, 'common.memberNotFound'));

  const roles =
    [...member.roles.cache.values()]
      .filter((role) => role.id !== interaction.guild.roles.everyone.id)
      .sort((a, b) => b.position - a.position)
      .slice(0, 12)
      .map((role) => `<@&${role.id}>`)
      .join(' ') || t(lang, 'common.none');
  const warnings = store.warns(interaction.guildId, member.id).length;
  const level = levelInfo(store.level(interaction.guildId, member.id).xp);

  return replyPanel(interaction, {
    lang,
    image: PIC.profile,
    thumbnail: member.user.displayAvatarURL?.({ size: 128 }) ?? undefined,
    pages: [
      page({
        title: t(lang, 'userinfo.title', { name: member.user.username }),
        intro: t(lang, 'userinfo.intro'),
        sections: [
          section(t(lang, 'userinfo.level'), `${mono(`L${level.level}`)} ${bar(level.progress, level.need, 8)}`),
          section(t(lang, 'userinfo.warnings'), `${mono(String(warnings))} ${S.dot} ${t(lang, 'userinfo.topRole')} <@&${member.roles.highest.id}>`),
        ],
      }),
      page({
        title: t(lang, 'userinfo.roles'),
        intro: t(lang, 'userinfo.intro'),
        sections: [
          section(t(lang, 'userinfo.joined'), member.joinedTimestamp ? `<t:${Math.floor(member.joinedTimestamp / 1000)}:R>` : t(lang, 'common.unknown')),
          section(t(lang, 'userinfo.created'), `<t:${Math.floor(member.user.createdTimestamp / 1000)}:R>`),
          section(t(lang, 'userinfo.roles'), roles),
          // v1.8.0: staff notes, for staff only.
          ...(staff
            ? [
                section(
                  t(lang, 'note.listTitle'),
                  store.notes(interaction.guildId, member.id).length === 0
                    ? t(lang, 'note.empty')
                    : store
                        .notes(interaction.guildId, member.id)
                        .slice(-4)
                        .map((entry) => `${S.dot} ${entry.text.slice(0, 140)}`)
                        .join('\n'),
                ),
              ]
            : []),
        ],
      }),
    ],
    buttons: [buttonRow(linkButton(t(lang, 'links.site'), SITE))],
  });
}

async function stats(interaction, { lang, store, stats: counter }) {
  const guild = interaction.guild;
  const snapshot = counter?.snapshot?.() ?? { messages: 0, todayMessages: 0, todayCommands: 0, commands: 0 };
  const top = counter?.topCommands?.(4) ?? [];
  const topLine = top.length > 0 ? top.map(([name, count]) => `/${name} ${mono(String(count))}`).join(' · ') : t(lang, 'common.none');

  return replyPanel(interaction, {
    lang,
    image: PIC.commands,
    pages: [
      page({
        title: t(lang, 'stats.title'),
        intro: t(lang, 'stats.intro'),
        sections: [
          section(t(lang, 'stats.fieldMembers'), t(lang, 'stats.members', { count: mono(formatNumber(guild.memberCount ?? 0)), humans: mono(formatNumber(guild.memberCount ?? 0)) })),
          section(t(lang, 'stats.fieldToday'), `${t(lang, 'stats.commands', { count: mono(String(snapshot.todayCommands ?? 0)) })} ${S.dot} ${t(lang, 'stats.messages', { count: mono(String(snapshot.todayMessages ?? 0)) })}`),
        ],
      }),
      page({
        title: t(lang, 'stats.fieldAll'),
        intro: t(lang, 'stats.intro'),
        sections: [
          section(t(lang, 'stats.fieldAll'), `${t(lang, 'stats.commands', { count: mono(formatNumber(snapshot.commands ?? 0)) })} ${S.dot} ${t(lang, 'stats.messages', { count: mono(formatNumber(snapshot.messages ?? 0)) })}`),
          section(t(lang, 'common.note'), `${t(lang, 'stats.top', { list: topLine })}\n${t(lang, 'stats.reset')}`),
        ],
      }),
    ],
    buttons: [buttonRow(linkButton(t(lang, 'links.site'), SITE))],
  });
}

async function status(interaction, { lang, client, stats: counter }) {
  const snapshot = counter?.snapshot?.() ?? { messages: 0, todayCommands: 0, todayMessages: 0 };
  const memory = process.memoryUsage().rss;
  return replyPanel(interaction, {
    lang,
    image: PIC.commands,
    pages: [
      page({
        title: t(lang, 'status.title'),
        intro: t(lang, 'status.intro'),
        sections: [
          section(t(lang, 'status.uptime'), `${mono(formatDuration(client.uptime ?? 0))} ${S.dot} ${t(lang, 'status.latency')} ${mono(`${Math.max(0, Date.now() - interaction.createdTimestamp)} ms`)}`),
          section(t(lang, 'status.ping'), `${mono(`${Math.round(client.ws.ping)} ms`)} ${bar(Math.min(100, Math.round(client.ws.ping)), 100, 8)}`),
        ],
      }),
      page({
        title: t(lang, 'status.commands'),
        intro: t(lang, 'status.intro'),
        sections: [
          section(
            t(lang, 'status.guilds'),
            `${mono(String(client.guilds.cache.size))} ${S.dot} ${t(lang, 'status.commands')} ${mono(String(client.commands?.size ?? 0))} ${S.dot} ${t(lang, 'status.version')} ${mono(`v${VERSION}`)}`,
          ),
          section(
            t(lang, 'status.memory'),
            `${mono(`${Math.round(memory / 1024 / 1024)} MB`)} ${S.dot} ${t(lang, 'status.today')} ${mono(String(snapshot.todayCommands ?? 0))}`,
          ),
          section(
            t(lang, 'status.host'),
            `${mono(process.version)} ${S.dot} ${mono(process.platform)} ${S.dot} ${t(lang, 'status.messages')} ${mono(formatNumber(snapshot.messages ?? 0))}`,
          ),
        ],
      }),
    ],
    buttons: [buttonRow(linkButton(t(lang, 'links.site'), SITE))],
  });
}

async function setupCheck(interaction, { lang, store }) {
  const report = await checkSetup(interaction.guild, { store, lang });
  const rows = (entries) =>
    entries
      .map((entry) => `${entry.pass ? S.tick : S.cross} ${entry.text}`)
      .join('\n')
      .slice(0, 700);
  return replyPanel(interaction, {
    lang,
    image: PIC.commands,
    ephemeral: true,
    pages: [
      page({
        title: t(lang, 'setupCheck.title'),
        intro: t(lang, 'setupCheck.intro', { name: interaction.guild.name }),
        sections: [
          section(t(lang, 'setupCheck.fieldChannels'), rows(report.channels)),
          section(t(lang, 'setupCheck.fieldRoles'), rows(report.roles)),
        ],
      }),
      page({
        title: t(lang, 'setupCheck.fieldPerms'),
        intro: report.missing === 0 ? `${S.tick} ${t(lang, 'setupCheck.allGood')}` : `${mono(String(report.missing))} ${S.dot} ${t(lang, 'setupCheck.fixButton')}`,
        sections: [
          section(t(lang, 'setupCheck.fieldPosts'), rows(report.posts)),
          section(t(lang, 'setupCheck.fieldPerms'), rows(report.perms)),
        ],
      }),
    ],
    buttons: [buttonRow(actionButton('setup:fix', t(lang, 'setupCheck.fixButton'), ButtonStyle.Primary))],
  });
}

export const WELCOME_VARIANTS = ['new', 'member', 'staff'];

// The card a member sees on join, for one of the three variants.
export function welcomeVariantSpec(lang, variant = 'new', avatar = undefined) {
  const safeVariant = WELCOME_VARIANTS.includes(String(variant)) ? String(variant) : 'new';
  const rolesLine = t(lang, `welcomeVariants.variant.${safeVariant}`);
  return {
    lang,
    image: PIC.banner,
    // The join card is a banner: here the full-width picture is the point.
    picture: 'big',
    thumbnail: avatar,
    pages: [
      page({
        title: t(lang, 'welcome.title', { user: rolesLine }),
        intro: t(lang, 'welcome.body'),
        sections: [
          section(t(lang, 'welcome.rulesTitle'), t(lang, 'welcome.rulesBody')),
          section(t(lang, 'welcome.nextField'), t(lang, 'welcome.nextStep')),
          section(t(lang, 'welcomeVariants.current', { variant: rolesLine }), t(lang, 'welcomePreview.note')),
        ],
      }),
    ],
    menus: [
      selectMenu(
        'welcome:variant',
        t(lang, 'welcomeVariants.variantPick'),
        WELCOME_VARIANTS.map((key) => ({
          label: t(lang, 'welcomeVariants.variantTitle'),
          value: key,
          description: t(lang, `welcomeVariants.variant.${key}`).slice(0, 100),
        })),
      ),
    ],
    buttons: [
      buttonRow(
        quietButton('welcome:test', t(lang, 'welcomeVariants.test')),
        linkButton(t(lang, 'links.site'), SITE),
      ),
    ],
  };
}

async function welcomePreview(interaction, { lang }) {
  const avatar = interaction.user.displayAvatarURL?.({ size: 128 }) ?? undefined;
  const spec = welcomeVariantSpec(lang, 'new', avatar);
  spec.ephemeral = true;
  return replyPanel(interaction, spec);
}

async function ideas(interaction, { lang, store }) {
  if (!isStaff(interaction.member)) return failPanel(interaction, lang, t(lang, 'ideas.staffOnly'));
  const list = store.ideas(interaction.guildId);
  if (list.length === 0) {
    return replyPanel(interaction, {
      lang,
      image: PIC.support,
      ephemeral: true,
      pages: [page({ title: t(lang, 'ideas.title'), intro: t(lang, 'ideas.empty'), sections: [] })],
    });
  }
  const perPage = 5;
  const pages = [];
  for (let index = 0; index < list.length; index += perPage) {
    pages.push(
      page({
        title: t(lang, 'ideas.title'),
        intro: t(lang, 'ideas.intro'),
        sections: list.slice(index, index + perPage).map((entry, offset) =>
          section(
            `#${String(entry.id).padStart(2, '0')}`,
            `${entry.text.slice(0, 200)} ${S.dot} ${t(lang, 'ideas.by', { user: `<@${entry.by}>` })}`.slice(0, 240),
          ),
        ),
      }),
    );
  }
  return replyPanel(interaction, { lang, image: PIC.support, ephemeral: true, pages, buttons: [] });
}

export const handlers = {
  score,
  audit,
  compare,
  theme,
  colors,
  demos,
  price,
  links,
  faq,
  rules,
  invite,
  serverinfo,
  userinfo,
  stats,
  status,
  'setup-check': setupCheck,
  'welcome-preview': welcomePreview,
  ideas,
};

export { E, failPanel, titleMark };

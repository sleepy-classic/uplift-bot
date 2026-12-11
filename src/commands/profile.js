// /profile and /leaderboard as big panels: avatar as the thumbnail, an XP bar in
// our blocks, badges, the top commands and the rank in the server.

import { ButtonStyle } from 'discord.js';
import { t } from '../i18n.js';
import { levelInfo, rankOf, topLevels } from '../features/levels.js';
import { checkRanks, memberChecks } from '../features/checks.js';
import { S, bar, formatNumber, mono } from '../ui/theme.js';
import { quietButton } from '../ui/components.js';
import { referralCode } from '../features/share.js';
import { refreshLink } from '../features/link.js';
import { buttonRow, page, replyPanel, section } from '../ui/panel.js';

// v1.9.0: four more badges, all from real checks on the wall.
export const BADGE_KEYS = ['first', 'ten', 'helper', 'demo', 'staff', 'founder', 'firstCheck', 'tenChecks', 'tookUpgrade', 'wallStar'];

function daysBetween(from, to = Date.now()) {
  if (!from) return 0;
  return Math.max(0, Math.floor((to - from) / 86_400_000));
}

export function badgesOf({ level = 0, days = 0, xp = 0, isStaff = false, founder = false, checks = {} } = {}) {
  return {
    first: xp > 0,
    ten: days >= 10,
    helper: xp >= 150 || level >= 2,
    demo: level >= 3,
    staff: Boolean(isStaff),
    founder: Boolean(founder),
    firstCheck: Boolean(checks.firstCheck),
    tenChecks: Boolean(checks.tenChecks),
    tookUpgrade: Boolean(checks.tookUpgrade),
    wallStar: Boolean(checks.wallStar),
  };
}

export function profileSpec(
  lang,
  {
    member,
    xp,
    place,
    total,
    topCommands = [],
    guildCreated,
    isStaff = false,
    targetId = null,
    checks = null,
    referral = null,
    linked = false,
  },
) {
  const info = levelInfo(xp);
  const user = member.user;
  const owner = String(targetId ?? user.id);
  const days = daysBetween(member.joinedTimestamp);
  const founder = guildCreated && member.joinedTimestamp ? member.joinedTimestamp - guildCreated < 7 * 86_400_000 : false;
  const earned = badgesOf({ level: info.level, days, xp, isStaff, founder, checks: checks?.badges });
  const badges = BADGE_KEYS.filter((key) => earned[key]).map((key) => `${S.tick} ${t(lang, `badges.${key}`)}`);
  const top = topCommands.length > 0
    ? topCommands.slice(0, 3).map(([name, count]) => `${S.arrow} /${name} ${mono(String(count))}`).join('\n')
    : t(lang, 'profile.noTop');

  return {
    lang,
    image: 'profile',
    thumbnail: user.displayAvatarURL?.({ size: 256 }) ?? undefined,
    pages: [
      page({
        // v1.11.0: the small linked mark next to the name.
        title: `${user.username} ${S.dot} ${t(lang, 'profile.title')}${linked ? ` ${S.dot} ${t(lang, 'linkDot.linked')}` : ''}`,
        intro: t(lang, 'profile.intro'),
        sections: [
          section(
            t(lang, 'profile.level'),
            `**${mono(`L${info.level}`)}** ${bar(info.progress, info.need, 12)}\n${mono(`${formatNumber(info.progress)}/${formatNumber(info.need)}`)} ${t(lang, 'profile.xp')}`,
          ),
          section(
            t(lang, 'profile.messages'),
            `${mono(formatNumber(xp))} ${S.dot} ${t(lang, 'profile.days')} ${mono(String(days))}`,
          ),
          section(
            t(lang, 'profile.joined'),
            member.joinedTimestamp ? `<t:${Math.floor(member.joinedTimestamp / 1000)}:D>` : t(lang, 'common.unknown'),
          ),
        ],
      }),
      page({
        title: t(lang, 'profile.badges'),
        intro: `${t(lang, 'profile.rank')}: ${t(lang, 'profile.place', { place, total })}`,
        sections: [
          section(t(lang, 'profile.badges'), badges.length > 0 ? badges.join('\n') : t(lang, 'profile.noBadges')),
          // v1.9.0: the site checks the member ran.
          // v1.10.0: the member's referral code and how many used it.
          ...(referral
            ? [
                section(
                  t(lang, 'profileExtra.referral'),
                  `${mono(referral.code)} ${S.dot} ${
                    referral.count > 0
                      ? t(lang, 'profileExtra.referralCount', { count: referral.count })
                      : t(lang, 'profileExtra.referralNone')
                  }`,
                ),
              ]
            : []),
          section(
            t(lang, 'profile.checksTitle'),
            checks
              ? `${mono(String(checks.total ?? 0))} ${t(lang, 'profile.checksLine')} ${S.dot} ${mono(String(checks.streak ?? 0))} ${t(lang, 'profile.checksStreak')}`
              : t(lang, 'profile.noChecks'),
          ),
          section(t(lang, 'profile.top'), top),
          section(t(lang, 'profile.rank'), `${mono(`#${place}`)} ${S.dot} ${mono(String(total))} ${bar(Math.max(0, total - place), Math.max(1, total), 10)}`),
        ],
      }),
    ],
    buttons: [
      buttonRow(
        quietButton(`profile:refresh:${owner}`, t(lang, 'profile.refresh')),
        quietButton(`profile:compare:${owner}`, t(lang, 'profile.compare')),
        quietButton('profile:board', t(lang, 'profile.leaderboard')),
        // v1.11.0: the member's sites, and the way to connect an account.
        quietButton('link:sites', t(lang, 'linkDot.mySites')),
        ...(linked ? [] : [quietButton('link:start', t(lang, 'linkDot.connect'))]),
      ),
    ],
  };
}

export function leaderboardSpec(lang, { entries, nameOf, myPlace, myTotal, checkEntries = [], perPage = 10 }) {
  const pages = [];
  for (let index = 0; index < entries.length; index += perPage) {
    const chunk = entries.slice(index, index + perPage);
    const lines = chunk.map((entry, offset) => {
      const place = index + offset + 1;
      const info = levelInfo(entry.xp);
      const mark = place <= 3 ? `${S.mark}` : `${S.dot}`;
      return `${mark} ${mono(`#${place}`.padStart(4, ' '))} ${nameOf(entry.id).slice(0, 24)} ${S.dot} L${info.level} ${S.dot} ${mono(formatNumber(entry.xp))}`;
    });
    pages.push(
      page({
        title: t(lang, 'profile.boardTitle'),
        intro: t(lang, 'profile.boardIntro'),
        sections: [section(t(lang, 'common.list'), lines.join('\n'))],
      }),
    );
  }
  if (pages.length === 0) {
    pages.push(page({ title: t(lang, 'profile.boardTitle'), intro: t(lang, 'common.none'), sections: [] }));
  }
  // v1.9.0: one more page, ranked by site checks instead of points.
  if (checkEntries.length > 0) {
    pages.push(
      page({
        title: t(lang, 'profile.boardChecksTitle'),
        intro: t(lang, 'profile.boardChecksIntro'),
        sections: [
          section(
            t(lang, 'common.list'),
            checkEntries
              .slice(0, 10)
              .map(
                (entry, index) =>
                  `${index < 3 ? S.mark : S.dot} ${mono(`#${index + 1}`.padStart(4, ' '))} ${nameOf(entry.id).slice(0, 24)} ${S.dot} ${mono(formatNumber(entry.total))}`,
              )
              .join('\n'),
          ),
        ],
      }),
    );
  }
  return {
    lang,
    image: 'profile',
    footer: `${t(lang, 'profile.pageLine', { place: myPlace, total: Math.max(myTotal, 1) })}`,
    pages,
    buttons: [buttonRow(quietButton('profile:rank', t(lang, 'profile.myRank')))],
  };
}

async function profile(interaction, { lang, store, stats }) {
  const user = interaction.options.getUser('user') ?? interaction.user;
  const member =
    user.id === interaction.user.id ? interaction.member : await interaction.guild.members.fetch(user.id).catch(() => null);
  if (!member) {
    return replyPanel(interaction, {
      lang,
      image: 'profile',
      ephemeral: true,
      pages: [page({ title: t(lang, 'common.errorTitle'), intro: t(lang, 'common.memberNotFound'), sections: [] })],
    });
  }
  if (user.id === interaction.user.id) {
    // In the background: the panel never waits on the site, and a failure changes nothing.
    refreshLink(store, interaction.guildId, user.id).catch(() => {});
  }
  const entry = store.level(interaction.guildId, user.id);
  const place = rankOf(store, interaction.guildId, user.id);
  return replyPanel(
    interaction,
    profileSpec(lang, {
      member,
      xp: entry.xp,
      place: place.place,
      total: Math.max(place.total, 1),
      topCommands: stats?.topCommands?.(3) ?? [],
      guildCreated: interaction.guild.createdTimestamp,
      checks: memberChecks(store, interaction.guildId, user.id),
      referral: {
        code: referralCode(interaction.guildId, user.id),
        count: store.referralCount?.(interaction.guildId, referralCode(interaction.guildId, user.id)) ?? 0,
      },
      isStaff: Boolean(member.permissions?.has?.('ManageMessages') || member.roles?.cache?.some?.((role) => role.name === 'Admin')),
      linked: store.isLinked(interaction.guildId, user.id),
    }),
  );
}

async function leaderboard(interaction, { lang, store }) {
  const entries = topLevels(store, interaction.guildId, 100);
  const place = rankOf(store, interaction.guildId, interaction.user.id);
  const nameOf = (id) => interaction.guild.members?.cache?.get?.(id)?.displayName ?? `member ${String(id).slice(-4)}`;
  return replyPanel(
    interaction,
    leaderboardSpec(lang, {
      entries,
      nameOf,
      myPlace: place.place,
      myTotal: Math.max(place.total, 1),
      checkEntries: checkRanks(store, interaction.guildId),
    }),
  );
}

export const handlers = { profile, leaderboard };

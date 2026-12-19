// v1.9.0: the live numbers, the wall and the features built on both.
// Every answer is a panel, every number comes from the site or from the store.

import { ButtonStyle, MessageFlags } from 'discord.js';
import { t } from '../i18n.js';
import { config } from '../config.js';
import { isStaff } from '../guards.js';
import { FACTS } from '../knowledge.js';
import { findChannel } from '../setup.js';
import { checkPlace, CHECK_BADGE_KEYS, flameStrip, memberChecks, weekStrip } from '../features/checks.js';
import { chartRows, recordHistory, sevenDayChart, statsPanelSpec, visitsSpec } from '../features/live-stats.js';
import {
  freshWallPayload,
  hallOfFame,
  normalizeSites,
  wallBadge,
  wallPayload,
  wallRandom,
  wallTop,
  wallVisits,
} from '../features/wall.js';
import { GUESS_ROUNDS, guessPayload, startGuess } from '../features/guess.js';
// v1.16.0: the daily card.
import { digestNow } from '../features/daily-digest.js';
// v1.21.0: the weekly report for the team.
import { weeklyNow } from '../features/weekly-report.js';
import { GUESS_MODAL } from '../features/guess.js';
import { levelInfo } from '../features/levels.js';
import {
  S,
  SITE_STYLES,
  bar,
  designByKey,
  formatNumber,
  formatDuration,
  mono,
} from '../ui/theme.js';
import { linkButton, selectRow, siteRows } from '../ui/components.js';
import { rankCard } from '../ui/embeds.js';
import { actionButton, buildPanelPayload, buttonRow, page, replyPanel, section } from '../ui/panel.js';
import { deferFirst, nextStep, replyAfter } from '../features/network-reply.js';

const E = MessageFlags.Ephemeral;
const SITE = config.siteUrl;

function notice(lang, text, title = null) {
  return {
    lang,
    pages: [page({ title: title ?? t(lang, 'common.errorTitle'), intro: text, sections: [] })],
  };
}

function staffOnly(interaction, lang) {
  return isStaff(interaction.member) ? null : replyPanel(interaction, { ...notice(lang, t(lang, 'common.staffOnly')), ephemeral: true });
}

function dash(lang, value) {
  return value === null || value === undefined ? t(lang, 'live.none') : formatNumber(value);
}

// Reads the numbers once, keeps the seven-day history and returns the view.
export async function readStats(live, store, guildId, { force = false } = {}) {
  const now = Date.now();
  let view = live ? await live.get({ force }) : { status: 'warm', data: null, at: null, reason: 'noKey' };
  if (view.status === 'ok' && view.data) recordHistory(store, guildId, view.data, now);
  view = { ...view, history: store?.live?.(guildId)?.history ?? [] };
  return view;
}

export async function wallSites(live, store, guildId) {
  const stored = normalizeSites(store?.meta?.(guildId)?.['wall.sites']);
  if (stored.length > 0) return stored;
  const view = await readStats(live, store, guildId);
  const fresh = normalizeSites(view?.data?.sites);
  if (fresh.length > 0) store?.setMeta?.(guildId, 'wall.sites', fresh);
  return fresh;
}

// ------------------------------------------------------------------- live stats

async function stats(interaction, { lang, store, live }) {
  await deferFirst(interaction);
  const view = await readStats(live, store, interaction.guildId);
  return replyPanel(interaction, statsPanelSpec(lang, view, { siteUrl: SITE, store, guildId: interaction.guildId }));
}

async function visits(interaction, { lang, store, live }) {
  await deferFirst(interaction);
  const view = await readStats(live, store, interaction.guildId);
  return replyPanel(interaction, visitsSpec(lang, view));
}

// ---------------------------------------------------------------------- the wall

function wallLines(lang, sites) {
  return sites
    .map((site, index) => {
      const gain = site.scoreBefore !== null && site.scoreAfter !== null ? site.scoreAfter - site.scoreBefore : null;
      const scores = `${site.scoreBefore ?? '?'} → ${site.scoreAfter ?? '?'}`;
      // v1.10.0: the visits after the upgrade, when the feed has them.
      const visits =
        typeof site.visits === 'number' && site.visits > 0
          ? ` ${S.dot} ${t(lang, 'wallExtra.visits', { count: formatNumber(site.visits) })}`
          : '';
      return `${S.mark} **${site.title}** ${S.dot} ${mono(sites.length > 9 ? String(index + 1).padStart(2, ' ') : '')} ${scores}${
        gain === null ? '' : ` ${mono(`+${gain}`)}`
      }\n-# ${site.host} ${S.dot} ${t(lang, 'wall.styleLine', { style: site.style || t(lang, 'wall.styleMissing') })} ${S.dot} ${wallBadge(lang, site)}${visits}`;
    })
    .join('\n');
}

async function wall(interaction, { lang, store, live }) {
  await deferFirst(interaction);
  const sites = await wallSites(live, store, interaction.guildId);
  const view = interaction.options.getSubcommand(false) ?? 'show';

  if (sites.length === 0) {
    return replyPanel(interaction, { ...notice(lang, t(lang, 'wall.empty'), t(lang, 'wall.title')), image: 'sites' });
  }

  if (view === 'top') {
    // v1.26.0: the wall as a ranked card: place, name, the score bar, the number.
    const best = wallTop(sites, 10);
    const embed = rankCard(lang, {
      title: t(lang, 'wall.topTitle'),
      intro: t(lang, 'wall.topIntro'),
      rows: best.map((site) => ({
        id: site.host,
        name: site.title || site.host,
        value: site.scoreAfter ?? site.scoreBefore ?? 0,
      })),
    });
    return replyAfter(interaction, { embeds: [embed], components: siteRows(lang, ['demo', 'check']) });
  }

  if (view === 'visits') {
    const best = wallVisits(sites, 10);
    return replyPanel(interaction, {
      lang,
      image: 'sites',
      picture: 'small',
      pages: [
        page({
          title: t(lang, 'wallExtra.visitsTitle'),
          intro: t(lang, 'wallExtra.visitsIntro'),
          sections: [
            section(
              t(lang, 'common.list'),
              best.length === 0 ? t(lang, 'wallExtra.visitsEmpty') : wallLines(lang, best),
            ),
          ],
        }),
      ],
      buttons: [buttonRow(linkButton(t(lang, 'live.openSite'), SITE))],
    });
  }

  if (view === 'random') {
    const site = wallRandom(sites);
    return replyPanel(interaction, {
      lang,
      image: 'sites',
      picture: 'small',
      pages: [
        page({
          title: t(lang, 'wall.randomTitle'),
          intro: t(lang, 'wall.intro'),
          sections: [section(t(lang, 'common.list'), wallLines(lang, [site]))],
        }),
      ],
      buttons: [
        buttonRow(
          linkButton(t(lang, 'wall.openNew'), site.afterUrl),
          linkButton(t(lang, 'wall.openOld'), site.beforeUrl),
          linkButton(t(lang, 'live.openSite'), `${SITE}/#examples`),
        ),
      ],
    });
  }

  const { payload } = freshWallPayload(lang, sites, 0);
  const list = normalizeSites(sites).length;
  if (list === 0) return replyPanel(interaction, notice(lang, t(lang, 'wall.empty'), t(lang, 'wall.title')));
  if (interaction.deferred || interaction.replied) return interaction.editReply(payload);
  return interaction.reply(payload);
}

// ----------------------------------------------------------------- v1.9.0 rest

async function subscribe(interaction, { lang, store }) {
  const on = store.isSubscribed(interaction.guildId, interaction.user.id);
  if (on) store.unsubscribe(interaction.guildId, interaction.user.id);
  else store.subscribe(interaction.guildId, interaction.user.id);
  return replyPanel(interaction, {
    lang,
    ephemeral: true,
    pages: [
      page({
        title: t(lang, 'subscribe.title'),
        intro: on ? t(lang, 'subscribe.off') : t(lang, 'subscribe.on'),
        sections: [section(t(lang, 'subscribe.intro'), t(lang, 'subscribe.how'))],
      }),
    ],
  });
}

async function digest(interaction, { lang, store, live }) {
  const denied = staffOnly(interaction, lang);
  if (denied) return denied;
  await deferFirst(interaction, { ephemeral: true });
  const view = await readStats(live, store, interaction.guildId);
  const data = view.data;

  // v1.21.0: the staff can post the weekly report at once, without waiting for Sunday.
  if (interaction.options?.getBoolean?.('weekly')) {
    const result = await weeklyNow(interaction.guild, { store, lang });
    const rawIntro = result.ok
      ? t(lang, 'weekly.posted', { day: result.day })
      : t(lang, result.reason === 'posted' ? 'weekly.already' : 'weekly.noChannel', { day: result.day ?? '' });
    const intro = result.ok || result.reason === 'posted' ? rawIntro : `${rawIntro} ${nextStep(lang, 'channel')}`;
    return replyPanel(interaction, {
      lang,
      ephemeral: true,
      pages: [page({ title: t(lang, 'weekly.title'), intro, sections: [] })],
    });
  }
  // v1.16.0: the staff can post the daily card at once, without waiting for 08:00.
  if (interaction.options?.getBoolean?.('post')) {
    const result = await digestNow(interaction.guild, {
      store,
      lang,
      data: view.status === 'ok' ? data : null,
    });
    const rawIntro = result.ok
      ? t(lang, 'daily.posted', { day: result.day })
      : t(lang, result.reason === 'posted' ? 'daily.already' : 'daily.noChannel', { day: result.day ?? '' });
    const intro = result.ok || result.reason === 'posted' ? rawIntro : `${rawIntro} ${nextStep(lang, 'channel')}`;
    return replyPanel(interaction, {
      lang,
      ephemeral: true,
      pages: [page({ title: t(lang, 'daily.title'), intro, sections: [] })],
    });
  }
  const sites = normalizeSites(store.meta?.(interaction.guildId)?.['wall.sites']);
  const feedback = store.feedbackCount(interaction.guildId);
  const tickets = store.tickets(interaction.guildId);
  const assistant = store.assistantStats(interaction.guildId);
  const checks = Object.values(store.checks(interaction.guildId) ?? {}).reduce(
    (sum, record) => sum + Number(record?.total ?? 0),
    0,
  );

  if (view.status !== 'ok') {
    return replyPanel(interaction, { ...notice(lang, t(lang, 'live.warmingIntro'), t(lang, 'digest.title')), ephemeral: true });
  }

  return replyPanel(interaction, {
    lang,
    image: 'commands',
    picture: 'small',
    ephemeral: true,
    pages: [
      page({
        title: t(lang, 'digest.title'),
        intro: t(lang, 'digest.intro'),
        sections: [
          section(t(lang, 'live.visitors'), t(lang, 'digest.visitors', {
            week: dash(lang, data.visitors.week),
            today: dash(lang, data.visitors.today),
          })),
          section(t(lang, 'live.checks'), t(lang, 'digest.checks', {
            total: dash(lang, data.checks.total),
            today: dash(lang, data.checks.today),
          })),
          section(t(lang, 'live.upgrades'), t(lang, 'digest.upgrades', { total: dash(lang, data.upgrades.total) })),
          section(t(lang, 'digest.wall'), sites.length === 0 ? t(lang, 'wall.empty') : wallLines(lang, wallTop(sites, 3))),
          section(
            t(lang, 'digest.team'),
            `${t(lang, 'digest.feedback', { average: feedback.average?.toFixed(1) ?? '0', count: feedback.count })} ${S.dot} ${t(
              lang,
              'digest.tickets',
              { open: tickets.opened - tickets.closed, closed: tickets.closedToday },
            )} ${S.dot} ${t(lang, 'digest.assistant', { count: assistant.questions })} ${S.dot} ${t(lang, 'digest.members', {
              count: formatNumber(checks),
            })}`,
          ),
        ],
      }),
    ],
    buttons: [buttonRow(linkButton(t(lang, 'live.openSite'), SITE))],
  });
}

async function goal(interaction, { lang, store, live }) {
  await deferFirst(interaction);
  const view = await readStats(live, store, interaction.guildId);
  if (view.status !== 'ok') return replyPanel(interaction, notice(lang, t(lang, 'live.warmingIntro'), t(lang, 'goal.title')));
  const total = view.data.checks.total ?? 0;
  const next = total > 0 && total % 100 === 0 ? total : Math.ceil((total + 1) / 100) * 100;
  const base = next - 100;
  const inside = Math.max(0, total - base);
  return replyPanel(interaction, {
    lang,
    pages: [
      page({
        title: t(lang, 'goal.title'),
        intro: t(lang, 'goal.intro'),
        sections: [
          section(t(lang, 'goal.line'), `## ${mono(String(total))}\n${bar(inside, 100, 14)}\n-# ${t(lang, 'goal.next', {
            next,
            left: Math.max(0, next - total),
          })}`),
        ],
      }),
    ],
    buttons: [buttonRow(linkButton(t(lang, 'live.openSite'), SITE))],
  });
}

async function milestone(interaction, { lang, store, live }) {
  const denied = staffOnly(interaction, lang);
  if (denied) return denied;
  await deferFirst(interaction, { ephemeral: true });
  const view = await readStats(live, store, interaction.guildId);
  if (view.status !== 'ok') return replyPanel(interaction, { ...notice(lang, t(lang, 'live.warmingIntro'), t(lang, 'milestone.title')), ephemeral: true });

  const channel = await findChannel(interaction.guild, 'announcements');
  if (!channel) return replyPanel(interaction, { ...notice(lang, t(lang, 'milestone.noChannel'), t(lang, 'milestone.title')), ephemeral: true });

  const data = view.data;
  const spec = {
    lang,
    pages: [
      page({
        title: t(lang, 'milestone.title'),
        intro: t(lang, 'milestone.intro'),
        sections: [
          section(t(lang, 'live.checks'), `## ${dash(lang, data.checks.total)}`),
          section(t(lang, 'live.sites'), `${dash(lang, data.upgrades.total)} ${t(lang, 'milestone.upgraded')}`),
          section(t(lang, 'live.waitlist'), `${dash(lang, data.waitlist)} ${t(lang, 'milestone.waiting')}`),
        ],
      }),
    ],
    buttons: [buttonRow(linkButton(t(lang, 'live.openSite'), SITE))],
  };
  await channel.send(buildPanelPayload(spec, 0, null)).catch(() => null);
  return replyPanel(interaction, {
    ...notice(lang, t(lang, 'milestone.posted', { channel: `<#${channel.id}>` }), t(lang, 'milestone.title')),
    ephemeral: true,
  });
}

async function siteOfTheWeek(interaction, { lang, store, live }) {
  const denied = staffOnly(interaction, lang);
  if (denied) return denied;
  await deferFirst(interaction, { ephemeral: true });
  const sites = await wallSites(live, store, interaction.guildId);
  const asked = (interaction.options.getString('host') ?? '').trim().toLowerCase();
  const site = asked
    ? sites.find((entry) => entry.host === asked || entry.host.startsWith(asked))
    : hallOfFame(sites);
  if (!site) return replyPanel(interaction, { ...notice(lang, t(lang, 'week.empty'), t(lang, 'week.title')), ephemeral: true });

  const record = store.setSiteOfWeek(interaction.guildId, { ...site, at: Date.now(), by: interaction.user.id });
  const spec = {
    lang,
    image: 'sites',
    picture: 'small',
    pages: [
      page({
        title: t(lang, 'week.title'),
        intro: t(lang, 'week.intro'),
        sections: [section(t(lang, 'week.best'), weekLine(lang, record))],
      }),
    ],
    buttons: [
      buttonRow(
        linkButton(t(lang, 'wall.openNew'), record.afterUrl),
        linkButton(t(lang, 'wall.openOld'), record.beforeUrl),
      ),
    ],
  };

  const channel = await findChannel(interaction.guild, 'wall');
  if (channel) {
    const message = await channel.send(buildPanelPayload(spec, 0, null)).catch(() => null);
    await message?.pin?.().catch?.(() => {});
  }
  return replyPanel(interaction, { ...spec, ephemeral: true });
}

function weekLine(lang, site) {
  if (!site) return t(lang, 'week.empty');
  return `${S.mark} **${site.title}** ${S.dot} ${site.host}\n${mono(`${site.scoreBefore ?? '?'} → ${site.scoreAfter ?? '?'}`)} ${S.dot} ${t(
    lang,
    'wall.styleLine',
    { style: site.style || t(lang, 'wall.styleMissing') },
  )}\n${S.tick} ${wallBadge(lang, site)}`;
}

async function hallOfFameCommand(interaction, { lang, store, live }) {
  await deferFirst(interaction);
  const sites = await wallSites(live, store, interaction.guildId);
  const best = hallOfFame(sites);
  if (!best) return replyPanel(interaction, { ...notice(lang, t(lang, 'hall.empty'), t(lang, 'hall.title')), image: 'sites' });
  return replyPanel(interaction, {
    lang,
    image: 'sites',
    picture: 'small',
    pages: [
      page({ title: t(lang, 'hall.title'), intro: t(lang, 'hall.intro'), sections: [section(t(lang, 'hall.best'), weekLine(lang, best))] }),
    ],
    buttons: [buttonRow(linkButton(t(lang, 'wall.openNew'), best.afterUrl), linkButton(t(lang, 'wall.openOld'), best.beforeUrl))],
  });
}

async function guess(interaction, { lang, store, live }) {
  await deferFirst(interaction);
  const sites = await wallSites(live, store, interaction.guildId);
  if (sites.length < GUESS_ROUNDS) {
    return replyPanel(interaction, { ...notice(lang, t(lang, 'guess.noSites'), t(lang, 'guess.title', { round: 1, rounds: GUESS_ROUNDS })), ephemeral: true });
  }
  const state = startGuess(store, interaction.guildId, interaction.channelId, interaction.user.id, sites);
  if (!state) return replyPanel(interaction, { ...notice(lang, t(lang, 'guess.noSites'), t(lang, 'guess.title', { round: 1, rounds: GUESS_ROUNDS })), ephemeral: true });
  return replyAfter(interaction, guessPayload(lang, state));
}

function startStreakLane(lang, checks) {
  return `## ${flameStrip(checks.streak)}\n-# ${t(lang, 'streak.week', { days: checks.streak })} ${weekStrip(checks.days)}`;
}

async function streak(interaction, { lang, store }) {
  const user = interaction.options.getUser('member') ?? interaction.user;
  const checks = memberChecks(store, interaction.guildId, user.id);
  return replyPanel(interaction, {
    lang,
    image: 'profile',
    picture: 'small',
    pages: [
      page({
        title: t(lang, 'streak.title'),
        intro: t(lang, 'streak.intro'),
        sections: [
          section(t(lang, 'streak.line'), startStreakLane(lang, checks)),
          section(t(lang, 'myStats.checks'), `${mono(String(checks.total))} ${S.dot} ${t(lang, 'streak.total', { host: checks.hosts.slice(-1)[0] ?? t(lang, 'live.none') })}`),
        ],
      }),
    ],
  });
}

export function styleVoteSpec(lang, store, guildId) {
  const votes = SITE_STYLES.map((style) => ({
    ...style,
    count: store.voteCount(guildId, `style:${style.key}`).up,
  }));
  const total = votes.reduce((sum, style) => sum + style.count, 0);
  const lines = votes
    .sort((a, b) => b.count - a.count)
    .map(
      (style) =>
        `${style.name.padEnd(10, ' ')} ${mono(String(style.count).padStart(2, ' '))} ${bar(style.count, Math.max(1, total), 8)}`,
    )
    .join('\n');
  return {
    lang,
    pages: [
      page({
        title: t(lang, 'styleVote.title'),
        intro: t(lang, 'styleVote.intro'),
        sections: [section(t(lang, 'styleVote.results', { count: total }), lines)],
      }),
    ],
    menus: [
      selectRow(
        'style:pick',
        t(lang, 'styleVote.pick'),
        SITE_STYLES.map((style) => ({ label: style.name, value: style.key, description: style.line })),
      ),
    ],
    buttons: [buttonRow(linkButton(t(lang, 'links.site'), `${SITE}/#designs`))],
  };
}

async function styleVote(interaction, { lang, store }) {
  return replyPanel(interaction, styleVoteSpec(lang, store, interaction.guildId));
}

async function randomSite(interaction, { lang }) {
  const demo = FACTS.demos[Math.floor(Math.random() * FACTS.demos.length)];
  const design = designByKey('quiet');
  return replyPanel(interaction, {
    lang,
    image: 'sites',
    picture: 'small',
    pages: [
      page({
        title: t(lang, 'randomSite.title', { name: demo.name }),
        intro: t(lang, 'randomSite.intro'),
        sections: [
          section(t(lang, 'randomSite.what'), demo.what),
          section(t(lang, 'randomSite.style'), t(lang, 'randomSite.styleLine', { style: design?.name ?? 'Quiet' })),
        ],
      }),
    ],
    buttons: [buttonRow(linkButton(t(lang, 'randomSite.open'), `${SITE}${demo.path}`))],
  });
}

async function myStats(interaction, { lang, store }) {
  const user = interaction.options.getUser('member') ?? interaction.user;
  const checks = memberChecks(store, interaction.guildId, user.id);
  const place = checkPlace(store, interaction.guildId, user.id);
  const level = levelInfo(store.level(interaction.guildId, user.id).xp);
  const badges = CHECK_BADGE_KEYS.filter((key) => checks.badges.includes(key)).map((key) => `${S.tick} ${t(lang, `badges.${key}`)}`);

  return replyPanel(interaction, {
    lang,
    image: 'profile',
    picture: 'small',
    pages: [
      page({
        title: t(lang, 'myStats.title'),
        intro: t(lang, 'myStats.intro'),
        sections: [
          section(t(lang, 'streak.line'), startStreakLane(lang, checks)),
          section(
            t(lang, 'myStats.checks'),
            `${t(lang, 'myStats.checkLine', { total: checks.total, hosts: checks.hosts.length })} ${S.dot} ${t(lang, 'myStats.rank', {
              place: place.place ?? '-',
              total: place.total,
            })}`,
          ),
          section(t(lang, 'profile.level'), `${mono(`L${level.level}`)} ${bar(level.progress, level.need, 8)}`),
          section(t(lang, 'myStats.badges'), badges.length > 0 ? badges.join('\n') : t(lang, 'myStats.noBadges')),
        ],
      }),
    ],
  });
}

// The staff page on /feedback.
export function feedbackStatsPage(lang, store, guildId) {
  const list = store.feedback(guildId);
  const stats = store.feedbackCount(guildId);
  const today = new Date().toISOString().slice(0, 10);
  const todayCount = list.filter((entry) => new Date(entry.at).toISOString().slice(0, 10) === today).length;
  const lines = [5, 4, 3, 2, 1]
    .map((stars) => {
      const count = list.filter((entry) => Number(entry.stars) === stars).length;
      return `${stars} ${S.dot} ${mono(String(count).padStart(2, ' '))} ${bar(count, Math.max(1, list.length), 8)}`;
    })
    .join('\n');
  return page({
    title: t(lang, 'feedbackStats.title'),
    intro: t(lang, 'feedbackStats.intro'),
    sections: [
      section(
        t(lang, 'feedbackStats.average'),
        `## ${stats.average === null ? '-' : stats.average.toFixed(1)}\n-# ${t(lang, 'feedbackStats.count', {
          count: stats.count,
          today: todayCount,
        })}`,
      ),
      section(t(lang, 'feedbackStats.stars'), lines),
    ],
  });
}

export const handlers = {
  stats,
  visits,
  wall,
  subscribe,
  digest,
  goal,
  milestone,
  'site-of-the-week': siteOfTheWeek,
  'hall-of-fame': hallOfFameCommand,
  guess,
  streak,
  'style-vote': styleVote,
  random: randomSite,
  'my-stats': myStats,
};

// Used by the router: the same quiz card, with its state.
export { guessPayload as guessCard, startStreakLane, wallLines };

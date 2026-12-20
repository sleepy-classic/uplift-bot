// v1.33.0: /mydata. One private, plain list of what the bot stores about a
// member, with the reason and the keep time for each item, and a delete path
// behind a typed confirm. Guild language and settings are a separate admin
// path and are never deleted by a member.

import fs from 'node:fs';
import path from 'node:path';
import {
  ActionRowBuilder,
  EmbedBuilder,
  MessageFlags,
  ModalBuilder,
  PermissionFlagsBits,
  TextInputBuilder,
  TextInputStyle,
} from 'discord.js';
import { t, langLabel } from '../i18n.js';
import { config } from '../config.js';
import { isAdmin } from '../guards.js';
import { quietButton, row } from '../ui/components.js';
import { readLog, writeLog } from './ticket-log.js';
import { cleanName, readIndex, transcriptDir, transcriptsOf, writeIndex } from './transcripts.js';

export const MYDATA_IDS = {
  DELETE: 'mydata:delete',
  GUILD: 'mydata:guild',
  GUILD_OPEN: 'mydata:guild-open',
  CONFIRM_MEMBER: 'mydata:confirm:member',
  CONFIRM_GUILD: 'mydata:confirm:guild',
};

export const ITEM_KEYS = [
  'profile',
  'ageConfirmation',
  'language',
  'builds',
  'upgrades',
  'linked',
  'checks',
  'tickets',
  'transcripts',
  'warnings',
  'notes',
  'applications',
  'ideas',
  'polls',
  'feedback',
  'reminders',
  'giveaways',
  'subscribers',
  'levels',
  'badges',
  'briefs',
  'referrals',
  'assistant',
  'answers',
  'votes',
  'cooldowns',
  'pendingReset',
  'guess',
];

const E = MessageFlags.Ephemeral;
const FIELDS_PER_EMBED = 12;
const KEEP_KEYS = {
  language: 'guildLanguage',
  linked: 'linked',
  tickets: 'tickets',
  transcripts: 'transcripts',
  briefs: 'briefs',
  assistant: 'assistant',
  answers: 'answers',
  cooldowns: 'cooldowns',
  pendingReset: 'pendingReset',
};

function idOf(value) {
  return String(value ?? '');
}

function hasId(list, userId) {
  return Array.isArray(list) && list.map(String).includes(userId);
}

export function whenText(at, lang = 'en') {
  const ms = Number(at);
  if (!Number.isFinite(ms) || ms <= 0) return t(lang, 'mydata.unknown');
  return new Date(ms).toISOString().slice(0, 16).replace('T', ' ');
}

export function isConfirmWord(value) {
  const clean = String(value ?? '').trim().toUpperCase();
  return clean === 'DELETE' || clean === 'LÖSCHEN';
}

export function isGuildOwner(interaction) {
  const id = idOf(interaction?.user?.id);
  const owner = interaction?.guild?.ownerId ?? interaction?.guild?.owner?.id ?? null;
  return Boolean(id && owner && id === String(owner));
}

export function canManageGuild(interaction) {
  if (isGuildOwner(interaction)) return true;
  if (config.botOwnerId && idOf(interaction?.user?.id) === String(config.botOwnerId)) return true;
  if (interaction?.member?.permissions?.has?.(PermissionFlagsBits.Administrator)) return true;
  return Boolean(isAdmin(interaction?.member));
}

// Reads every real member-level record in this guild store plus the two files.
export function collectMemberData({ store, guildId, userId, dir = config.dataDir } = {}) {
  const items = [];
  if (!store || !guildId || !userId) return items;
  const user = idOf(userId);
  const entry = store.guild(guildId);
  const meta = entry.meta ?? {};
  const push = (key, data) => items.push({ key, data });

  const profile = entry.members?.[user] ?? null;
  if (profile) {
    push('profile', {
      id: user,
      displayName: profile.displayName || '',
      firstSeen: Number(profile.firstSeen ?? 0),
    });
  }

  const age = entry.ageConfirmations?.[user] ?? null;
  if (age) push('ageConfirmation', { at: Number(age.at ?? 0), method: String(age.method ?? 'button') });

  const guildLang = typeof store.language === 'function' ? store.language(guildId) : 'en';
  const guildSet = typeof store.languageSet === 'function' ? Boolean(store.languageSet(guildId)) : false;
  const ownLang = typeof store.memberLanguage === 'function' ? store.memberLanguage(guildId, user) : null;
  if (guildSet || ownLang) {
    push('language', { guildLang, guildSet, ownLang, ownSet: Boolean(ownLang) });
  }

  const builds = entry.buildRuns?.[user] ?? [];
  if (builds.length > 0) push('builds', { runs: builds });
  const upgrades = entry.upgradeRuns?.[user] ?? [];
  if (upgrades.length > 0) push('upgrades', { runs: upgrades });

  const link = meta.links?.[user] ?? null;
  if (link) push('linked', link);

  const check = entry.checks?.[user] ?? null;
  if (check && (Number(check.total ?? 0) > 0 || (check.days ?? []).length > 0 || Object.keys(check.hosts ?? {}).length > 0)) {
    push('checks', {
      total: Number(check.total ?? 0),
      days: (check.days ?? []).length,
      hosts: Object.keys(check.hosts ?? {}),
    });
  }

  const log = readLog(dir);
  const ownTickets = log.items.filter((item) => idOf(item.userId) === user);
  const handledTickets = log.items.filter((item) => idOf(item.claimedBy) === user || idOf(item.closedBy) === user);
  const rooms = Object.entries(entry.ticketRooms ?? {})
    .filter(([, room]) => idOf(room?.userId) === user)
    .map(([channelId, room]) => ({ channelId, openedAt: Number(room?.openedAt ?? 0) }));
  const ownRatings = (meta.ratings ?? []).filter((rating) => idOf(rating?.by) === user);
  const handledRatings = (meta.ratings ?? []).filter((rating) => idOf(rating?.staffId) === user);
  if (ownTickets.length > 0 || handledTickets.length > 0 || rooms.length > 0 || ownRatings.length > 0 || handledRatings.length > 0) {
    push('tickets', {
      items: ownTickets,
      handled: handledTickets.length,
      rooms,
      ratings: ownRatings.length,
      handledRatings: handledRatings.length,
    });
  }

  const transcripts = transcriptsOf(user, { dir });
  if (transcripts.length > 0) push('transcripts', { items: transcripts });

  const warns = entry.warns?.[user] ?? [];
  if (warns.length > 0) push('warnings', { items: warns });

  const ownNotes = entry.notes?.[user] ?? [];
  let writtenNotes = 0;
  for (const list of Object.values(entry.notes ?? {})) {
    for (const note of Array.isArray(list) ? list : []) {
      if (idOf(note?.by) === user) writtenNotes += 1;
    }
  }
  if (ownNotes.length > 0 || writtenNotes > 0) {
    push('notes', { items: ownNotes, written: writtenNotes });
  }

  const ownApplications = (entry.applications ?? []).filter((app) => idOf(app?.userId) === user);
  const decisions = (entry.applications ?? []).filter((app) => idOf(app?.decidedBy) === user).length;
  if (ownApplications.length > 0 || decisions > 0 || entry.applied?.[user] !== undefined) {
    push('applications', { items: ownApplications, decisions });
  }

  const ideas = (entry.ideas ?? []).filter((idea) => idOf(idea?.by) === user);
  if (ideas.length > 0) push('ideas', { items: ideas });

  const polls = [];
  for (const poll of entry.polls ?? []) {
    const created = idOf(poll?.by) === user;
    const voted = (poll?.options ?? []).find((option) => hasId(option?.votes, user));
    if (!created && !voted) continue;
    polls.push({
      question: String(poll?.question ?? ''),
      at: Number(poll?.at ?? 0),
      created,
      voted: voted ? String(voted.text ?? '') : '',
    });
  }
  if (polls.length > 0) push('polls', { items: polls });

  const feedback = (entry.feedback ?? []).filter((item) => idOf(item?.by) === user);
  if (feedback.length > 0) push('feedback', { items: feedback });

  const reminders = (entry.reminders ?? []).filter((item) => idOf(item?.userId) === user);
  if (reminders.length > 0) push('reminders', { items: reminders });

  const giveaways = [];
  for (const giveaway of entry.giveaways ?? []) {
    let role = '';
    if (idOf(giveaway?.hostId) === user) role = 'hosted';
    else if (idOf(giveaway?.winnerId) === user) role = 'won';
    else if (hasId(giveaway?.entries, user)) role = 'entered';
    if (!role) continue;
    giveaways.push({
      prize: String(giveaway?.prize ?? ''),
      at: Number(giveaway?.at ?? giveaway?.endsAt ?? 0),
      role,
    });
  }
  if (giveaways.length > 0) push('giveaways', { items: giveaways });

  if (hasId(entry.subscribers, user)) push('subscribers', {});

  const level = entry.levels?.[user] ?? null;
  if (level) push('levels', { xp: Number(level.xp ?? 0), at: Number(level.at ?? 0) });

  const badgeTable = meta.badges?.[user] ?? null;
  if (badgeTable && Object.keys(badgeTable).length > 0) {
    push('badges', { items: Object.entries(badgeTable).map(([badge, at]) => ({ badge, at: Number(at) })) });
  }

  const briefs = meta.briefs?.[user] ?? [];
  if (Array.isArray(briefs) && briefs.length > 0) push('briefs', { items: briefs });

  const referralCode = meta['referral.by']?.[user] ?? '';
  const referralUses = Object.entries(meta.referrals ?? {})
    .filter(([, list]) => hasId(list, user))
    .map(([code]) => code);
  if (referralCode || referralUses.length > 0) {
    push('referrals', { code: String(referralCode || referralUses[0] || ''), count: referralUses.length });
  }

  const asks = entry.assistant?.members?.[user] ?? [];
  const threads = Object.entries(entry.assistant?.threads ?? {})
    .filter(([, thread]) => idOf(thread?.userId) === user)
    .map(([channelId, thread]) => ({ channelId, at: Number(thread?.at ?? 0) }));
  const talks = meta.talks?.[user] ?? [];
  if (asks.length > 0 || threads.length > 0 || talks.length > 0) {
    push('assistant', { times: asks, threads, talks });
  }

  const answers = (meta.answers ?? []).filter((answer) => idOf(answer?.userId) === user);
  const answerVotes = [];
  for (const [answerId, voters] of Object.entries(meta.votes?.seen ?? {})) {
    if (voters && voters[user] !== undefined) answerVotes.push({ answerId, at: Number(voters[user]) });
  }
  if (answers.length > 0 || answerVotes.length > 0) {
    push('answers', { answers, votes: answerVotes });
  }

  const votes = [];
  for (const [key, record] of Object.entries(entry.votes ?? {})) {
    const direction = hasId(record?.up, user) ? 'up' : hasId(record?.down, user) ? 'down' : '';
    if (direction) votes.push({ key, direction });
  }
  if (votes.length > 0) push('votes', { items: votes });

  const cooldowns = Object.entries(entry.rate ?? {})
    .filter(([key]) => key === user || key.split(':').includes(user))
    .map(([key, at]) => ({ key, at: Number(at) }));
  if (cooldowns.length > 0) push('cooldowns', { items: cooldowns });

  const pending = entry.reset?.pending ?? null;
  if (pending && idOf(pending.by) === user) push('pendingReset', { at: Number(pending.at ?? 0) });

  let started = 0;
  let guesses = 0;
  let wins = 0;
  for (const state of Object.values(entry.guess ?? {})) {
    if (!state || typeof state !== 'object') continue;
    const isStarter = idOf(state.starter) === user;
    const hasGuess = Boolean(state.guesses && Object.prototype.hasOwnProperty.call(state.guesses, user));
    const won = Number(state.wins?.[user] ?? 0);
    const lastWinner = hasId(state.last?.winners, user);
    if (!isStarter && !hasGuess && won === 0 && !lastWinner) continue;
    if (isStarter) started += 1;
    if (hasGuess) guesses += 1;
    wins += won;
  }
  if (started > 0 || guesses > 0 || wins > 0) push('guess', { started, guesses, wins });

  return items;
}

function lineList(lang, lines) {
  return lines.length > 0 ? lines.join('\n') : t(lang, 'mydata.none');
}

function valueOf(lang, item) {
  const { key, data } = item;
  const none = t(lang, 'mydata.none');
  const unknown = t(lang, 'mydata.unknown');
  const yes = t(lang, 'mydata.yes');
  const no = t(lang, 'mydata.no');
  switch (key) {
    case 'profile':
      return t(lang, 'mydata.items.profile.value', {
        id: data.id,
        name: data.displayName || unknown,
        when: whenText(data.firstSeen, lang),
      });
    case 'ageConfirmation':
      return t(lang, 'mydata.items.ageConfirmation.value', {
        when: whenText(data.at, lang),
        method: data.method === 'button' ? t(lang, 'mydata.ageButton') : String(data.method ?? ''),
      });
    case 'language':
      return t(lang, 'mydata.items.language.value', {
        lang: langLabel(data.guildLang),
        guildSet: data.guildSet ? yes : no,
        own: data.ownLang ? langLabel(data.ownLang) : none,
        ownSet: data.ownSet ? yes : no,
      });
    case 'builds':
    case 'upgrades': {
      const lines = data.runs.map((run) =>
        t(lang, 'mydata.lines.run', {
          when: whenText(run.at, lang),
          url: run.url || t(lang, 'mydata.noAddress'),
        }),
      );
      return t(lang, `mydata.items.${key}.value`, { count: data.runs.length, lines: lineList(lang, lines) });
    }
    case 'linked':
      return t(lang, 'mydata.items.linked.value', {
        name: data.name || none,
        sites: Number(data.sites ?? 0),
        builds: Number(data.builds ?? 0),
        when: whenText(data.at, lang),
      });
    case 'checks':
      return t(lang, 'mydata.items.checks.value', {
        total: data.total,
        days: data.days,
        hosts: data.hosts.length > 0 ? data.hosts.join(', ') : none,
      });
    case 'tickets': {
      const lines = data.items.map((ticket) =>
        t(lang, 'mydata.lines.ticket', {
          id: ticket.id ?? '-',
          when: whenText(ticket.openedAt, lang),
          category: ticket.category || none,
          link: ticket.link || ticket.what || ticket.details || none,
        }),
      );
      const roomLines = data.rooms.map((room) =>
        t(lang, 'mydata.lines.ticketRoom', { when: whenText(room.openedAt, lang) }),
      );
      return t(lang, 'mydata.items.tickets.value', {
        count: data.items.length,
        lines: lineList(lang, lines),
        rooms: lineList(lang, roomLines),
        ratings: data.ratings,
        handled: data.handled,
        handledRatings: data.handledRatings,
      });
    }
    case 'transcripts': {
      const lines = data.items.map((entry) =>
        t(lang, 'mydata.lines.transcript', {
          number: entry.number ?? '-',
          when: whenText(entry.at, lang),
          messages: Number(entry.messages ?? 0),
        }),
      );
      return t(lang, 'mydata.items.transcripts.value', { count: data.items.length, lines: lineList(lang, lines) });
    }
    case 'warnings': {
      const lines = data.items.map((entry) =>
        t(lang, 'mydata.lines.warning', {
          when: whenText(entry.at, lang),
          reason: entry.reason || none,
        }),
      );
      return t(lang, 'mydata.items.warnings.value', { count: data.items.length, lines: lineList(lang, lines) });
    }
    case 'notes': {
      const lines = data.items.map((entry) =>
        t(lang, 'mydata.lines.note', {
          when: whenText(entry.at, lang),
          text: entry.text || none,
        }),
      );
      return t(lang, 'mydata.items.notes.value', {
        count: data.items.length,
        lines: lineList(lang, lines),
        written: data.written,
      });
    }
    case 'applications': {
      const lines = data.items.map((entry) =>
        t(lang, 'mydata.lines.application', {
          when: whenText(entry.at, lang),
          status: entry.status || none,
        }),
      );
      return t(lang, 'mydata.items.applications.value', {
        count: data.items.length,
        lines: lineList(lang, lines),
        decisions: data.decisions,
      });
    }
    case 'ideas': {
      const lines = data.items.map((entry) =>
        t(lang, 'mydata.lines.idea', {
          when: whenText(entry.at, lang),
          text: entry.text || none,
        }),
      );
      return t(lang, 'mydata.items.ideas.value', { count: data.items.length, lines: lineList(lang, lines) });
    }
    case 'polls': {
      const lines = data.items.map((entry) =>
        t(lang, 'mydata.lines.poll', {
          when: whenText(entry.at, lang),
          text: entry.question || none,
          role: t(lang, `mydata.roles.${entry.created ? 'created' : 'voted'}`),
        }),
      );
      return t(lang, 'mydata.items.polls.value', { count: data.items.length, lines: lineList(lang, lines) });
    }
    case 'feedback': {
      const lines = data.items.map((entry) =>
        t(lang, 'mydata.lines.feedback', {
          when: whenText(entry.at, lang),
          stars: Number(entry.stars ?? 0),
          name: entry.name || none,
        }),
      );
      return t(lang, 'mydata.items.feedback.value', { count: data.items.length, lines: lineList(lang, lines) });
    }
    case 'reminders': {
      const lines = data.items.map((entry) =>
        t(lang, 'mydata.lines.reminder', {
          when: whenText(entry.due ?? entry.at, lang),
          text: entry.text || none,
          status: t(lang, `mydata.roles.${entry.sent ? 'sent' : 'notSent'}`),
        }),
      );
      return t(lang, 'mydata.items.reminders.value', { count: data.items.length, lines: lineList(lang, lines) });
    }
    case 'giveaways': {
      const lines = data.items.map((entry) =>
        t(lang, 'mydata.lines.giveaway', {
          when: whenText(entry.at, lang),
          prize: entry.prize || none,
          role: t(lang, `mydata.roles.${entry.role}`),
        }),
      );
      return t(lang, 'mydata.items.giveaways.value', { count: data.items.length, lines: lineList(lang, lines) });
    }
    case 'subscribers':
      return t(lang, 'mydata.items.subscribers.value');
    case 'levels':
      return t(lang, 'mydata.items.levels.value', {
        xp: data.xp,
        when: whenText(data.at, lang),
      });
    case 'badges': {
      const lines = data.items.map((entry) =>
        t(lang, 'mydata.lines.badge', {
          badge: entry.badge || none,
          when: whenText(entry.at, lang),
        }),
      );
      return t(lang, 'mydata.items.badges.value', { count: data.items.length, lines: lineList(lang, lines) });
    }
    case 'briefs': {
      const lines = data.items.map((entry) =>
        t(lang, 'mydata.lines.brief', {
          when: whenText(entry.at, lang),
          name: entry.name || none,
          plan: entry.plan || none,
          email: entry.email || none,
        }),
      );
      return t(lang, 'mydata.items.briefs.value', { count: data.items.length, lines: lineList(lang, lines) });
    }
    case 'referrals':
      return t(lang, 'mydata.items.referrals.value', {
        code: data.code || none,
        count: data.count,
      });
    case 'assistant': {
      const lines = data.talks.map((talk) =>
        t(lang, 'mydata.lines.talk', {
          role: t(lang, `mydata.roles.${talk.role === 'assistant' ? 'assistant' : 'user'}`),
          text: talk.text || none,
        }),
      );
      return t(lang, 'mydata.items.assistant.value', {
        times: data.times.length,
        threads: data.threads.length,
        talks: lineList(lang, lines),
      });
    }
    case 'answers': {
      const lines = data.answers.map((entry) =>
        t(lang, 'mydata.lines.answer', {
          when: whenText(entry.at, lang),
          question: entry.question || none,
        }),
      );
      return t(lang, 'mydata.items.answers.value', {
        count: data.answers.length,
        lines: lineList(lang, lines),
        votes: data.votes.length,
      });
    }
    case 'votes': {
      const lines = data.items.map((entry) =>
        t(lang, 'mydata.lines.vote', {
          key: entry.key,
          direction: t(lang, `mydata.roles.${entry.direction === 'down' ? 'down' : 'up'}`),
        }),
      );
      return t(lang, 'mydata.items.votes.value', { count: data.items.length, lines: lineList(lang, lines) });
    }
    case 'cooldowns': {
      const lines = data.items.map((entry) =>
        t(lang, 'mydata.lines.cooldown', { key: entry.key, when: whenText(entry.at, lang) }),
      );
      return t(lang, 'mydata.items.cooldowns.value', { count: data.items.length, lines: lineList(lang, lines) });
    }
    case 'pendingReset':
      return t(lang, 'mydata.items.pendingReset.value', { when: whenText(data.at, lang) });
    case 'guess':
      return t(lang, 'mydata.items.guess.value', {
        started: data.started,
        guesses: data.guesses,
        wins: data.wins,
      });
    default:
      return '';
  }
}

export function formatMemberData(lang, items = []) {
  return items.map((item) => ({
    key: item.key,
    title: t(lang, `mydata.items.${item.key}.title`),
    why: t(lang, `mydata.items.${item.key}.why`),
    keep: t(lang, `mydata.keep.${KEEP_KEYS[item.key] ?? 'untilDelete'}`),
    value: valueOf(lang, item),
  }));
}

function chunk(list, size) {
  const out = [];
  for (let index = 0; index < list.length; index += size) out.push(list.slice(index, index + size));
  return out;
}

function plainEmbed({ title = '', description = '', fields = [] } = {}) {
  const embed = new EmbedBuilder();
  if (title) embed.setTitle(String(title).slice(0, 256));
  if (description) embed.setDescription(String(description).slice(0, 4096));
  if (fields.length > 0) embed.addFields(fields);
  return embed;
}

export function listPayload(lang, items = [], { owner = false } = {}) {
  const formatted = formatMemberData(lang, items);
  const fields = formatted.map((entry) => ({
    name: entry.title.slice(0, 256),
    value: `${entry.value}\n\n${t(lang, 'mydata.whyLabel', { why: entry.why })}\n${t(lang, 'mydata.keptLabel', { keep: entry.keep })}`.slice(
      0,
      1024,
    ),
    inline: false,
  }));
  if (owner) {
    fields.push({
      name: t(lang, 'mydata.guildSectionTitle'),
      value: t(lang, 'mydata.ownerSectionText'),
      inline: false,
    });
  }
  const chunks = chunk(fields, FIELDS_PER_EMBED);
  const embeds = chunks.map((part, index) =>
    plainEmbed({
      title: index === 0 ? t(lang, 'mydata.title') : '',
      description: index === 0 ? t(lang, 'mydata.intro') : '',
      fields: part,
    }),
  );
  const buttons = [quietButton(MYDATA_IDS.DELETE, t(lang, 'mydata.deleteButton'))];
  if (owner) buttons.push(quietButton(MYDATA_IDS.GUILD, t(lang, 'mydata.guildButton')));
  return { embeds, components: [row(...buttons)], flags: E };
}

export function emptyPayload(lang) {
  return {
    content: `${t(lang, 'mydata.emptyTitle')}\n${t(lang, 'mydata.emptyText')}`,
    flags: E,
  };
}

function noticePayload(lang, text) {
  return { content: String(text), flags: E };
}

export function deleteSummaryPayload(lang, { deleted = [], files = {} } = {}) {
  const titles = Array.isArray(deleted) ? deleted : [];
  const totalFiles = Number(files.tickets ?? 0) + Number(files.transcripts ?? 0);
  const deletedValue = titles.length > 0
    ? `${titles.join(', ')}${totalFiles > 0 ? `\n${t(lang, 'mydata.deleteDoneFiles', { count: totalFiles })}` : ''}`
    : t(lang, 'mydata.deleteDoneNothing');
  return {
    embeds: [
      plainEmbed({
        title: t(lang, 'mydata.deleteDoneTitle'),
        description: titles.length > 0 ? t(lang, 'mydata.deleteDoneIntro') : t(lang, 'mydata.deleteDoneNothing'),
        fields: [
          { name: t(lang, 'mydata.deleteDoneDeleted'), value: deletedValue.slice(0, 1024), inline: false },
          { name: t(lang, 'mydata.deleteDoneKeptTitle'), value: t(lang, 'mydata.deleteDoneKeptText'), inline: false },
        ],
      }),
    ],
    flags: E,
  };
}

export function guildPayload(lang) {
  return {
    embeds: [
      plainEmbed({
        title: t(lang, 'mydata.guildTitle'),
        description: t(lang, 'mydata.guildWhatText'),
        fields: [
          { name: t(lang, 'mydata.guildSectionTitle'), value: t(lang, 'mydata.guildSectionText'), inline: false },
        ],
      }),
    ],
    components: [row(quietButton(MYDATA_IDS.GUILD_OPEN, t(lang, 'mydata.guildButton')))],
    flags: E,
  };
}

export function guildDeletedPayload(lang) {
  return {
    embeds: [
      plainEmbed({
        title: t(lang, 'mydata.guildDeletedTitle'),
        description: t(lang, 'mydata.guildDeletedIntro'),
      }),
    ],
    flags: E,
  };
}

export function confirmModal(lang, kind = 'member') {
  const guild = kind === 'guild';
  const word = t(lang, 'mydata.confirmWord');
  const field = new TextInputBuilder()
    .setCustomId('word')
    .setLabel(t(lang, 'mydata.confirmLabel', { word }).slice(0, 45))
    .setStyle(TextInputStyle.Short)
    .setPlaceholder(word.slice(0, 100))
    .setMinLength(1)
    .setMaxLength(20)
    .setRequired(true);
  return new ModalBuilder()
    .setCustomId(guild ? MYDATA_IDS.CONFIRM_GUILD : MYDATA_IDS.CONFIRM_MEMBER)
    .setTitle(t(lang, guild ? 'mydata.confirmGuildTitle' : 'mydata.confirmTitle').slice(0, 45))
    .addComponents(new ActionRowBuilder().addComponents(field));
}

async function sendPayload(interaction, payload) {
  if (interaction.deferred && typeof interaction.editReply === 'function') return interaction.editReply(payload);
  if (interaction.replied && typeof interaction.followUp === 'function') return interaction.followUp(payload);
  return interaction.reply(payload);
}

export async function showMyData(interaction, { lang = 'en', store, dir = config.dataDir } = {}) {
  const guildId = interaction.guildId ?? interaction.guild?.id ?? null;
  const userId = interaction.user?.id ?? null;
  const items = collectMemberData({ store, guildId, userId, dir });
  if (items.length === 0) return sendPayload(interaction, emptyPayload(lang));
  return sendPayload(interaction, listPayload(lang, items, { owner: canManageGuild(interaction) }));
}

export function purgeMemberFiles(userId, dir = config.dataDir) {
  const user = idOf(userId);
  const result = { tickets: 0, ticketRefs: 0, transcripts: 0, transcriptRefs: 0, filesRemoved: 0 };
  if (!user) return result;

  const log = readLog(dir);
  let logChanged = false;
  const keptTickets = [];
  for (const item of log.items) {
    if (idOf(item?.userId) === user) {
      result.tickets += 1;
      logChanged = true;
      continue;
    }
    if (idOf(item?.claimedBy) === user) {
      item.claimedBy = '';
      result.ticketRefs += 1;
      logChanged = true;
    }
    if (idOf(item?.closedBy) === user) {
      item.closedBy = '';
      result.ticketRefs += 1;
      logChanged = true;
    }
    keptTickets.push(item);
  }
  if (logChanged) {
    log.items = keptTickets;
    writeLog(log, dir);
  }

  const index = readIndex(dir);
  let indexChanged = false;
  const keptRows = [];
  for (const row of index) {
    if (idOf(row?.memberId) === user) {
      result.transcripts += 1;
      indexChanged = true;
      const file = cleanName(row.name);
      if (file && file !== 'index.json') {
        try {
          const full = path.join(transcriptDir(dir), file);
          if (fs.existsSync(full)) {
            fs.unlinkSync(full);
            result.filesRemoved += 1;
          }
        } catch {
          // A missing file does not stop the deletion.
        }
      }
      continue;
    }
    if (idOf(row?.closedBy) === user) {
      row.closedBy = '';
      result.transcriptRefs += 1;
      indexChanged = true;
    }
    keptRows.push(row);
  }
  if (indexChanged) writeIndex(keptRows, dir);
  return result;
}

export function deleteMemberData({ store, guildId, userId, dir = config.dataDir } = {}) {
  const items = collectMemberData({ store, guildId, userId, dir });
  const removed = store?.purgeMember?.(guildId, userId) ?? null;
  const files = purgeMemberFiles(userId, dir);
  return { items, removed, files };
}

export async function handleMyDataInteraction(interaction, { lang = 'en', store = null, dir = config.dataDir } = {}) {
  const id = String(interaction?.customId ?? '');
  if (!id.startsWith('mydata:')) return false;
  const guildId = interaction.guildId ?? interaction.guild?.id ?? null;
  const userId = interaction.user?.id ?? null;
  const isButton = typeof interaction.isButton === 'function' && interaction.isButton();
  const isModal = typeof interaction.isModalSubmit === 'function' && interaction.isModalSubmit();

  if (isButton) {
    if (id === MYDATA_IDS.DELETE) {
      await interaction.showModal(confirmModal(lang, 'member'));
      return true;
    }
    if (id === MYDATA_IDS.GUILD) {
      if (!canManageGuild(interaction)) {
        await sendPayload(interaction, noticePayload(lang, t(lang, 'mydata.guildNotAllowedText')));
        return true;
      }
      await sendPayload(interaction, guildPayload(lang));
      return true;
    }
    if (id === MYDATA_IDS.GUILD_OPEN) {
      if (!canManageGuild(interaction)) {
        await sendPayload(interaction, noticePayload(lang, t(lang, 'mydata.guildNotAllowedText')));
        return true;
      }
      await interaction.showModal(confirmModal(lang, 'guild'));
      return true;
    }
    return false;
  }

  if (isModal) {
    const value = String(
      interaction.fields?.getTextInputValue?.('word') ?? interaction.fields?.getTextInputValue?.('value') ?? '',
    );
    if (id === MYDATA_IDS.CONFIRM_MEMBER) {
      if (!store || !guildId || !userId) return false;
      if (!isConfirmWord(value)) {
        await sendPayload(interaction, noticePayload(lang, t(lang, 'mydata.confirmMismatch')));
        return true;
      }
      const result = deleteMemberData({ store, guildId, userId, dir });
      const deleted = formatMemberData(lang, result.items).map((entry) => entry.title);
      await sendPayload(interaction, deleteSummaryPayload(lang, { deleted, files: result.files }));
      return true;
    }
    if (id === MYDATA_IDS.CONFIRM_GUILD) {
      if (!store || !guildId) return false;
      if (!canManageGuild(interaction)) {
        await sendPayload(interaction, noticePayload(lang, t(lang, 'mydata.guildNotAllowedText')));
        return true;
      }
      if (!isConfirmWord(value)) {
        await sendPayload(interaction, noticePayload(lang, t(lang, 'mydata.guildConfirmMismatch')));
        return true;
      }
      store.resetGuildSettings(guildId);
      await sendPayload(interaction, guildDeletedPayload(lang));
      return true;
    }
    return false;
  }

  return false;
}

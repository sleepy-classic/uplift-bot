// v1.21.0: the card of the weekly report.
//
// One gold card, four short sections and one closing line. Every unknown number
// prints "-". The card never says a number that was not measured.

import { t } from '../i18n.js';
import { S } from '../ui/theme.js';
import { buildPanelPayload, page, section } from '../ui/panel.js';

function shown(lang, value) {
  return value === null || value === undefined ? t(lang, 'weekly.none') : String(value);
}

// A first answer time: one short line, or "-".
export function waitLine(lang, ms) {
  if (ms === null || ms === undefined || !Number.isFinite(Number(ms))) return t(lang, 'weekly.none');
  const minutes = Math.max(1, Math.round(Number(ms) / 60_000));
  const hours = Math.floor(minutes / 60);
  return hours > 0 ? t(lang, 'weekly.hours', { hours, minutes: minutes % 60 }) : t(lang, 'weekly.minutes', { minutes });
}

export function adviceLine(lang, numbers) {
  const advice = numbers.advice ?? { key: 'notEnough', values: {} };
  if (advice.key !== 'notEnough' && advice.key !== 'answers') return t(lang, `weekly.advice.${advice.key}`, advice.values);
  if (advice.key === 'answers' && advice.values?.topic) return t(lang, 'weekly.advice.answers', advice.values);
  if (advice.key === 'answers') return t(lang, 'weekly.advice.answersPlain');
  return t(lang, 'weekly.advice.notEnough');
}

export function weeklySpec(lang, numbers) {
  const { tickets, answers, room, ideas } = numbers;
  const share = answers.share === null ? t(lang, 'weekly.none') : `${Math.round(answers.share * 100)}%`;
  const topics =
    answers.topics.length === 0
      ? t(lang, 'weekly.none')
      : answers.topics.map((entry) => `${entry.topic} (${entry.count})`).join(', ');
  const best =
    ideas.top === null
      ? t(lang, 'weekly.noWinner')
      : t(lang, 'weekly.bestIdea', { text: ideas.top.text, votes: ideas.top.votes });
  return {
    lang,
    pages: [
      page({
        title: t(lang, 'weekly.title'),
        intro: t(lang, 'weekly.intro', { week: numbers.week }),
        sections: [
          section(
            t(lang, 'weekly.tickets'),
            [
              t(lang, 'weekly.ticketLine', {
                opened: shown(lang, tickets.opened),
                closed: shown(lang, tickets.closed),
                open: shown(lang, tickets.open),
              }),
              t(lang, 'weekly.slowest', { wait: waitLine(lang, tickets.slowestMs) }),
            ].join('\n'),
          ),
          section(
            t(lang, 'weekly.answers'),
            [
              t(lang, 'weekly.answersLine', { count: shown(lang, answers.count), share }),
              `${t(lang, 'weekly.notQuite')}: ${topics}`,
            ].join('\n'),
          ),
          section(
            t(lang, 'weekly.room'),
            t(lang, 'weekly.roomLine', {
              checks: shown(lang, room.checks),
              average: shown(lang, room.average),
            }),
          ),
          section(
            t(lang, 'weekly.ideas'),
            [
              t(lang, 'weekly.ideasLine', { count: shown(lang, ideas.count) }),
              `${S.dot} ${best}`,
            ].join('\n'),
          ),
          section(t(lang, 'weekly.closing'), adviceLine(lang, numbers)),
        ],
      }),
    ],
  };
}

export function weeklyPayload(lang, numbers) {
  return buildPanelPayload(weeklySpec(lang, numbers), 0, null);
}

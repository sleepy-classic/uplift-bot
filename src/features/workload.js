// Piece 42: the workload card.
// Who has how many open tickets, who closed how many this week, and the average
// first reply of the week. The rules are pure, so a test needs no Discord.

import { t } from '../i18n.js';
import { S, formatDuration, mono } from '../ui/theme.js';
import { page, section } from '../ui/panel.js';

export const WEEK_MS = 7 * 86_400_000;
export const WORKLOAD_ROWS = 12;

// One row per person: open tickets now, closed tickets this week.
export function openByStaff(items = [], { now = Date.now(), weekMs = WEEK_MS, names = {} } = {}) {
  const table = new Map();
  let unclaimed = 0;
  let closedWeek = 0;
  const rowFor = (id) => {
    const key = String(id ?? '');
    if (!key) return null;
    if (!table.has(key)) table.set(key, { id: key, name: String(names[key] ?? ''), open: 0, closed: 0, oldestAt: 0 });
    return table.get(key);
  };

  for (const item of Array.isArray(items) ? items : []) {
    if (!item) continue;
    if (!item.closedAt) {
      if (!item.claimedBy) {
        unclaimed += 1;
        continue;
      }
      const row = rowFor(item.claimedBy);
      if (row) {
        row.open += 1;
        // Piece 43: the oldest open ticket of the person, so the card can mark it.
        const opened = Number(item.openedAt ?? 0);
        if (opened > 0 && (row.oldestAt === 0 || opened < row.oldestAt)) row.oldestAt = opened;
      }
      continue;
    }
    if (now - Number(item.closedAt) >= weekMs) continue;
    closedWeek += 1;
    const row = rowFor(item.closedBy);
    if (row) row.closed += 1;
  }

  const rows = [...table.values()]
    .filter((row) => row.open > 0 || row.closed > 0)
    .map((row) => ({ ...row, name: row.name || row.id }))
    .sort((a, b) => b.open - a.open || b.closed - a.closed || a.id.localeCompare(b.id))
    .slice(0, WORKLOAD_ROWS);
  return { rows, unclaimed, closedWeek };
}

// The average of the first answers of the last seven days, in ms or null.
export function averageFirstAnswer(answers = [], { now = Date.now(), weekMs = WEEK_MS } = {}) {
  const list = (Array.isArray(answers) ? answers : []).filter(
    (row) => Number.isFinite(Number(row?.ms)) && now - Number(row?.at ?? 0) < weekMs,
  );
  if (list.length === 0) return null;
  const total = list.reduce((sum, row) => sum + Number(row.ms), 0);
  return Math.round(total / list.length);
}

// One card: the people, the tickets nobody took, the average, the week's count.
export function workloadSpec(lang, view = {}) {
  const rows = Array.isArray(view.rows) ? view.rows : [];
  // The oldest open ticket of the whole team gets one word on its line.
  const oldest = rows.reduce((min, row) => (row.oldestAt > 0 && (min === 0 || row.oldestAt < min) ? row.oldestAt : min), 0);
  const lines = rows.length
    ? rows
        .map((row) => {
          const line = t(lang, 'workload.line', {
            name: row.name || t(lang, 'workload.unknown'),
            open: mono(String(Number(row.open ?? 0))),
            closed: mono(String(Number(row.closed ?? 0))),
          });
          return oldest > 0 && row.oldestAt === oldest ? `${line} ${S.dot} ${t(lang, 'workload.oldest')}` : line;
        })
        .join('\n')
    : t(lang, 'workload.none');
  const average = Number.isFinite(Number(view.averageMs)) && Number(view.averageMs) > 0 ? formatDuration(Number(view.averageMs)) : t(lang, 'common.none');
  return {
    lang,
    image: 'profile',
    picture: 'small',
    pages: [
      page({
        title: t(lang, 'workload.title'),
        intro: t(lang, 'workload.intro'),
        sections: [
          section(t(lang, 'workload.name'), lines),
          section(t(lang, 'workload.unclaimed'), `${S.arrow} ${mono(String(Number(view.unclaimed ?? 0)))}`),
          section(t(lang, 'workload.average'), mono(average)),
          section(t(lang, 'workload.week'), mono(String(Number(view.closedWeek ?? 0)))),
        ],
      }),
    ],
  };
}

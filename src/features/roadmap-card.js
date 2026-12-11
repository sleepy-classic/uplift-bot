// v1.22.0: the /roadmap card, built from the copy of the repo.
//
// Four groups in a fixed order. "Planned" shows ten lines first and a button for
// more. A failed read keeps the lines and adds one line with the last read.

import { t } from '../i18n.js';
import { S, formatDuration, mono } from '../ui/theme.js';
import { quietButton } from '../ui/components.js';

import { buildPanelPayload, buttonRow, page, section } from '../ui/panel.js';
import { roadmapGroups } from './roadmap-live.js';

export const PAGE_SIZE = 10;
export const MORE_ID = 'roadmap:more';

// One line: the number, the short title, and the label or the version.
export function roadmapLine(entry) {
  const tail = entry?.version ? `v${entry.version}` : entry?.labels?.[0] ?? null;
  return `#${entry?.number} ${entry?.title ?? ''}${tail ? ` ${S.dot} ${mono(tail)}` : ''}`;
}

function linesOf(lang, list) {
  if (!Array.isArray(list) || list.length === 0) return t(lang, 'roadmap.live.empty');
  return list.map((entry) => roadmapLine(entry)).join('\n');
}

// The card. `live` is null when there is no copy at all.
export function roadmapLiveSpec(lang, live = null, { page: index = 0, failed = false, now = Date.now() } = {}) {
  const pages = index > 0 ? Math.max(0, Math.floor(index)) : 0;
  if (!live) {
    return {
      lang,
      image: 'commands',
      pages: [
        page({
          title: t(lang, 'roadmap.title'),
          intro: t(lang, 'roadmap.live.noCopy'),
          sections: [section(t(lang, 'roadmap.live.planned'), t(lang, 'roadmap.live.empty'))],
        }),
      ],
    };
  }
  const groups = roadmapGroups(live);
  const shown = groups.planned.slice(0, PAGE_SIZE * (pages + 1));
  const stale = failed ? `\n${S.dot} ${t(lang, 'roadmap.live.stale', { when: formatDuration(now - Number(live.at ?? now)) })}` : '';
  return {
    lang,
    image: 'commands',
    pages: [
      page({
        title: t(lang, 'roadmap.title'),
        intro: `${t(lang, 'roadmap.live.intro')}${stale}`,
        sections: [
          section(t(lang, 'roadmap.live.next'), linesOf(lang, groups.next)),
          section(t(lang, 'roadmap.live.building'), linesOf(lang, groups.building)),
          section(t(lang, 'roadmap.live.owner'), linesOf(lang, groups.owner)),
          section(
            t(lang, 'roadmap.live.plannedCount', { shown: shown.length, total: groups.planned.length }),
            linesOf(lang, shown),
          ),
        ],
      }),
    ],
    buttons: [
      buttonRow(
        quietButton(`${MORE_ID}:${pages + 1}`, t(lang, 'roadmap.live.more'), shown.length >= groups.planned.length),
      ),
    ],
  };
}

export function roadmapLivePayload(lang, live, options = {}) {
  return buildPanelPayload(roadmapLiveSpec(lang, live, options), 0, null);
}

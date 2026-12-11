// v1.20.0: the cards of the room check.
//
// The score card, the honest failure line and the refusal inside the day.
// The glass look is the same as every other panel: one container, one picture.

import { t } from '../i18n.js';
import { config } from '../config.js';
import { fixText, verdict } from '../ui/embeds.js';
import { S, bar, formatDuration, meter, mono } from '../ui/theme.js';
import { linkButton, quietButton } from '../ui/components.js';
import { buttonRow, page, section } from '../ui/panel.js';

export const AUDIT_ID = 'room:audit';
export const REMOVE_ID = 'room:remove';

export function hostOf(url) {
  try {
    return new URL(String(url)).host;
  } catch {
    return String(url ?? '');
  }
}

export function upgradeUrlFor(url) {
  return `${config.siteUrl}/?url=${encodeURIComponent(String(url ?? ''))}`;
}

// The score card: the score out of 100, each failing check with one fix line,
// then two buttons and the door that removes the thread.
export function roomScoreSpec(lang, result, { ownerId = '', auditId = '', upgradeUrl = '' } = {}) {
  const failing = result.failing ?? [];
  const host = hostOf(result.finalUrl ?? result.url);
  const fixes =
    failing.length === 0
      ? `${S.tick} ${t(lang, 'score.allGood')}`
      : failing
          .slice(0, 5)
          .map((key) => `${S.cross} ${t(lang, `check.${key}`)}\n-# ${fixText(lang, key, result)}`)
          .join('\n');
  return {
    lang,
    image: 'sites',
    ephemeral: false,
    pages: [
      page({
        title: t(lang, 'room.title'),
        intro: t(lang, 'room.intro', { host }),
        sections: [
          section(t(lang, 'room.fieldScore'), `${meter(result.score)}\n${verdict(lang, result.score)}`),
          section(t(lang, 'room.fieldFixes'), fixes),
          section(
            t(lang, 'room.fieldChecks'),
            `${mono(`${result.passed}/${result.total}`)} ${bar(result.passed, result.total, 8)}`,
          ),
        ],
      }),
    ],
    buttons: [
      buttonRow(
        linkButton(t(lang, 'room.upgrade'), upgradeUrl || upgradeUrlFor(result.finalUrl ?? result.url)),
        quietButton(`${AUDIT_ID}:${auditId || 'link'}`, t(lang, 'room.audit')),
        quietButton(`${REMOVE_ID}:${ownerId || '0'}`, t(lang, 'room.remove')),
      ),
    ],
  };
}

// One honest line. No score, no meter, no made-up number.
export function roomFailSpec(lang, result = {}) {
  const reason =
    result.error === 'timeout'
      ? t(lang, 'score.timeout')
      : result.error === 'badUrl'
        ? t(lang, 'score.badUrl')
        : result.error === 'notHtml'
          ? t(lang, 'score.notHtml')
          : result.detail
            ? t(lang, 'room.failReason', { reason: String(result.detail).slice(0, 120) })
            : t(lang, 'room.noReason');
  return {
    lang,
    image: 'sites',
    ephemeral: false,
    pages: [page({ title: t(lang, 'room.title'), intro: t(lang, 'room.fail', { reason }), sections: [] })],
  };
}

// The refusal inside the day: the last score and when a check can come again.
export function roomAgainSpec(lang, { last = null, ms = 0 } = {}) {
  const hours = Math.max(1, Math.ceil(Number(ms) / 3_600_000));
  return {
    lang,
    image: 'sites',
    ephemeral: false,
    pages: [
      page({
        title: t(lang, 'room.title'),
        intro: t(lang, 'room.again', { score: mono(String(last?.score ?? 0)), hours }),
        sections: [
          section(
            t(lang, 'room.fieldWhen'),
            `${mono(formatDuration(Math.max(0, Number(ms))))} ${S.dot} ${hostOf(last?.url ?? '')}`,
          ),
        ],
      }),
    ],
  };
}

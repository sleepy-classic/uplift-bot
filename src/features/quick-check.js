// v1.31.0: the one-tap site check.
//
// A member presses "Check now", writes the link, and gets a gold score card.
// The score is kept for five minutes, so the second look costs no network and
// no wait. Presses for the same site at the same time share one read.
// The card has three pages: the score, every check, and what the server checked
// lately. No text wall, no emoji, one card.

import { randomBytes } from 'node:crypto';
import { ButtonStyle, MessageFlags, ModalBuilder, TextInputBuilder, TextInputStyle, ActionRowBuilder } from 'discord.js';
import { t } from '../i18n.js';
import { scoreCache, scoreSite } from '../score.js';
import { fixText } from '../ui/embeds.js';
import { S, formatNumber, meter, mono } from '../ui/theme.js';
import { actionButton, buttonRow, page, replyPanel, section, updatePanel } from '../ui/panel.js';
import { linkButton } from '../ui/components.js';
import { config } from '../config.js';

export const CHECK_ID = 'check';
export const CHECK_OPEN_ID = `${CHECK_ID}:open`;
export const CHECK_FORM_ID = `${CHECK_ID}:form`;
export const CHECK_TTL_MS = 5 * 60 * 1000;

// A short name for a link, so a button id stays under 100 characters.
const tokens = new Map();
const TOKEN_MS = 10 * 60 * 1000;

export function tokenOf(url) {
  const key = String(url ?? '');
  if (!key) return '';
  for (const [token, entry] of tokens) {
    if (entry.url === key && Date.now() - entry.at < TOKEN_MS) return token;
  }
  const token = randomBytes(4).toString('hex');
  tokens.set(token, { url: key, at: Date.now() });
  if (tokens.size > 500) {
    const oldest = tokens.keys().next().value;
    tokens.delete(oldest);
  }
  return token;
}

export function urlOf(token) {
  const entry = tokens.get(String(token ?? ''));
  if (!entry) return null;
  if (Date.now() - entry.at > TOKEN_MS) {
    tokens.delete(String(token));
    return null;
  }
  return entry.url;
}

export function resetCheckCache() {
  scoreCache.clear();
  tokens.clear();
}

// The little the card needs to say about the cache it just used.
export function cacheStats() {
  return scoreCache.stats();
}

// The last checks of the server, newest first. The store keeps host and time.
export function recentChecks(store, guildId, { limit = 5 } = {}) {
  const table = store?.checks?.(guildId) ?? {};
  const rows = [];
  for (const [userId, record] of Object.entries(table ?? {})) {
    for (const [host, at] of Object.entries(record?.hosts ?? {})) {
      rows.push({ userId: String(userId), host: String(host), at: Number(at) || 0 });
    }
  }
  return rows.sort((a, b) => b.at - a.at).slice(0, Math.max(1, Number(limit) || 5));
}

export function checkModal(lang = 'en') {
  return new ModalBuilder()
    .setCustomId(CHECK_FORM_ID)
    .setTitle(String(t(lang, 'quick.modalTitle')).slice(0, 45))
    .addComponents(
      new ActionRowBuilder().addComponents(
        new TextInputBuilder()
          .setCustomId('url')
          .setLabel(String(t(lang, 'quick.modalLabel')).slice(0, 45))
          .setPlaceholder(String(t(lang, 'quick.modalHint')).slice(0, 100))
          .setStyle(TextInputStyle.Short)
          .setMinLength(4)
          .setMaxLength(500)
          .setRequired(true),
      ),
    );
}

function hostOf(url) {
  try {
    return new URL(String(url)).host.replace(/^www\./, '');
  } catch {
    return String(url ?? '');
  }
}

function chunk(list, size) {
  const out = [];
  for (let index = 0; index < list.length; index += size) out.push(list.slice(index, index + size));
  return out;
}

// One card, three pages. The same shape as every other Uplift card.
export function checkSpec(lang, view = {}) {
  const { result = {}, token = '', cached = false, ageMs = 0, recent = [] } = view;
  const host = hostOf(result.finalUrl ?? result.url ?? '');
  const score = Math.max(0, Math.min(100, Number(result.score ?? 0)));
  const failing = Array.isArray(result.failing) ? result.failing : [];
  const fixes =
    failing.length > 0
      ? failing
          .slice(0, 3)
          .map((key) => `${S.arrow} ${fixText(lang, key, result)}`)
          .join('\n')
      : `${S.tick} ${t(lang, 'quick.nothing')}`;
  const when = cached
    ? t(lang, 'quick.cachedFor', { seconds: Math.max(1, Math.round(Number(ageMs) / 1000)) })
    : t(lang, 'quick.fresh');

  const first = page({
    title: t(lang, 'quick.title'),
    intro: when,
    sections: [
      section(t(lang, 'quick.score'), `## ${mono(`${score}/100`)}\n${meter(score)}`),
      section(t(lang, 'quick.fix'), fixes),
      section(
        t(lang, 'quick.passes'),
        `${mono(`${formatNumber(result.passed ?? 0)}/${formatNumber(result.total ?? 10)}`)} ${S.dot} ${t(lang, 'quick.host')} ${mono(host)}`,
      ),
    ],
  });
  first.buttons = [
    buttonRow(
      actionButton(`${CHECK_ID}:again:${token}`, t(lang, 'quick.again'), ButtonStyle.Primary),
      actionButton(`${CHECK_ID}:audit:${token}`, t(lang, 'quick.audit'), ButtonStyle.Secondary),
    ),
    buttonRow(linkButton(t(lang, 'quick.openSite'), `https://${host}`)),
  ];

  const rows = Array.isArray(result.results) ? result.results : [];
  const audit = chunk(rows, 5).map((part, index) =>
    page({
      title: t(lang, 'quick.auditTitle'),
      intro: index === 0 ? t(lang, 'quick.auditIntro', { host }) : '',
      sections: [
        section(
          t(lang, 'quick.checks'),
          part
            .map((entry) => `${entry.pass ? S.tick : S.cross} ${t(lang, `check.${entry.key}`)} ${S.dot} ${mono(`+${entry.weight ?? 0}`)}`)
            .join('\n'),
        ),
      ],
    }),
  );
  const auditPages = audit.length > 0 ? audit : [page({ title: t(lang, 'quick.auditTitle'), sections: [] })];
  for (const entry of auditPages) {
    entry.buttons = [
      buttonRow(
        actionButton(`${CHECK_ID}:back:${token}`, `${S.arrow} ${t(lang, 'quick.back')}`, ButtonStyle.Secondary),
        actionButton(`${CHECK_ID}:again:${token}`, t(lang, 'quick.again'), ButtonStyle.Secondary),
      ),
    ];
  }

  const recentLines =
    recent.length > 0
      ? recent.map((row) => `${S.arrow} ${mono(row.host)} ${S.dot} <@${row.userId}> ${S.dot} <t:${Math.floor(row.at / 1000)}:R>`).join('\n')
      : t(lang, 'quick.noRecent');
  const board = page({
    title: t(lang, 'quick.recentTitle'),
    intro: t(lang, 'quick.recentIntro'),
    sections: [section(t(lang, 'quick.recentTitle'), recentLines)],
  });
  board.buttons = [buttonRow(actionButton(`${CHECK_ID}:back:${token}`, `${S.arrow} ${t(lang, 'quick.back')}`, ButtonStyle.Secondary))];

  return {
    lang,
    image: 'commands',
    picture: 'small',
    ephemeral: true,
    footer: `${t(lang, 'quick.footer')} ${S.dot} ${config.siteUrl.replace(/^https?:\/\//, '')}`,
    pages: [first, ...auditPages, board],
  };
}

function pageIndex(spec, kind) {
  if (kind === 'back') return 0;
  if (kind === 'audit') return 1;
  if (kind === 'recent') return Math.max(0, (spec.pages?.length ?? 1) - 1);
  return 0;
}

async function runCheck(interaction, { lang, url, force = false, store = null, keep = false }) {
  // scoreSite keeps a good read for five minutes; force reads the page again.
  const result = await scoreSite(url, { force });
  if (result.error) {
    const line =
      result.error === 'badUrl'
        ? t(lang, 'score.badUrl')
        : result.error === 'timeout'
          ? t(lang, 'score.timeout')
          : result.error === 'notHtml'
            ? t(lang, 'score.notHtml')
            : t(lang, 'score.failFetch', { error: result.detail ?? result.error });
    return replyPanel(interaction, {
      lang,
      image: 'commands',
      picture: 'small',
      ephemeral: true,
      pages: [page({ title: t(lang, 'quick.title'), intro: line, sections: [] })],
    });
  }

  // A real check is kept, so the profile streak and the board see it.
  if (!result.cached && keep) store?.addCheck?.(interaction.guildId, interaction.user?.id, hostOf(result.finalUrl ?? result.url), Date.now());

  const token = tokenOf(result.finalUrl ?? result.url);
  const spec = checkSpec(lang, {
    result,
    token,
    cached: Boolean(result.cached),
    ageMs: Number(result.ageMs ?? 0),
    recent: recentChecks(store, interaction.guildId),
  });
  return replyPanel(interaction, spec);
}

// Every press of the check flow lands here. Returns true when it was ours.
export async function handleQuickCheck(interaction, { store = null, lang = 'en' } = {}) {
  const id = String(interaction.customId ?? '');
  const isForm = typeof interaction.isModalSubmit === 'function' && interaction.isModalSubmit() && id === CHECK_FORM_ID;
  if (!isForm && !id.startsWith(`${CHECK_ID}:`)) return false;

  if (id === CHECK_OPEN_ID) {
    await interaction.showModal(checkModal(lang));
    return true;
  }

  if (isForm) {
    const raw = String(interaction.fields?.getTextInputValue?.('url') ?? '').trim();
    // The fetch can take seconds, so the answer is deferred at once.
    await interaction.deferReply({ flags: MessageFlags.Ephemeral }).catch(() => {});
    await runCheck(interaction, { lang, url: raw, store, keep: true });
    return true;
  }

  const parts = id.split(':');
  const kind = parts[1] ?? '';
  const token = parts[2] ?? '';
  const url = urlOf(token);
  if (!url) {
    await interaction
      .reply({ content: t(lang, 'common.expired'), flags: MessageFlags.Ephemeral })
      .catch(() => {});
    return true;
  }

  if (kind === 'again') {
    await interaction.deferUpdate().catch(() => {});
    await runCheck(interaction, { lang, url, force: true, store });
    return true;
  }

  if (kind === 'audit' || kind === 'back' || kind === 'recent') {
    const entry = scoreCache.entry(url);
    if (!entry) {
      await interaction.deferUpdate().catch(() => {});
      await runCheck(interaction, { lang, url, force: true, store });
      return true;
    }
    const spec = checkSpec(lang, {
      result: entry.value,
      token,
      cached: true,
      ageMs: entry.ageMs,
      recent: recentChecks(store, interaction.guildId),
    });
    await updatePanel(interaction, spec, pageIndex(spec, kind));
    return true;
  }

  return false;
}

export { hostOf, chunk };

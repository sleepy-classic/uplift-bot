// Every embed the bot sends is built here. Same accent, same footer, same order:
// title with a mark, one italic intro line, ruled fields, timestamp.
// Nothing is styled inside a command.

import { EmbedBuilder } from 'discord.js';
import fs from 'node:fs';
import {
  C,
  DESIGNS,
  FOOTER,
  MAX_REPLY,
  PALETTE,
  S,
  TONE,
  bar,
  bullets,
  clamp,
  colourStrip,
  divider,
  headline,
  hex,
  meter,
  mono,
  rankLine,
} from './theme.js';
import { t } from '../i18n.js';
import { HEADER_FILE } from './assets.js';

// v1.26.0: the one header picture of the bot, drawn once and kept in the repo.
export const HEADER_NAME = 'header.png';
export const HEADER_REF = `attachment://${HEADER_NAME}`;

export function headerFile() {
  try {
    if (!HEADER_FILE || !fs.existsSync(HEADER_FILE)) return null;
  } catch {
    return null;
  }
  return { attachment: HEADER_FILE, name: HEADER_NAME };
}

const RULE = () => divider();

function ruled(value) {
  return `${RULE()}\n${value}`;
}

function field(name, value, inline = false) {
  return { name: String(name).slice(0, 256), value: String(value), inline };
}

// Base card. Trims fields when a card would pass 4000 characters.
export function card(options = {}) {
  const { lang = 'en', title = '', intro = '', fields = [], tone = 'calm', thumbnail, image, header = false } = options;

  const embed = new EmbedBuilder()
    .setColor(TONE[tone] ?? TONE.calm)
    .setTitle(`${S.mark} ${String(title).trim()}`.slice(0, 256))
    .setFooter({ text: FOOTER })
    .setTimestamp();

  // v1.26.0: one shape for every reply. The bold headline, a thin rule of box
  // characters, then the content. The gold trim is the accent and the title mark.
  const line = divider(18);
  embed.setDescription(intro ? `${headline(intro)}\n${line}` : line);

  const clean = fields
    .filter((item) => item && item.value !== undefined && item.value !== null && String(item.value).trim() !== '')
    .slice(0, 25)
    .map((item) => ({
      name: `${S.arrow} ${String(item.name).slice(0, 250)}`,
      value: String(item.value),
      inline: Boolean(item.inline),
    }));

  // Keep the whole reply under MAX_REPLY characters, including the footer.
  const size = () =>
    (embed.data.title?.length ?? 0) +
    (embed.data.description?.length ?? 0) +
    clean.reduce((sum, item) => sum + item.name.length + item.value.length, 0) +
    FOOTER.length;

  while (clean.length > 0 && size() > MAX_REPLY - 80) {
    const last = clean[clean.length - 1];
    const overflow = size() - (MAX_REPLY - 80);
    if (last.value.length - overflow > 40) {
      last.value = clamp(last.value.slice(0, last.value.length - overflow), 1024);
    } else {
      clean.pop();
    }
  }

  if (clean.length > 0) embed.addFields(clean);
  if (thumbnail) embed.setThumbnail(thumbnail);
  if (header) embed.setImage(HEADER_REF);
  if (image) embed.setImage(image);
  return embed;
}

// A list card that knows its page. Used by /help, /ideas, /leaderboard and the rest.
export function listCard({ lang = 'en', title, intro, lines = [], page = 0, pages = 1, tone = 'calm' }) {
  const fields = [
    field(t(lang, 'common.page'), `${mono(`${page + 1} / ${pages}`)}  ${bar(page + 1, pages, 6)}`, true),
    field(t(lang, 'common.entries'), mono(String(lines.length)), true),
  ];
  return card({
    lang,
    title,
    intro,
    tone,
    fields: [field(t(lang, 'common.list'), bullets(lines).slice(0, 3900) || t(lang, 'common.none')), ...fields],
  });
}

export function errorCard(lang, message, title) {
  return card({
    lang,
    title: title ?? t(lang, 'common.errorTitle'),
    intro: t(lang, 'common.errorIntro'),
    tone: 'error',
    fields: [field(t(lang, 'common.whatHappened'), message)],
  });
}

export function okCard(lang, title, message) {
  return card({ lang, title, intro: t(lang, 'common.done'), tone: 'ok', fields: [field(t(lang, 'common.detail'), message)] });
}

export function confirmCard({ lang = 'en', title, body, tone = 'calm' }) {
  return card({
    lang,
    title: title ?? t(lang, 'common.confirmTitle'),
    intro: t(lang, 'common.confirmIntro'),
    tone,
    fields: [field(t(lang, 'common.detail'), body ?? '')],
  });
}

// ---------------------------------------------------------------- score family

export function fixText(lang, key, result = {}) {
  const data = result.data ?? {};
  switch (key) {
    case 'h1':
      return t(lang, (data.h1Count ?? 0) > 1 ? 'scoreFix.h1Multi' : 'scoreFix.h1Missing', { count: data.h1Count ?? 0 });
    case 'imgAlt':
      return t(lang, 'scoreFix.imgAlt', { count: data.imagesWithoutAlt ?? 0 });
    case 'labels':
      return t(lang, 'scoreFix.labels', { count: data.unlabeledFields ?? 0 });
    case 'size':
      return t(lang, 'scoreFix.size', { size: ((data.bytes ?? 0) / (1024 * 1024)).toFixed(2) });
    default:
      return t(lang, `scoreFix.${key}`);
  }
}

export function verdict(lang, score) {
  if (score >= 90) return t(lang, 'score.verdictGreat');
  if (score >= 70) return t(lang, 'score.verdictGood');
  if (score >= 45) return t(lang, 'score.verdictMeh');
  return t(lang, 'score.verdictBad');
}

// Gold for every score, green when the page passes. Red stays for real errors.
export function scoreTone(score) {
  return score >= 90 ? 'ok' : 'calm';
}

// The check card: the bar with the number, the three biggest fixes, the page.
export function scoreCard(lang, result, options = {}) {
  const { title = t(lang, 'score.title'), intro } = options;
  const failing = result.failing ?? [];
  const fixes = failing.slice(0, 3).map((key, index) => `${index + 1}. ${t(lang, `check.${key}`)}`);
  return card({
    lang,
    title,
    intro: intro ?? t(lang, 'score.intro', { host: hostOf(result.finalUrl ?? result.url) }),
    tone: scoreTone(result.score),
    fields: [
      field(t(lang, 'card.score'), `**${result.score} / 100**\n${bar(result.score, 100, 10)}`),
      field(
        t(lang, 'card.threeFixes'),
        fixes.length === 0 ? `${S.tick} ${t(lang, 'score.allGood')}` : fixes.join('\n'),
      ),
      field(t(lang, 'score.fieldChecks'), `${mono(`${result.passed}/${result.total}`)} ${bar(result.passed, result.total)}  ${t(lang, 'score.checksLine')}`, true),
      field(t(lang, 'score.fieldUrl'), `[${hostOf(result.finalUrl ?? result.url)}](${result.finalUrl ?? result.url})`),
    ],
  });
}

// One name for the card of a checked page.
export const checkCard = scoreCard;

// The two-row comparison: the score now, and the score after the three fixes.
export function beforeAfterCard(lang, { host, before, after, extra = [] }) {
  const now = Number.isFinite(before) ? before : null;
  const then = Number.isFinite(after) ? after : null;
  return card({
    lang,
    title: t(lang, 'compare.title'),
    intro: t(lang, 'compare.intro', { host }),
    tone: scoreTone(then ?? now ?? 0),
    fields: [
      field(t(lang, 'card.before'), `**${now ?? '?'} / 100**\n${bar(now ?? 0, 100, 10)}`),
      field(t(lang, 'card.after'), `**${then ?? '?'} / 100**\n${bar(then ?? 0, 100, 10)}`),
      ...extra,
    ],
  });
}

// A ranked list, top ten: place, name, bar, number. The own row is highlighted.
export function rankCard(lang, { title, intro, rows = [], mine = null, tone = 'calm', note = null }) {
  const best = Math.max(1, ...rows.map((row) => Number(row.value ?? 0)));
  const lines = rows.map((row, index) =>
    rankLine(index + 1, String(row.name).slice(0, 28), row.value, best, { mine: mine !== null && row.id === mine }),
  );
  const fields = [field(t(lang, 'card.rankList'), lines.join('\n') || t(lang, 'common.none'))];
  if (note) fields.push(field(t(lang, 'common.note'), note));
  return card({ lang, title, intro, tone, fields });
}

// The price card and the free page: one big price line, the free promise.
export function priceCard(lang, { free = false, title, intro, extra = [] } = {}) {
  const big = free ? t(lang, 'card.priceFree') : t(lang, 'card.pricePaid');
  return card({
    lang,
    title: title ?? t(lang, 'price.title'),
    intro: intro ?? t(lang, 'price.intro'),
    fields: [
      field(t(lang, 'card.priceField'), `**${big}**\n${free ? t(lang, 'price.look') : t(lang, 'price.keep')}`),
      field(t(lang, 'card.promise'), t(lang, 'card.freePromise')),
      ...extra,
    ],
  });
}

// The full /audit card: every check, ticked or crossed, with its weight.
export function auditCard(lang, result) {
  const rows = (result.results ?? []).map((entry) => {
    const mark = entry.pass ? S.tick : S.cross;
    return `${mark} ${mono(String(entry.weight).padStart(2, ' '))} ${t(lang, `check.${entry.key}`)}`;
  });
  return card({
    lang,
    title: t(lang, 'audit.title'),
    intro: t(lang, 'audit.intro', { host: hostOf(result.finalUrl ?? result.url) }),
    tone: scoreTone(result.score),
    fields: [
      field(t(lang, 'audit.fieldScore'), `${meter(result.score)}\n${clamp(verdict(lang, result.score), 900)}`),
      field(t(lang, 'audit.fieldChecks'), `${rows.join('\n')}\n${RULE()}\n${mono(`${result.passed}/${result.total}`)} ${bar(result.passed, result.total, 6)}`),
      field(t(lang, 'audit.fieldNext'), t(lang, 'audit.nextLine')),
      field(t(lang, 'score.fieldUrl'), `[${hostOf(result.finalUrl ?? result.url)}](${result.finalUrl ?? result.url})`),
    ],
  });
}

// The ephemeral page behind the "How to fix" button.
export function fixCard(lang, result) {
  const failing = result.failing ?? [];
  const rows = failing.map((key) => `${S.cross} ${t(lang, `check.${key}`)}\n${S.arrow} ${fixText(lang, key, result)}`);
  return card({
    lang,
    title: t(lang, 'score.fixTitle'),
    intro: t(lang, 'score.fixIntro', { host: hostOf(result.finalUrl ?? result.url) }),
    tone: failing.length === 0 ? 'ok' : 'calm',
    fields: [
      field(t(lang, 'score.fieldFixes'), rows.length === 0 ? `${S.tick} ${t(lang, 'score.allGood')}` : rows.join('\n\n')),
      field(t(lang, 'score.fieldUrl'), `[${hostOf(result.finalUrl ?? result.url)}](${result.finalUrl ?? result.url})`),
    ],
  });
}

function hostOf(url) {
  try {
    return new URL(String(url)).host || String(url);
  } catch {
    return String(url ?? '');
  }
}

// ---------------------------------------------------------------- uplift pages

// v1.24.0: every command carries a line and an example, so one group can be
// long. The lines are split at a line break, and a group may take two cards.
function chunkLines(lines, limit = 900) {
  const chunks = [];
  let current = '';
  for (const line of lines) {
    const next = current ? `${current}\n${line}` : line;
    if (current && next.length > limit) {
      chunks.push(current);
      current = line;
    } else {
      current = next;
    }
  }
  if (current) chunks.push(current);
  return chunks;
}

export function helpCards(lang, groupKey, groups) {
  const group = groups.find((entry) => entry.key === groupKey) ?? groups[0];
  const label = t(lang, `help.groups.${group.key}`);
  const chunks = chunkLines(group.lines);
  // Two fields per card: a card stays under the reply limit, and the loop stays.
  const pages = [];
  for (let index = 0; index < chunks.length; index += 2) pages.push(chunks.slice(index, index + 2));
  return pages.map((page, index) =>
    card({
      lang,
      title: index === 0 ? t(lang, 'help.title') : `${label} · ${index + 1}`,
      intro: index === 0 ? t(lang, 'help.intro') : '',
      fields: [
        ...page.map((value, part) => field(index === 0 && part === 0 ? label : `${label} · ${index * 2 + part + 1}`, value.slice(0, 1020))),
        ...(index === pages.length - 1 ? [field(t(lang, 'help.hintField'), t(lang, 'help.tip'))] : []),
      ],
    }),
  );
}

// One card, for a group that fits.
export function helpCard(lang, groupKey, groups) {
  return helpCards(lang, groupKey, groups)[0];
}

export function themeCard(lang, design, options = {}) {
  const chosen = design ?? DESIGNS[0];
  const fields = [
    field(t(lang, 'themes.fieldLine'), `${S.arrow} ${chosen.line}`),
    field(t(lang, 'themes.fieldAbout'), t(lang, `themes.design.${chosen.key}`)),
    field(t(lang, 'themes.fieldType'), mono(chosen.type)),
    field(t(lang, 'themes.fieldColors'), `${colourStrip(chosen.colors)}\n${bar(3, 3, 8)}`),
  ];
  if (options.others) fields.push(field(t(lang, 'themes.fieldOthers'), options.others));
  return card({
    lang,
    title: t(lang, 'themes.title', { name: chosen.name }),
    intro: t(lang, 'themes.intro'),
    fields,
  });
}

export function colorsCard(lang) {
  const rows = PALETTE.map(
    (entry) => `${S.dot} ${t(lang, `colors.name.${entry.key}`)} — ${mono(hex(entry.color))} — ${t(lang, `colors.use.${entry.key}`)}`,
  );
  return card({
    lang,
    title: t(lang, 'colors.title'),
    intro: t(lang, 'colors.intro'),
    fields: [
      field(t(lang, 'colors.fieldPalette'), rows.join('\n')),
      field(t(lang, 'colors.fieldNote'), t(lang, 'colors.note')),
    ],
  });
}

export function welcomeCard(lang, member) {
  const name = member?.displayName ?? member?.user?.username ?? t(lang, 'common.unknown');
  const embed = card({
    lang,
    title: t(lang, 'welcome.title', { user: name }),
    intro: t(lang, 'welcome.body'),
    tone: 'ok',
    fields: [
      field(t(lang, 'welcome.rulesTitle'), t(lang, 'welcome.rulesBody')),
      field(t(lang, 'welcome.nextField'), t(lang, 'welcome.nextStep')),
      field(t(lang, 'welcome.roleField'), `${S.tick} ${t(lang, 'welcome.roleGiven')}`),
    ],
  });
  const avatar = member?.user?.displayAvatarURL?.({ size: 128 });
  if (avatar) embed.setThumbnail(avatar);
  return embed;
}

// v1.26.0: a room opened from an answer starts with what was asked before.
export function priorFields(lang, prior = null) {
  if (!prior) return [];
  const out = [];
  if (prior.question) out.push(field(t(lang, 'ticket.priorQuestion'), String(prior.question).slice(0, 400)));
  if (prior.answer) out.push(field(t(lang, 'ticket.priorAnswer'), String(prior.answer).slice(0, 700)));
  const messages = (prior.messages ?? []).slice(-3);
  if (messages.length > 0) {
    out.push(
      field(
        t(lang, 'ticket.priorMessages'),
        messages
          .map((entry) => `${entry.role === 'assistant' ? t(lang, 'ticket.roleAssistant') : t(lang, 'ticket.roleMember')}: ${String(entry.text ?? '').slice(0, 180)}`)
          .join('\n')
          .slice(0, 900),
      ),
    );
  }
  return out;
}

export function ticketCard(lang, member, prior = null) {
  return card({
    lang,
    title: t(lang, 'ticket.cardTitle'),
    intro: t(lang, 'ticket.cardIntro', { user: member?.toString?.() ?? String(member ?? '') }),
    fields: [
      ...priorFields(lang, prior),
      field(t(lang, 'ticket.fieldHow'), t(lang, 'ticket.cardHow')),
      field(t(lang, 'ticket.fieldClose'), t(lang, 'ticket.cardClose')),
    ],
  });
}

export function welcomePreviewCard(lang, member) {
  return welcomeCard(lang, member);
}

export function statCard(lang, { title, intro, rows, tone = 'calm', note }) {
  const fields = [field(t(lang, 'common.numbers'), rows.map(([name, value]) => `${S.arrow} ${name} — ${value}`).join('\n'))];
  if (note) fields.push(field(t(lang, 'common.note'), note));
  return card({ lang, title, intro, tone, fields });
}

export { C, DESIGNS };

// The wall: a gallery of other people's upgraded sites, three per page.
// Buttons work for fifteen minutes; after that the old card is replaced by a
// fresh message instead of dead buttons.

import { randomBytes } from 'node:crypto';
import { ButtonStyle, MessageFlags } from 'discord.js';
import { t } from '../i18n.js';
import { S, bar, formatNumber, meter, mono } from '../ui/theme.js';
import { PANEL_FLAGS, actionButton, buildPanelPayload, buttonRow, page, section } from '../ui/panel.js';
import { linkButton } from '../ui/components.js';
import { errorCard } from '../ui/embeds.js';
import { scoreSite } from '../score.js';
import { recordCheck } from './checks.js';
import { logError } from '../logger.js';

export const WALL_PER_PAGE = 3;
export const WALL_PAGE_MS = 15 * 60 * 1000;

const E = MessageFlags.Ephemeral;

function num(value) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function whenMs(value) {
  if (value === null || value === undefined) return null;
  const parsed = typeof value === 'number' ? value : Date.parse(String(value));
  return Number.isFinite(parsed) ? parsed : null;
}

function cleanHost(value) {
  const host = String(value ?? '').trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '');
  return /^[a-z0-9][a-z0-9.-]*\.[a-z]{2,}$/.test(host) ? host : '';
}

function url(value, host) {
  const given = String(value ?? '').trim();
  if (/^https?:\/\//i.test(given)) return given;
  return host ? `https://${host}` : '';
}

// One site from the function, with every missing field kept as null.
export function normalizeSite(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const host = cleanHost(raw.host);
  if (!host) return null;
  const title = String(raw.title ?? '').trim().slice(0, 80) || host;
  const style = String(raw.style ?? '').trim().slice(0, 40);
  return {
    host,
    title,
    scoreBefore: num(raw.scoreBefore),
    scoreAfter: num(raw.scoreAfter),
    style,
    tookUpgrade: Boolean(raw.tookUpgrade),
    // v1.10.0: the feed may know how many people saw the new site.
    visits: num(raw.visits ?? raw.visitsAfter ?? raw.visitsTotal),
    when: whenMs(raw.when),
    afterUrl: url(raw.afterUrl ?? raw.url, host),
    beforeUrl: url(raw.beforeUrl ?? raw.oldUrl, host),
  };
}

export function normalizeSites(raw) {
  if (!Array.isArray(raw)) return [];
  return raw.map(normalizeSite).filter(Boolean);
}

export function wallBadge(lang, site) {
  return site?.tookUpgrade ? t(lang, 'wall.badgeTook') : t(lang, 'wall.badgeThinking');
}

export function wallGain(site) {
  if (typeof site?.scoreBefore !== 'number' || typeof site?.scoreAfter !== 'number') return null;
  return site.scoreAfter - site.scoreBefore;
}

export function wallPages(sites, perPage = WALL_PER_PAGE) {
  const list = Array.isArray(sites) ? sites : [];
  const size = Math.max(1, Number(perPage) || WALL_PER_PAGE);
  if (list.length === 0) return [[]];
  const out = [];
  for (let index = 0; index < list.length; index += size) out.push(list.slice(index, index + size));
  return out;
}

// The best ten upgrades: largest score gain first.
export function wallTop(sites, limit = 10) {
  return [...(Array.isArray(sites) ? sites : [])]
    .sort((a, b) => (wallGain(b) ?? -1) - (wallGain(a) ?? -1))
    .slice(0, limit);
}

// The most visited sites after the upgrade. A site without the number is out.
export function wallVisits(sites, limit = 10) {
  return [...(Array.isArray(sites) ? sites : [])]
    .filter((site) => typeof site.visits === 'number' && site.visits > 0)
    .sort((a, b) => b.visits - a.visits)
    .slice(0, limit);
}

export function wallRandom(sites, random = Math.random) {
  const list = Array.isArray(sites) ? sites : [];
  if (list.length === 0) return null;
  return list[Math.min(list.length - 1, Math.floor(random() * list.length))];
}

// The best upgrade of the last seven days, with a fallback to the best ever.
export function hallOfFame(sites, now = Date.now()) {
  const list = Array.isArray(sites) ? sites : [];
  const week = list.filter((site) => site.when !== null && now - site.when <= 7 * 86_400_000);
  const pool = week.length > 0 ? week : list;
  return wallTop(pool, 1)[0] ?? null;
}

// --------------------------------------------------------------- the registry

const registry = new Map();

export function registerWall({ sites, userId = null, now = Date.now() }) {
  const id = randomBytes(4).toString('hex');
  registry.set(id, { sites: normalizeSites(sites), userId: userId ? String(userId) : null, at: now });
  return id;
}

export function getWall(id, now = Date.now()) {
  const entry = registry.get(String(id));
  if (!entry) return null;
  if (now - entry.at > WALL_PAGE_MS) {
    registry.delete(String(id));
    return null;
  }
  return entry;
}

export function sweepWalls(now = Date.now()) {
  for (const [id, entry] of registry) {
    if (now - entry.at > WALL_PAGE_MS) registry.delete(id);
  }
}

export function clearWalls() {
  registry.clear();
}

// ------------------------------------------------------------- the wall card

function entrySection(lang, site) {
  const before = site.scoreBefore === null ? t(lang, 'wall.none') : String(site.scoreBefore);
  const after = site.scoreAfter === null ? t(lang, 'wall.none') : String(site.scoreAfter);
  const line = `${mono(`${before} → ${after}`)} ${site.scoreAfter === null ? '' : bar(site.scoreAfter, 100, 8)}`;
  const visits =
    typeof site.visits === 'number' && site.visits > 0
      ? `\n${S.dot} ${t(lang, 'wallExtra.visits', { count: formatNumber(site.visits) })}`
      : '';
  return section(
    `${site.title} ${S.dot} ${site.host}`,
    `${line}\n${t(lang, 'wall.styleLine', { style: site.style || t(lang, 'wall.styleMissing') })}\n${S.mark} **${wallBadge(lang, site)}**${visits}`,
  );
}

function navRow(wallId, index, pages, lang) {
  return buttonRow(
    actionButton(
      `wall:page:${wallId}:${index - 1}`,
      `${S.arrow} ${t(lang, 'common.back')}`,
      ButtonStyle.Secondary,
      index <= 0,
    ),
    actionButton(
      `wall:page:${wallId}:${index + 1}`,
      `${t(lang, 'common.next')} ${S.arrow}`,
      ButtonStyle.Secondary,
      index >= pages - 1,
    ),
  );
}

export function wallPayload(lang, sites, index, wallId, { empty = false } = {}) {
  const pages = wallPages(sites);
  const safe = Math.min(Math.max(0, Number(index) || 0), pages.length - 1);
  const chunk = pages[safe] ?? [];
  const rows = chunk.map((site, slot) =>
    buttonRow(
      linkButton(t(lang, 'wall.openNew'), site.afterUrl),
      linkButton(t(lang, 'wall.openOld'), site.beforeUrl),
      actionButton(
        `wall:check:${wallId}:${safe * WALL_PER_PAGE + slot}`,
        t(lang, 'wall.check'),
        ButtonStyle.Secondary,
      ),
    ),
  );

  const spec = {
    lang,
    image: 'sites',
    picture: 'small',
    pages: [
      page({
        title: t(lang, 'wall.title'),
        intro: t(lang, 'wall.intro'),
        sections:
          chunk.length > 0
            ? chunk.map((site) => entrySection(lang, site))
            : [section(t(lang, 'wall.title'), empty ? t(lang, 'wall.empty') : t(lang, 'wall.none'))],
      }),
    ],
    buttons: chunk.length > 0 ? [...rows, navRow(wallId, safe, pages.length, lang)] : [],
  };
  if (chunk.length === 0) spec.picture = 'none';
  return buildPanelPayload(spec, 0, null);
}

// A page of the wall with a fresh registry id, ready to send.
export function freshWallPayload(lang, sites, index = 0) {
  const id = registerWall({ sites });
  return { id, payload: wallPayload(lang, sites, index, id) };
}

// The one pinned wall message. It is only edited when the sites change, so a
// member's page and the fresh button ids stay as they are.
export async function ensureWallPanel(channel, { store, lang, sites } = {}) {
  const guildId = String(channel?.guild?.id ?? channel?.guildId ?? '');
  const list = normalizeSites(sites);
  if (guildId) store?.setMeta?.(guildId, 'wall.sites', list);

  const signature = JSON.stringify(
    list.map((site) => [site.host, site.scoreAfter, site.tookUpgrade, site.style, site.visits]),
  );
  const stored = guildId ? store?.ids?.(guildId)?.['sig.wall'] : null;
  const known = guildId ? store?.ids?.(guildId)?.['message.wall'] : null;
  let message = known ? await channel.messages?.fetch?.(known).catch(() => null) : null;

  if (message && stored === signature) {
    if (message.pin && !message.pinned) await message.pin().catch?.(() => {});
    return { message, edited: false };
  }

  const { id, payload } = freshWallPayload(lang, list);
  if (!message) message = await channel.send(payload);
  else await message.edit(payload);

  if (message.pin && !message.pinned) await message.pin().catch?.(() => {});
  if (guildId) {
    store?.remember?.(guildId, 'message.wall', message.id);
    store?.remember?.(guildId, 'sig.wall', signature);
  }
  return { message, edited: true, wallId: id };
}

// ------------------------------------------------------------ wall buttons

function expiredNote(lang) {
  return { embeds: [errorCard(lang, t(lang, 'wall.expired'))], flags: E };
}

function checkSpec(lang, host, result) {
  if (result?.error) {
    return {
      lang,
      pages: [
        page({
          title: t(lang, 'wall.checkDone', { host }),
          intro: t(lang, 'score.failFetch', { error: result.detail ?? result.error }),
          sections: [],
        }),
      ],
    };
  }
  const failing = result.failing ?? [];
  return {
    lang,
    image: 'commands',
    picture: 'small',
    pages: [
      page({
        title: t(lang, 'wall.checkDone', { host }),
        intro: t(lang, 'wall.checkIntro'),
        sections: [
          section(t(lang, 'score.fieldScore'), `${meter(result.score)}\n${t(lang, 'score.checks', {
            passed: result.passed,
            total: result.total,
          })}`),
          section(
            t(lang, 'score.fieldFixes'),
            failing.length === 0
              ? `${S.tick} ${t(lang, 'score.allGood')}`
              : failing.slice(0, 4).map((key) => `${S.cross} ${t(lang, `check.${key}`)}`).join('\n'),
          ),
        ],
      }),
    ],
    buttons: [buttonRow(linkButton(t(lang, 'wall.openNew'), `https://${host}`))],
  };
}

// Returns true when the button belonged to the wall.
export async function handleWallButton(interaction, { store, lang } = {}) {
  const id = String(interaction.customId ?? '');
  if (!id.startsWith('wall:')) return false;
  const [, action, wallId, rawSlot] = id.split(':');

  if (action === 'page') {
    const entry = getWall(wallId);
    if (!entry) {
      await replyFresh(interaction, store, lang);
      return true;
    }
    const index = Math.max(0, Number(rawSlot) || 0);
    await interaction.update(wallPayload(lang, entry.sites, index, wallId)).catch((error) => logError('wall page', error));
    return true;
  }

  if (action === 'check') {
    const entry = getWall(wallId);
    if (!entry) {
      await interaction.reply(expiredNote(lang));
      return true;
    }
    const site = entry.sites[Number(rawSlot) || 0];
    if (!site) {
      await interaction.reply({ embeds: [errorCard(lang, t(lang, 'wall.notFound'))], flags: E });
      return true;
    }
    await interaction.deferReply({ flags: E });
    const result = await scoreSite(`https://${site.host}`);
    if (!result.error) {
      recordCheck(store, interaction.guildId, interaction.user.id, site.host, { wallSites: entry.sites });
    }
    const spec = checkSpec(lang, site.host, result);
    await interaction.editReply(buildPanelPayload(spec, 0, null)).catch((error) => logError('wall check', error));
    return true;
  }

  return false;
}

// A dead card is replaced by a fresh message with live buttons.
async function replyFresh(interaction, store, lang) {
  const sites = normalizeSites(store?.meta?.(interaction.guildId)?.['wall.sites']);
  await interaction.reply(expiredNote(lang)).catch(() => {});
  if (sites.length === 0) return;
  const { payload } = freshWallPayload(lang, sites, 0);
  const channel = interaction.channel;
  await channel?.send?.(payload).catch((error) => logError('wall fresh', error));
  await interaction.message?.delete?.().catch(() => {});
}

export { formatNumber };

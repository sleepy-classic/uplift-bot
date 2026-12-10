// The share tools of v1.10.0: the badge snippet, the before-and-after card and
// the referral code. Every part is built here, so a command only reads and sends.

import crypto from 'node:crypto';
import { t } from '../i18n.js';
import { config } from '../config.js';
import { VERSION, mono } from '../ui/theme.js';
import { card } from '../ui/embeds.js';
import { linkButton, row } from '../ui/components.js';
import { renderShareCard } from '../ui/font.js';

// One host, cleaned: no path, no protocol, lowercase.
export function cleanHost(input) {
  const host = String(input ?? '')
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/\/.*$/, '')
    .replace(/:\d+$/, '');
  return /^[a-z0-9][a-z0-9.-]*\.[a-z]{2,}$/.test(host) ? host : '';
}

// The same code for the same member in the same server, on every run.
export function referralCode(guildId, userId) {
  const hash = crypto.createHash('sha1').update(`uplift:${guildId}:${userId}`).digest('hex').toUpperCase();
  return `UP-${hash.slice(0, 5)}`;
}

export function referralUrl(code, siteUrl = config.siteUrl) {
  return `${siteUrl}/?utm_source=uplift&utm_medium=referral&utm_campaign=${encodeURIComponent(code)}`;
}

// The link that carries the badge: a small tag, so the owner sees the clicks.
export function badgeHref(host, siteUrl = config.siteUrl, version = VERSION) {
  return `https://${host}/?utm_source=uplift&utm_medium=badge&utm_campaign=v${version}`;
}

// A small inline SVG: ink, cream and one gold number. No file to host.
export function badgeSvg(score) {
  const value = Number.isFinite(Number(score)) ? Math.max(0, Math.min(100, Math.round(Number(score)))) : '?';
  return (
    '<svg xmlns="http://www.w3.org/2000/svg" width="196" height="44" role="img" aria-label="Uplift score ' +
    `${value} of 100"><rect width="196" height="44" rx="8" fill="#0B0B0C"/>` +
    '<rect x="0.5" y="0.5" width="195" height="43" rx="8" fill="none" stroke="#C08A2E" stroke-opacity="0.5"/>' +
    '<text x="12" y="28" font-family="monospace" font-size="13" fill="#F4F2EE" letter-spacing="1">UPLIFT</text>' +
    `<text x="184" y="28" text-anchor="end" font-family="monospace" font-size="15" fill="#C08A2E">${value}/100</text></svg>`
  );
}

// The exact HTML to paste: a link around the badge.
export function badgeSnippet({ host, score, siteUrl = config.siteUrl, version = VERSION }) {
  return [
    `<a href="${badgeHref(host, siteUrl, version)}" target="_blank" rel="noopener">`,
    badgeSvg(score),
    '</a>',
  ].join('\n');
}

// The same snippet, ready for a code block in a message.
export function badgeCodeBlock(options) {
  return `\`\`\`html\n${badgeSnippet(options)}\n\`\`\``;
}

// The line a member copies under the picture.
export function shareText(lang, site) {
  const name = site.title || site.host;
  const before = site.scoreBefore;
  const after = site.scoreAfter;
  const scores =
    before === null || before === undefined || after === null || after === undefined
      ? `${after ?? '?'}/100`
      : `${before} to ${after} of 100`;
  const url = `${site.afterUrl || `https://${site.host}`}/?utm_source=uplift&utm_medium=sharecard&utm_campaign=v${VERSION}`;
  return t(lang, 'share.postLine', { name, scores, url });
}

// A square picture, uploaded with the card. 1080 x 1080, drawn in code.
export function shareCardImage(site, version = VERSION) {
  return renderShareCard(
    {
      title: site.title || site.host,
      host: site.host,
      before: site.scoreBefore,
      after: site.scoreAfter,
      version,
    },
    1080,
  );
}

// The card that carries the picture and the text to copy.
export function shareCardPayload(lang, site, { now = Date.now() } = {}) {
  const image = shareCardImage(site);
  const text = shareText(lang, site);
  const embed = card({
    lang,
    title: t(lang, 'share.sharecardTitle'),
    intro: t(lang, 'share.sharecardIntro'),
    fields: [
      {
        name: t(lang, 'share.scoreNow'),
        value: `${mono(`${site.scoreBefore ?? '?'} → ${site.scoreAfter ?? '?'}`)} ${site.host}`,
      },
      { name: t(lang, 'share.sharecardText'), value: `\`\`\`\n${text}\n\`\`\`` },
    ],
    image: 'attachment://sharecard.png',
  });
  return {
    content: '',
    embeds: [embed.toJSON()],
    components: [
      row(
        linkButton(t(lang, 'wall.openNew'), site.afterUrl || `https://${site.host}`),
        linkButton(t(lang, 'links.site'), config.siteUrl),
      ).toJSON(),
    ],
    files: [{ attachment: image, name: 'sharecard.png' }],
    builtAt: now,
  };
}

// The referral line for /profile: code, link and how many members used it.
export function referralLine(lang, { code, count }) {
  const used = count > 0 ? t(lang, 'profileExtra.referralCount', { count }) : t(lang, 'profileExtra.referralNone');
  return `${mono(code)} ${'\u00b7'} ${used}`;
}

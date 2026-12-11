// Renders a few real bot cards as HTML and, when Playwright is installed,
// as a screenshot at 390 px. This is how the design is checked without Discord.
//
//   npm run preview      -> docs/preview/uplift-bot-cards.html and .png

import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { analyzeSite } from '../src/score.js';
import {
  auditCard,
  beforeAfterCard,
  card,
  colorsCard,
  confirmCard,
  errorCard,
  helpCard,
  listCard,
  okCard,
  priceCard,
  rankCard,
  scoreCard,
  themeCard,
  ticketCard,
  welcomeCard,
} from '../src/ui/embeds.js';
import { siteRows } from '../src/ui/components.js';
// v1.26.0: an answer from the knowledge file, with its two buttons.
import { voteRow, voteTicketRow } from '../src/features/answer-votes.js';
import { groundedAnswer } from '../src/features/assistant.js';
import { t } from '../src/i18n.js';
import { SECTIONS } from '../src/commands/definitions.js';
import { C, DESIGNS, FOOTER, S, hex } from '../src/ui/theme.js';

const OUT_DIR = path.join(process.cwd(), 'docs', 'preview');
const HTML_FILE = path.join(OUT_DIR, 'uplift-bot-cards.html');
const PNG_FILE = path.join(OUT_DIR, 'uplift-bot-cards.png');

const BROKEN = `<!doctype html><html><head><title>Shop</title></head><body>
  <h1>Bäckerei Sommer</h1><h3>Öffnungszeiten</h3><img src="brot.png"><form><input id="mail"></form>
  <p>Brot und Brötchen in Leipzig.</p></body></html>`;

const CLEAN = `<!doctype html><html lang="en"><head>
  <title>Bäckerei Sommer - Brot aus Leipzig</title>
  <meta name="description" content="Frisches Brot und Brötchen aus Leipzig. Öffnungszeiten und Vorbestellung.">
  <meta name="viewport" content="width=device-width, initial-scale=1"></head><body>
  <h1>Bäckerei Sommer</h1><h2>Heute</h2><img src="brot.png" alt="Brot auf einem Holzbrett">
  <form><label for="mail">E-Mail</label><input id="mail" type="email"></form></body></html>`;

// Same shape as scoreSite() returns, so the cards show a real host and a real link.
const broken = {
  url: 'https://sommer.example',
  finalUrl: 'https://sommer.example',
  ...analyzeSite({ url: 'https://sommer.example', html: BROKEN, bytes: 4200, contentType: 'text/html' }),
};
const clean = {
  url: 'https://sommer.example',
  finalUrl: 'https://sommer.example',
  ...analyzeSite({ url: 'https://sommer.example', html: CLEAN, bytes: 4800, contentType: 'text/html' }),
};

const groups = SECTIONS.map((section) => ({
  key: section.key,
  lines: section.commands.map((name) => `**/${name}** — ${name}`),
}));

const member = { displayName: 'Nora', toString: () => '@Nora', user: { username: 'nora' } };

const answer = groundedAnswer('en', 'What does it cost?');

// The /ask card as the panel sends it: a marked title, one italic block, the footer.
function panelCard(title, body) {
  return {
    toJSON: () => ({
      color: C.gold,
      title: `${S.mark} ${title}`,
      description: `${S.slash} *${body}*`,
      fields: [],
      footer: { text: FOOTER },
    }),
  };
}

const cards = [
  [
    '/ask — an answer, and the two buttons under it',
    panelCard(t('en', 'assistant.title'), answer.text),
    [voteRow('en', 'a1')],
  ],
  [
    '/ask — a question the file cannot answer',
    panelCard(t('en', 'assistant.title'), groundedAnswer('en', 'Do you offer refunds?').text),
    [voteRow('en', 'a2'), voteTicketRow('en', 'a2')],
  ],
  ['/score — the check card, with the site buttons', scoreCard('en', broken), siteRows('en', ['demo', 'code'])],
  ['/compare — before and after', beforeAfterCard('en', { host: 'sommer.example', before: broken.score, after: 96 }), siteRows('en', ['check', 'demo'])],
  [
    '/wall top — the ranked list',
    rankCard('en', {
      title: 'The best upgrades',
      intro: 'The ten pages that gained the most.',
      rows: [
        { id: 'a', name: 'Bäckerei Sommer', value: 96 },
        { id: 'b', name: 'Elektro Meyer', value: 92 },
        { id: 'c', name: 'Nora Feld', value: 88 },
        { id: 'd', name: 'Kiosk West', value: 71 },
        { id: 'e', name: 'Studio Ohm', value: 64 },
      ],
      mine: 'c',
    }),
    siteRows('en', ['demo', 'check']),
  ],
  ['/price — the price card', priceCard('en'), siteRows('en', ['free', 'code'])],
  ['/score — a page that needs work', scoreCard('en', broken)],
  ['/audit — every check', auditCard('en', broken)],
  ['/score — a clean page', scoreCard('en', clean)],
  ['/help — grouped', helpCard('en', 'start', groups)],
  ['/theme — Noir', themeCard('en', DESIGNS[2])],
  ['/colors — the palette', colorsCard('en')],
  [
    '/leaderboard — paginated',
    listCard({
      lang: 'en',
      title: 'Leaderboard',
      intro: 'The ten who talk the most. One point a minute each.',
      page: 0,
      pages: 3,
      lines: [
        '**1.** Nora — level 7, 480 points',
        '**2.** Jonas — level 5, 260 points',
        '**3.** Aylin — level 3, 120 points',
        '**4.** Ben — level 2, 70 points',
      ],
    }),
  ],
  [
    '/rank — level and bar',
    card({
      lang: 'en',
      title: 'Rank of Nora',
      intro: 'One point for each message, at most one a minute.',
      fields: [
        { name: 'Level', value: '`L7`  ████████░░\nTop: level 7' },
        { name: 'Experience', value: '`480` ██████', inline: true },
        { name: 'Place in the server', value: '`#1 of 12`', inline: true },
        { name: 'To the next level', value: '20 points. About 20 minutes of talking.' },
      ],
    }),
  ],
  ['/kick — the confirm step', confirmCard({ lang: 'en', title: 'Kick Ben?', body: 'They lose their place here. They can come back with a new invite.\n\nReason: spam' })],
  ['/idea — saved', okCard('en', 'Idea saved', 'Thanks. The team reads every one.')],
  ['/ticket — the private room', ticketCard('en', member)],
  ['an error, in soft red', errorCard('en', 'Minutes must be between 1 and 10080 (seven days).')],
  ['/welcome-preview', welcomeCard('en', member)],
];

function escapeHtml(text) {
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function inline(text) {
  let html = escapeHtml(text);
  html = html.replace(/`([^`]+)`/g, '<code>$1</code>');
  html = html.replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>');
  html = html.replace(/\*([^*]+)\*/g, '<i>$1</i>');
  html = html.replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2">$1</a>');
  html = html.replace(/&lt;t:(\d+):[A-Za-z]&gt;/g, 'in a moment');
  html = html.replace(/&lt;@&amp;?(\d+)&gt;/g, '@role');
  html = html.replace(/&lt;@(\d+)&gt;/g, '@member');
  html = html.replace(/&lt;#(\d+)&gt;/g, '#channel');
  return html.replace(/\n/g, '<br>');
}

function cardHtml(json) {
  const accent = `#${(json.color ?? 0xc08a2e).toString(16).padStart(6, '0')}`;
  const fields = (json.fields ?? [])
    .map(
      (field) => `<div class="field">
        <div class="field-name">${inline(field.name)}</div>
        <div class="field-value">${inline(field.value)}</div>
      </div>`,
    )
    .join('');
  return `<article class="embed" style="border-left-color:${accent}">
    <h2>${inline(json.title ?? '')}</h2>
    ${json.description ? `<p class="intro">${inline(json.description)}</p>` : ''}
    ${fields}
    <footer><span>${escapeHtml(FOOTER)}</span><span>today at 14:02</span></footer>
  </article>`;
}

function buttonsHtml(rows = []) {
  if (rows.length === 0) return '';
  return `<div class="rows">${rows
    .map(
      (row) => `<div class="row">${row
        .toJSON()
        .components.map((button) => `<span class="button">${escapeHtml(button.label)}</span>`)
        .join('')}</div>`,
    )
    .join('')}</div>`;
}

const body = cards
  .map(
    ([label, embed, rows]) => `<section class="shot">
      <div class="label">${escapeHtml(label)}</div>
      ${cardHtml(embed.toJSON())}
      ${buttonsHtml(rows)}
    </section>`,
  )
  .join('\n');

const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Uplift bot — card preview</title>
<style>
  :root {
    --ink: #0b0b0c;
    --cream: #f4f2ee;
    --gold: ${hex(C.gold)};
    --warm: ${hex(0x82622a)};
    --app: #313338;
  }
  * { box-sizing: border-box; }
  body {
    margin: 0;
    padding: 16px 16px 40px;
    background: var(--ink);
    color: var(--cream);
    font: 15px/1.45 -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
    -webkit-font-smoothing: antialiased;
  }
  .shot { margin: 0 0 26px; }
  .label {
    font-size: 11px;
    letter-spacing: .12em;
    text-transform: uppercase;
    color: var(--warm);
    margin: 0 0 8px 4px;
  }
  .embed {
    background: #2b2d31;
    border-left: 4px solid var(--gold);
    border-radius: 4px;
    padding: 14px 14px 10px;
    max-width: 358px;
    box-shadow: 0 10px 30px rgba(0,0,0,.45);
  }
  h2 { font-size: 16px; line-height: 1.3; margin: 0 0 6px; color: var(--cream); }
  .intro { margin: 0 0 12px; color: #d7d3ca; font-size: 14px; }
  .field { margin: 0 0 12px; }
  .field-name { font-size: 13px; font-weight: 700; color: #cbbfa8; margin-bottom: 4px; }
  .field-value { font-size: 14px; color: #e6e2da; white-space: normal; }
  .rows { display: flex; flex-direction: column; gap: 6px; margin: 8px 0 0 4px; max-width: 358px; }
  .row { display: flex; gap: 6px; }
  .button {
    flex: 1;
    text-align: center;
    background: #4e5058;
    color: #f2f3f5;
    border-radius: 4px;
    padding: 7px 6px;
    font-size: 13px;
    font-weight: 600;
  }
  code {
    font-family: ui-monospace, "SF Mono", Menlo, Consolas, monospace;
    font-size: 13px;
    background: #1e1f22;
    border-radius: 3px;
    padding: 1px 4px;
    color: #f0e7d4;
  }
  a { color: #a9c7e8; text-decoration: none; }
  footer {
    display: flex;
    gap: 10px;
    justify-content: space-between;
    border-top: 1px solid rgba(244,242,238,.08);
    padding-top: 8px;
    margin-top: 4px;
    font-size: 11px;
    color: #9a958c;
  }
</style>
</head>
<body>
${body}
</body>
</html>
`;

fs.mkdirSync(OUT_DIR, { recursive: true });
fs.writeFileSync(HTML_FILE, html);
console.log(`HTML written: ${path.relative(process.cwd(), HTML_FILE)}`);

let chromium = null;
try {
  ({ chromium } = await import('playwright'));
} catch {
  console.log('Playwright is not installed. The HTML is ready; run it in a browser.');
}

if (chromium) {
  try {
    const browser = await chromium.launch({ args: ['--no-sandbox', '--disable-dev-shm-usage'] });
    const page = await browser.newPage({ viewport: { width: 390, height: 1200 }, deviceScaleFactor: 1 });
    await page.goto(pathToFileURL(HTML_FILE).href, { waitUntil: 'load' });
    await page.screenshot({ path: PNG_FILE, fullPage: true });
    await browser.close();
    console.log(`Screenshot written: ${path.relative(process.cwd(), PNG_FILE)} (390 px wide)`);
  } catch (error) {
    console.log(`Screenshot failed: ${error?.message ?? error}`);
  }
}

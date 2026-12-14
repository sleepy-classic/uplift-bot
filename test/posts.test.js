// The pinned cards, checked without Discord: menu options, buttons, the banner
// attachment, the text budget and EN/DE parity.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

import {
  BANNER_PATH,
  BANNER_REF,
  HELP_VALUES,
  ICON_PATH,
  MENU_VALUES,
  POSTS,
  buildPost,
  helpAnswer,
  sectionHeader,
  welcomeAnswer,
  ANNOUNCEMENT_TEXT,
  WELCOME_TEXT,
} from '../src/ui/posts.js';
import { ensureAssets, renderBanner, renderIcon } from '../src/ui/assets.js';
// v1.16.0: the welcome card is a panel, so its gold accent lives in components.js.
import { ACCENT } from '../src/ui/components.js';
import { config } from '../src/config.js';
import { FOOTER, TONE } from '../src/ui/theme.js';
import { flattenKeys, strings, t } from '../src/i18n.js';

const LANGS = ['en', 'de'];
const KEYS = Object.keys(POSTS);
const EMOJI = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;

// v1.16.0: the welcome card is a container panel, the other cards are embeds.
const EMBED_KEYS = KEYS.filter((key) => key !== 'welcome');

function everyPost() {
  return LANGS.flatMap((lang) => EMBED_KEYS.map((key) => [lang, key, buildPost(key, lang)]));
}

function welcomePanel(lang) {
  const payload = buildPost('welcome', lang);
  const container = payload.components[0];
  return { payload, container, body: JSON.stringify(container?.toJSON ? container.toJSON() : container) };
}

test('every card uses the gold accent, the footer and a timestamp', () => {
  assert.deepEqual(KEYS.sort(), [
    'announcement',
    'askAssistant',
    'bugs',
    'changelog',
    'demos',
    'design',
    'faq',
    'help',
    'introduce',
    'offTopic',
    'pingRole',
    'reports',
    'rules',
    'showSite',
    'staffNotes',
    'styles',
    'teamChat',
    'ticket',
    'uplift',
    'welcome',
  ]);
  for (const [lang, key, payload] of everyPost()) {
    assert.equal(payload.embeds.length, 1, `${lang}/${key}: one embed per card`);
    const embed = payload.embeds[0];
    assert.equal(embed.color, TONE.calm, `${lang}/${key}: accent must be gold`);
    assert.equal(embed.footer.text, FOOTER, `${lang}/${key}: footer`);
    assert.ok(embed.timestamp, `${lang}/${key}: timestamp`);
    assert.match(embed.title, /^◆ /, `${lang}/${key}: title mark`);
    assert.ok(!EMOJI.test(JSON.stringify(embed)), `${lang}/${key}: no emoji`);
  }

  // The welcome panel keeps the gold accent, the footer and the timestamp.
  for (const lang of LANGS) {
    const { payload, container, body } = welcomePanel(lang);
    assert.equal(payload.embeds, undefined, `${lang}: the welcome card is a panel, not an embed`);
    const json = container?.toJSON ? container.toJSON() : container;
    assert.equal(json.accent_color, ACCENT, `${lang}: the welcome panel keeps the gold accent`);
    assert.ok(body.includes(FOOTER), `${lang}: the welcome panel keeps the footer`);
    // A panel has no timestamp: the gold accent, the footer and the version carry it.
    assert.ok(body.includes('v1.'), `${lang}: the welcome panel keeps the version`);
  }
});

test('the banner travels with the two big cards and nowhere else', () => {
  ensureAssets();
  assert.ok(fs.existsSync(BANNER_PATH), 'docs/assets/banner.png is missing');
  assert.ok(fs.existsSync(ICON_PATH), 'docs/assets/icon.png is missing');
  assert.ok(fs.statSync(BANNER_PATH).size > 1000, 'the banner is a real picture');
  assert.ok(fs.statSync(ICON_PATH).size > 500, 'the icon is a real picture');

  for (const lang of LANGS) {
    // v1.16.0: only the announcement keeps the banner. The welcome card is a
    // panel with its own small picture, so the banner is not sent twice.
    const announcement = buildPost('announcement', lang);
    assert.equal(announcement.embeds[0].image.url, BANNER_REF, `${lang}/announcement: banner image`);
    assert.equal(announcement.files.length, 1, `${lang}/announcement: one attachment`);
    assert.match(announcement.files[0].attachment, /docs[\\/]assets[\\/]banner\.png$/);
    assert.equal(announcement.files[0].name, 'banner.png');

    const { payload, body } = welcomePanel(lang);
    assert.ok(!(payload.files ?? []).some((file) => /banner/.test(String(file.name ?? file.attachment))), `${lang}/welcome: no banner`);
    assert.ok(!body.includes(BANNER_REF), `${lang}/welcome: the panel must not point at the banner`);
    for (const key of ['rules', 'help', 'showSite', 'pingRole', 'design', 'bugs']) {
      const payload = buildPost(key, lang);
      assert.equal(payload.embeds[0].image, undefined, `${lang}/${key}: no image`);
      assert.equal(payload.files.length, 0, `${lang}/${key}: no attachment`);
    }
  }
});

test('the announcement words stay as written and the welcome panel keeps the owner line', () => {
  for (const lang of LANGS) {
    assert.equal(buildPost('announcement', lang).embeds[0].description, ANNOUNCEMENT_TEXT);
    // v1.16.0: the welcome card is the panel, so the plain text is not posted.
    assert.ok(!welcomePanel(lang).body.includes(WELCOME_TEXT.slice(0, 40)));
    assert.ok(welcomePanel(lang).body.includes(t(lang, 'welcomePanel.intro')));
  }
  assert.ok(ANNOUNCEMENT_TEXT.startsWith('Uplift is open.'));
  assert.equal(t('en', 'welcomePanel.intro'), 'Free to look. Premium 24.99 EUR a month, Max 49.99 EUR, the code alone 19 EUR.');
});

test('the welcome panel has three buttons, no menu, and each menu answer keeps its link', () => {
  for (const lang of LANGS) {
    const { container } = welcomePanel(lang);
    // The container holds the card and the button row as its last child.
    const json = container?.toJSON ? container.toJSON() : container;
    const rows = (json.components ?? []).filter((entry) => entry.type === 1);
    assert.equal(rows.length, 1, `${lang}: one button row`);
    const buttons = rows[0].components;
    assert.equal(buttons.length, 3, `${lang}: three buttons`);
    // Piece 41: the three paths of a new member, in this order.
    assert.deepEqual(
      buttons.map((button) => button.label),
      [t(lang, 'join.help'), t(lang, 'join.site'), t(lang, 'join.staff')],
    );
    assert.equal(buttons[0].style, 1, `${lang}: I need help is the primary button`);
    // Piece 42: the three questions come before the ticket.
    assert.equal(buttons[0].custom_id, 'join:help');
    assert.equal(buttons[1].style, 5, `${lang}: the site path is a link`);
    assert.match(buttons[1].url, /\/build$/);
    assert.equal(buttons[2].style, 2, `${lang}: the staff path is a quiet button`);
    assert.equal(buttons[2].custom_id, 'join:staff');
    assert.ok(!JSON.stringify(container).includes('welcome:pick'), `${lang}: the old menu is gone`);

    for (const value of MENU_VALUES) {
      const answer = welcomeAnswer(lang, value);
      assert.equal(answer.embeds.length, 1);
      assert.equal(answer.embeds[0].color, TONE.calm);
      assert.equal(answer.components.length, 1);
      const button = answer.components[0].components[0];
      assert.equal(button.type, 2, 'a button');
      assert.equal(button.style, 5, 'a link button');
      assert.match(button.url, /^https:\/\//);
      assert.ok(button.label.length > 0);
    }
  }
  assert.match(welcomeAnswer('en', 'talk').components[0].components[0].url, /#community$/);
  assert.match(welcomeAnswer('en', 'check').components[0].components[0].url, /#check$/);
  assert.match(welcomeAnswer('en', 'demos').components[0].components[0].url, /#examples$/);
});

test('the help card has a Get help button and five questions', () => {
  for (const lang of LANGS) {
    const payload = buildPost('help', lang);
    const [buttonRow, menuRow] = payload.components;
    const button = buttonRow.components[0];
    assert.equal(button.custom_id, 'help:open');
    assert.equal(button.style, 1, 'the help button is primary');
    assert.equal(button.label, t(lang, 'posts.help.button'));

    const menu = menuRow.components[0];
    assert.equal(menu.custom_id, 'help:pick');
    assert.deepEqual(
      menu.options.map((option) => option.value),
      HELP_VALUES,
    );
    assert.equal(menu.options.length, 5);
    assert.deepEqual(
      menu.options.map((option) => option.label),
      HELP_VALUES.map((value) => t(lang, `faq.q${value}`)),
    );

    for (const value of HELP_VALUES) {
      const answer = helpAnswer(lang, value);
      assert.equal(answer.embeds[0].fields[0].value.includes(t(lang, `faq.a${value}`)), true);
    }
  }
});

test('the handy cards carry the right buttons', () => {
  for (const lang of LANGS) {
    const show = buildPost('showSite', lang).components[0].components;
    assert.equal(show.length, 2);
    assert.match(show[0].url, /#check$/);
    assert.match(show[1].url, /#examples$/);
    assert.ok(show[0].url.startsWith(config.siteUrl));

    const announce = buildPost('announcement', lang).components[0].components;
    assert.equal(announce.length, 2);
    assert.match(announce[0].url, /#check$/);
    assert.match(announce[1].url, /#examples$/);

    const ping = buildPost('pingRole', lang).components[0].components[0];
    assert.equal(ping.custom_id, 'pingrole:toggle');
    assert.equal(ping.style, 2, 'the ping button is quiet');

    assert.equal(buildPost('rules', lang).components.length, 0);
    assert.equal(buildPost('design', lang).components.length, 0);
    assert.equal(buildPost('bugs', lang).components.length, 0);
  }
});

test('every card reads well on a phone', () => {
  for (const [lang, key, payload] of everyPost()) {
    const embed = payload.embeds[0];
    assert.ok(embed.title.length <= 60, `${lang}/${key}: title is ${embed.title.length} characters`);
    const text = `${embed.description ?? ''}${(embed.fields ?? [])
      .map((field) => field.value)
      .join('')}`;
    assert.ok(text.length <= 600, `${lang}/${key}: text is ${text.length} characters`);
    for (const field of embed.fields ?? []) {
      assert.match(field.name, /^▸ /, `${lang}/${key}: field mark`);
      assert.ok(field.value.length <= 1024);
    }
  }
  // The welcome panel is a container with short lines, so it fits a phone too.
  for (const lang of LANGS) {
    const { body } = welcomePanel(lang);
    assert.ok(body.length <= 2400, `${lang}: the welcome panel is ${body.length} characters`);
  }
});

test('the rules card is a clean list with our arrow, no image', () => {
  for (const lang of LANGS) {
    const embed = buildPost('rules', lang).embeds[0];
    assert.equal(embed.image, undefined);
    const lines = embed.description.split('\n');
    assert.ok(lines.length >= 3 && lines.length <= 6, `${lang}: ${lines.length} lines`);
    for (const line of lines) assert.match(line, /^▸ \S/);
  }
});

test('the pictures are drawn without a binary in the repository', () => {
  const banner = renderBanner();
  const icon = renderIcon();
  // PNG signature, then the width and height of the banner: 1200 x 675.
  assert.deepEqual([...banner.subarray(0, 8)], [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  assert.equal(banner.readUInt32BE(16), 1200);
  assert.equal(banner.readUInt32BE(20), 675);
  assert.equal(icon.readUInt32BE(16), 512);
  assert.equal(icon.readUInt32BE(20), 512);
  // Same seed, same picture: a rebuild cannot drift.
  assert.ok(banner.equals(renderBanner()), 'the banner is the same on every run');
  assert.ok(icon.equals(renderIcon()), 'the icon is the same on every run');
});

test('section headers are two lines in our marks, in both languages', () => {
  for (const lang of LANGS) {
    for (const key of ['start', 'uplift', 'community']) {
      const header = sectionHeader(lang, key);
      const lines = header.split('\n');
      assert.equal(lines.length, 2, `${lang}/${key}: two lines`);
      assert.match(lines[0], /^▸ [A-ZÄÖÜ ]+$/, `${lang}/${key}: mark and uppercase label`);
      assert.equal(lines[0].slice(2), t(lang, `posts.section.${key}`));
      assert.match(lines[1], /^—+$/);
    }
  }
});

test('every channel has a topic in both languages', () => {
  const keys = ['welcome', 'rules', 'announcements', 'showYourSite', 'designTalk', 'help', 'bugs', 'general', 'modLog'];
  for (const key of keys) {
    for (const lang of LANGS) {
      const text = t(lang, `topics.${key}`);
      assert.notEqual(text, `topics.${key}`, `${lang}: missing topic ${key}`);
      assert.ok(text.length > 10 && text.length <= 190, `${lang}/${key}: ${text.length} characters`);
    }
  }
});

test('English and German keep the same keys after the new cards', () => {
  assert.deepEqual(flattenKeys(strings.de), flattenKeys(strings.en));
  for (const key of flattenKeys(strings.en)) {
    assert.notEqual(t('de', key, { demo: 'x' }), key, `missing ${key} in de`);
  }
});

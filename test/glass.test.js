// Piece 11 (v1.28.0): the glass theme, the panel builders with their plain-embed
// fallback, and the badge rules. No Discord connection and no network.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { MessageFlags } from 'discord.js';

import { ACCENT, C, FOOTER, GLASS, S, VERSION, header, panelFooter, softRule } from '../src/ui/theme.js';
import { PANEL_FLAGS, PICTURES, buildPanelPayload, choicePanel, fallbackPayload, page, row, section, selectMenu, buttonRow, actionButton } from '../src/ui/panel.js';
import { BADGE_MAX_BYTES, BADGE_FILES, renderBadge } from '../src/ui/chips.js';
import { BADGE_KEYS, BADGE_ORDER, badgePictures, badgeRules, earnedBadges, allBadges, topBadges } from '../src/features/badges.js';
import { supportSpec, flowSpec, questionSpec, closedSpec, answerRow, CATEGORIES } from '../src/commands/support.js';
import { profileSpec } from '../src/commands/profile.js';
import { createStore } from '../src/store.js';
import { VERSION as DEFINED_VERSION, SECTIONS } from '../src/commands/definitions.js';
import { COMMAND_NAMES } from '../src/commands/index.js';
import { t } from '../src/i18n.js';

const PACKAGE = JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
const LANGS = ['en', 'de'];
const GUILD = '1580588452624212041';

function json(payload = {}) {
  return JSON.parse(JSON.stringify(payload));
}

// ---------------------------------------------------------------- the theme

test('one theme module holds the ink ground, the gold accent, the rule and the footer', () => {
  assert.equal(VERSION, PACKAGE.version, 'the theme version and package.json must agree');
  assert.equal(DEFINED_VERSION, PACKAGE.version, 'the command definitions must carry the same version');
  assert.equal(GLASS.ink, C.ink, 'the ink ground is the palette ink');
  assert.equal(GLASS.accent, C.gold, 'gold is the one accent');
  assert.equal(ACCENT, C.gold);
  assert.equal(GLASS.soft, 0xd8b16a, 'the rule is a soft gold');
  assert.equal(FOOTER, `Uplift · v${VERSION}`);
  assert.match(FOOTER, /v1\.28\.0/);

  assert.equal(header('Profile'), `## ${S.mark} Profile`);
  assert.ok(softRule().length >= 3, 'the rule must draw something');
  assert.equal(softRule(8), S.line.repeat(8));
  assert.equal(panelFooter({ page: 0, pages: 2 }), `-# ${S.dot} ${FOOTER} ${S.dot} Page 1 of 2 ${S.dot}`);
  assert.match(panelFooter(), /Uplift/);
});

// --------------------------------------------------------- the panel builders

test('every container carries the gold accent, the header and one footer', () => {
  for (const lang of LANGS) {
    const payload = json(buildPanelPayload(supportSpec(lang), 0, null));
    assert.equal(payload.flags, PANEL_FLAGS, `${lang}: the panel is not a component message`);
    const container = payload.components[0];
    assert.equal(container.type, 17, `${lang}: no container block`);
    assert.equal(container.accent_color, ACCENT, `${lang}: the accent is not the theme gold`);
    const text = JSON.stringify(container);
    assert.match(text, new RegExp(`## ${S.mark}`), `${lang}: no header`);
    assert.match(text, /v1\.28\.0/, `${lang}: the footer has no version`);
  }
});

test('a choice panel is a container with rows, a select menu and buttons', () => {
  for (const lang of LANGS) {
    const spec = choicePanel({
      lang,
      title: 'Pick',
      intro: 'One row each.',
      rows: [row('First', 'one'), row('Second', 'two')],
      select: selectMenu('test:pick', 'Pick one', [
        { label: 'One', value: 'one' },
        { label: 'Two', value: 'two' },
      ]),
      buttons: [buttonRow(actionButton('test:go', 'Go'))],
    });
    const payload = json(buildPanelPayload(spec, 0, null));
    assert.equal(payload.components.length, 1, `${lang}: a choice panel is one container`);
    const container = payload.components[0];
    assert.equal(container.type, 17);
    assert.equal(container.accent_color, ACCENT);
    const types = container.components.map((entry) => entry.type);
    assert.ok(types.includes(10), `${lang}: no section with a row`);
    assert.ok(types.includes(1), `${lang}: no action row with the select and the buttons`);
    assert.match(JSON.stringify(container), /test:pick/, `${lang}: no string select`);
    assert.match(JSON.stringify(container), /test:go/, `${lang}: no button`);
    assert.match(JSON.stringify(container), /First/, `${lang}: the rows are missing`);
  }
});

test('the fallback is a clean embed with the same colour and the same buttons', () => {
  for (const lang of LANGS) {
    const spec = {
      lang,
      image: 'profile',
      pages: [page({ title: 'Fallback', intro: 'One line.', sections: [section('Rows', 'one\ntwo')] })],
      buttons: [buttonRow(actionButton('test:back', 'Back'))],
    };
    const plain = json(fallbackPayload(spec, 0));
    assert.equal(plain.flags, undefined, `${lang}: the fallback is not a component message`);
    assert.equal(plain.embeds.length, 1, `${lang}: the fallback has no embed`);
    assert.equal(plain.embeds[0].color, ACCENT, `${lang}: the fallback lost the gold`);
    assert.match(JSON.stringify(plain.embeds[0]), /Fallback/, `${lang}: the fallback lost the title`);
    assert.match(JSON.stringify(plain.embeds[0]), /v1\.28\.0/, `${lang}: the fallback lost the footer`);
    assert.match(JSON.stringify(plain.components), /test:back/, `${lang}: the fallback lost the button`);
    assert.equal(plain.files?.[0]?.name, PICTURES.profile.name, `${lang}: the fallback lost the picture`);
  }
});

test('the badge chips travel with the page and stay small', () => {
  const spec = {
    lang: 'en',
    image: 'profile',
    pages: [page({ title: 'Badges', gallery: ['badge1', 'badge2', 'badge3'], sections: [] })],
  };
  const payload = json(buildPanelPayload(spec, 0, null));
  const names = (payload.files ?? []).map((file) => file.name);
  assert.deepEqual(names, ['profile.png', 'badge1.png', 'badge2.png', 'badge3.png']);
  assert.match(JSON.stringify(payload.components), /attachment:\/\/badge3\.png/);
  for (const shape of ['ring', 'chevron', 'diamond']) {
    const png = renderBadge(64, shape);
    assert.ok(png.length < BADGE_MAX_BYTES, `${shape} is ${png.length} bytes, over the 40 KB widget limit`);
    assert.equal(png.subarray(1, 4).toString('ascii'), 'PNG');
  }
  // The three chips sit on disk, small enough for a widget.
  for (const file of Object.values(BADGE_FILES)) {
    const size = fs.statSync(file).size;
    assert.ok(size > 0 && size < BADGE_MAX_BYTES, `${file} is ${size} bytes`);
  }
});

// ------------------------------------------------------------- the support door

test('/support is the door: categories, an answer with back and close, a ticket', () => {
  for (const lang of LANGS) {
    const spec = supportSpec(lang);
    const payload = json(buildPanelPayload(spec, 0, null));
    const text = JSON.stringify(payload.components);
    // The six categories as one string select.
    const menu = payload.components[0].components.find((entry) => JSON.stringify(entry).includes('support:cat'));
    assert.ok(menu, `${lang}: no category menu`);
    assert.deepEqual(menu.components[0].options.map((option) => option.value), CATEGORIES);
    // The ticket is offered on the door.
    assert.match(text, /support:human/, `${lang}: no ticket button`);
    assert.match(text, new RegExp(t(lang, 'support.ticket').replace(/[.*+?^${}()|[\]\\]/g, '\\$&')), `${lang}: the ticket label is missing`);

    // The answer carries a back and a close button, both on the page registry.
    const ids = { door: 'doordoor', close: 'closeclo' };
    const flow = json(buildPanelPayload(flowSpec(lang, 'check', ids), 0, null));
    const answer = JSON.stringify(flow.components);
    assert.match(answer, /page:doordoor:0/, `${lang}: the answer has no back button`);
    assert.match(answer, /page:closeclo:0/, `${lang}: the answer has no close button`);
    const question = JSON.stringify(json(buildPanelPayload(questionSpec(lang, '4', ids), 0, null)).components);
    assert.match(question, /page:doordoor:0/, `${lang}: the question answer has no back button`);
    assert.equal(answerRow(lang), null, `${lang}: a row without ids must not be drawn`);

    // Closed is one short page with no buttons.
    const closed = json(buildPanelPayload(closedSpec(lang), 0, null));
    assert.equal(
      closed.components[0].components.some((entry) => entry.type === 1),
      false,
      `${lang}: the closed panel still has buttons`,
    );
    assert.match(JSON.stringify(closed.components), new RegExp(t(lang, 'support.closedLine', {}).slice(0, 20).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  }
});

test('/support is the one door, and /help is gone', () => {
  assert.ok(COMMAND_NAMES.includes('support'), '/support must exist');
  assert.ok(!COMMAND_NAMES.includes('help'), '/help must not be a command any more');
  const listed = SECTIONS.flatMap((entry) => entry.commands);
  assert.ok(listed.includes('support'), '/support is in a list');
  assert.ok(!listed.includes('help'), '/help is in no list');
  // Piece 41: the command list lives behind a button of the support panel.
  const text = JSON.stringify(json(buildPanelPayload(supportSpec('en'), 0, null)).components);
  assert.match(text, /support:cmds/, 'the support panel has no command list button');
  assert.equal(COMMAND_NAMES.length, 86);
});

// --------------------------------------------------------------- the badges

test('every badge comes from a real fact, and a missing fact gives no badge', () => {
  assert.deepEqual(BADGE_KEYS, ['early', 'firstSite', 'firstBuild', 'linked', 'booster', 'tenSites']);
  assert.deepEqual(earnedBadges({}), [], 'no fact means no badge');
  assert.deepEqual(earnedBadges(), []);

  const early = badgeRules({ joinedAt: 5 * 86_400_000, guildCreatedAt: 1 });
  assert.equal(early.early, true);
  assert.equal(early.firstSite, false);

  const late = badgeRules({ joinedAt: 30 * 86_400_000, guildCreatedAt: 1 });
  assert.equal(late.early, false, 'a member after the first week is not early');

  assert.equal(badgeRules({ sites: 1 }).firstSite, true);
  assert.equal(badgeRules({ sites: 0 }).firstSite, false);
  assert.equal(badgeRules({ builds: 1 }).firstBuild, true);
  assert.equal(badgeRules({ builds: 0 }).firstBuild, false);
  assert.equal(badgeRules({ linked: true }).linked, true);
  assert.equal(badgeRules({ boosting: true }).booster, true);
  assert.equal(badgeRules({ sites: 9 }).tenSites, false);
  assert.equal(badgeRules({ sites: 10 }).tenSites, true);

  // A negative or a broken number never invents a badge.
  assert.equal(badgeRules({ sites: -3 }).firstSite, false);
  assert.equal(badgeRules({ sites: 'many' }).firstSite, false);
  assert.equal(badgeRules({ joinedAt: null, guildCreatedAt: null }).early, false);

  assert.deepEqual(earnedBadges({ sites: 10, builds: 1, linked: true }), ['firstSite', 'firstBuild', 'linked', 'tenSites']);
});

test('the top three badges are the hardest, and each has a chip', () => {
  assert.deepEqual(topBadges(['firstSite', 'linked', 'early']), ['early', 'firstSite', 'linked']);
  assert.deepEqual(topBadges(BADGE_KEYS), ['tenSites', 'early', 'firstSite']);
  assert.equal(topBadges(BADGE_KEYS).length, 3);
  assert.deepEqual(topBadges([]), []);
  assert.deepEqual(badgePictures(['tenSites', 'early', 'firstSite']), ['badge1', 'badge2', 'badge3']);
  assert.deepEqual(badgePictures(['early']), ['badge1'], 'one badge, one chip');
  assert.equal(badgePictures(BADGE_KEYS).length, 3);
  assert.deepEqual(allBadges(['early'], { linked: 1 }), ['early', 'linked']);
  assert.deepEqual(allBadges([], {}), []);
  assert.equal(BADGE_ORDER.length, BADGE_KEYS.length);
});

test('the profile card shows the joined date, the account, the counts and the badges', () => {
  // Two days after the server opened: an early member.
  const joined = Date.now() - 3 * 86_400_000;
  const member = {
    id: '42',
    user: { id: '42', username: 'ada', displayAvatarURL: () => 'https://cdn.discordapp.com/embed/avatars/0.png' },
    joinedTimestamp: joined,
    premiumSince: null,
    permissions: { has: () => false },
    roles: { cache: new Map() },
  };
  const now = joined - 2 * 86_400_000;
  for (const lang of LANGS) {
    const spec = profileSpec(lang, {
      member,
      xp: 120,
      place: 2,
      total: 9,
      guildCreated: now,
      account: { name: 'Ada', sites: 11, builds: 3 },
      linked: true,
      stored: {},
    });
    assert.equal(spec.pages.length, 2);
    // ten sites, early member, first site: ring, chevron and diamond.
    assert.deepEqual(spec.pages[0].gallery, ['badge1', 'badge2', 'badge3']);
    const first = JSON.stringify(spec.pages[0]);
    assert.match(first, /Ada/, `${lang}: the linked account is missing`);
    assert.match(first, /11/, `${lang}: the site count is missing`);
    assert.match(first, /3/, `${lang}: the build count is missing`);
    const second = JSON.stringify(spec.pages[1]);
    for (const key of ['early', 'firstSite', 'firstBuild', 'linked', 'tenSites']) {
      assert.ok(second.includes(t(lang, `badges.${key}`)), `${lang}: badge ${key} is missing`);
    }
    assert.ok(!second.includes(t(lang, 'badges.booster')), `${lang}: the booster badge must not be invented`);
  }
});

test('a badge stays after a restart, because it lives in DATA_DIR', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'uplift-badges-'));
  const first = createStore({ dir });
  const earned = earnedBadges({ sites: 1, builds: 0, linked: false, joinedAt: null, guildCreatedAt: null });
  const { added } = first.awardBadges(GUILD, '42', earned);
  assert.equal(added, 1);
  assert.deepEqual(Object.keys(first.badgesOf(GUILD, '42')), ['firstSite']);
  // A second run reads the same file.
  const second = createStore({ dir });
  assert.deepEqual(Object.keys(second.badgesOf(GUILD, '42')), ['firstSite']);
  assert.equal(second.awardBadges(GUILD, '42', ['firstSite']).added, 0, 'a badge is not earned twice');
  fs.rmSync(dir, { recursive: true, force: true });
});

test('the badge section abreast the card still fits one phone screen', () => {
  const member = {
    id: '42',
    user: { id: '42', username: 'ada', displayAvatarURL: () => 'https://cdn.discordapp.com/embed/avatars/0.png' },
    joinedTimestamp: Date.now() - 86_400_000,
    permissions: { has: () => false },
    roles: { cache: new Map() },
  };
  for (const lang of LANGS) {
    const spec = profileSpec(lang, {
      member,
      xp: 900,
      place: 1,
      total: 40,
      guildCreated: Date.now() - 400 * 86_400_000,
      account: { name: 'Ada', sites: 12, builds: 4 },
      linked: true,
    });
    for (let index = 0; index < spec.pages.length; index += 1) {
      const text = spec.pages[index].sections.map((entry) => `${entry.label}${entry.value}`).join(' ');
      assert.ok(text.length <= 1100, `${lang}: page ${index + 1} is ${text.length} characters`);
    }
    assert.equal(MessageFlags.IsComponentsV2, 1 << 15);
  }
});

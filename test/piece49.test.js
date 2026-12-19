// Piece 49: /help for a stranger. Five buttons, one short page per job.
import test from 'node:test';
import assert from 'node:assert/strict';
import { MessageFlags } from 'discord.js';

import { ACCESS, payloads } from '../src/commands/definitions.js';
import {
  HELP_GROUPS,
  HELP_HOME_ID,
  HELP_MAP,
  HELP_PAGE_PREFIX,
  LINE_MAX,
  helpGaps,
  helpLine,
  helpView,
} from '../src/features/help-pages.js';
import { handlers } from '../src/commands/general.js';
import { handleButton } from '../src/features/interactions.js';

const LABELS = ['Upgrade a site', 'Build a site', 'My sites', 'Plan and pricing', 'Staff'];
const MARKS = /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2500}-\u{257F}]/gu;
const text = (payload) => JSON.stringify(payload);
const json = (payload) => JSON.parse(JSON.stringify(payload));

function buttonsOf(payload) {
  const container = json(payload.components[0]);
  return (container.components ?? []).filter((child) => child.type === 1).flatMap((row) => row.components ?? []);
}

test('/help opens with one short line and the five buttons with exact labels', async () => {
  const home = helpView('en', 'home');
  const container = json(home.components[0]);
  assert.equal(container.type, 17);
  assert.deepEqual(buttonsOf(home).map((button) => button.label), LABELS);
  assert.deepEqual(
    buttonsOf(home).map((button) => button.custom_id),
    HELP_GROUPS.map((group) => `${HELP_PAGE_PREFIX}${group.key}`),
  );
  assert.match(text(json(home)), /Uplift checks, builds and upgrades websites from Discord\./);
});

test('/help stays ephemeral and uses Components V2', async () => {
  let sent = null;
  const interaction = {
    member: {},
    reply: async (payload) => {
      sent = payload;
    },
  };
  await handlers.help(interaction, { lang: 'en' });
  assert.ok(sent, 'no reply');
  assert.equal((sent.flags & MessageFlags.Ephemeral) !== 0, true, 'not ephemeral');
  assert.equal((sent.flags & MessageFlags.IsComponentsV2) !== 0, true, 'not a container');
  assert.deepEqual(buttonsOf(sent).map((button) => button.label), LABELS);
});

test('each page lists its own commands and has a Back button to the five choices', () => {
  for (const group of HELP_GROUPS) {
    for (const lang of ['en', 'de']) {
      const payload = helpView(lang, group.key);
      const body = text(json(payload));
      assert.equal((body.match(/\*\*\/[a-z-]+\*\* — /g) ?? []).length, group.commands.length, `${group.key}: command count`);
      for (const name of group.commands) {
        assert.ok(body.includes(`**/${name}** — `), `${group.key} ${lang}: /${name} is missing`);
      }
      const buttons = buttonsOf(payload);
      assert.equal(buttons.length, 1, `${group.key}: button count`);
      assert.equal(buttons[0].custom_id, HELP_HOME_ID, `${group.key}: no Back id`);
      assert.equal(buttons[0].label, lang === 'de' ? 'Zurück' : 'Back', `${group.key}: Back label`);
    }
  }
});

test('a choice opens its page and Back returns to the first page', async () => {
  const store = { language: () => 'en', languageFor: () => 'en' };
  const click = async (customId) => {
    let updated = null;
    const interaction = {
      customId,
      guildId: 'g1',
      user: { id: 'u1' },
      isButton: () => true,
      update: async (payload) => {
        updated = payload;
      },
    };
    const handled = await handleButton(interaction, { store });
    assert.equal(handled, true, customId);
    return updated;
  };
  const opened = await click(`${HELP_PAGE_PREFIX}build`);
  assert.match(text(json(opened)), /\*\*\/build\*\* — /);
  assert.equal(buttonsOf(opened)[0].custom_id, HELP_HOME_ID);
  const back = await click(HELP_HOME_ID);
  assert.deepEqual(buttonsOf(back).map((button) => button.label), LABELS);
  assert.equal(text(json(back)), text(json(helpView('en', 'home'))));
});

test('the help map covers every registered command, and every member command has a page', () => {
  assert.deepEqual(helpGaps(), []);
  const names = [...payloads.keys()];
  const listed = HELP_GROUPS.flatMap((group) => group.commands);
  assert.equal(listed.length, names.length, 'a command sits on two pages or none');
  assert.equal(new Set(listed).size, listed.length, 'a command is on two pages');
  for (const name of names) {
    assert.ok(HELP_MAP[name], `/${name} is missing from the help map`);
    const group = HELP_GROUPS.find((entry) => entry.key === HELP_MAP[name].group);
    assert.ok(group, `/${name} has no page`);
    assert.ok(group.commands.includes(name), `/${name} is not on its page`);
    const level = ACCESS.get(name)?.level ?? 'everyone';
    if (level === 'everyone') assert.notEqual(HELP_MAP[name].group, 'staff', `/${name} sits under Staff`);
  }
  assert.ok(helpGaps([...names, 'ghost']).some((gap) => gap.includes('/ghost')), 'a missing command is not found');
});

test('every help line is one short line', () => {
  for (const group of HELP_GROUPS) {
    for (const name of group.commands) {
      for (const lang of ['en', 'de']) {
        const line = helpLine(name, lang);
        assert.ok(line.length > 0 && line.length <= LINE_MAX, `/${name} ${lang}: ${line.length} characters`);
        assert.equal(/[\r\n]/.test(line), false, `/${name} ${lang}: more than one line`);
      }
    }
  }
});

test('every help page keeps the gold accent and clean marks', () => {
  const views = [helpView('en', 'home'), helpView('de', 'home')];
  for (const group of HELP_GROUPS) views.push(helpView('en', group.key), helpView('de', group.key));
  for (const view of views) {
    const container = json(view.components[0]);
    assert.equal(container.type, 17);
    assert.equal(container.accent_color, 15128248);
    const body = text(view);
    const found = [...new Set(body.match(MARKS) ?? [])].filter((mark) => mark !== '\u2571');
    assert.deepEqual(found, [], `forbidden marks: ${found.join(' ')}`);
    assert.equal(/[\u{1F6D0}\u{262F}\u{271D}\u{2625}\u{2626}]/u.test(body), false);
  }
});

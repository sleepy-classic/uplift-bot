// Piece 49/50: /help for a stranger. Five buttons, seven lines per page.
import test from 'node:test';
import assert from 'node:assert/strict';
import { MessageFlags } from 'discord.js';

import { ACCESS, payloads } from '../src/commands/definitions.js';
import {
  HELP_GROUPS,
  HELP_HOME_ID,
  HELP_MAP,
  HELP_PAGE_PREFIX,
  HELP_PAGE_SIZE,
  LINE_MAX,
  helpGaps,
  helpLine,
  helpPagesOf,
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

function commandsOn(payload) {
  const body = text(json(payload));
  return [...body.matchAll(/\*\*\/([a-z-]+)\*\* — /g)].map((match) => match[1]);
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

test('no page has more than seven commands, and the first page names the job', () => {
  for (const group of HELP_GROUPS) {
    const pages = helpPagesOf(group.key);
    assert.ok(pages.length >= 1, `${group.key}: no pages`);
    for (let index = 0; index < pages.length; index += 1) {
      assert.ok(pages[index].length >= 1 && pages[index].length <= HELP_PAGE_SIZE, `${group.key} page ${index + 1}: lines`);
      for (const lang of ['en', 'de']) {
        const commands = commandsOn(helpView(lang, group.key, index));
        assert.deepEqual(commands, pages[index], `${group.key} page ${index + 1} ${lang}: lines`);
        assert.ok(commands.length <= HELP_PAGE_SIZE, `${group.key} page ${index + 1}: more than seven lines`);
      }
    }
    const first = text(json(helpView('en', group.key, 0)));
    assert.ok(first.includes(group.intros.en.replace(/'/g, "'")), `${group.key}: no intro line`);
  }
});

test('More opens the next seven and Back returns to the page before it', async () => {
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
  const first = await click(`${HELP_PAGE_PREFIX}staff`);
  assert.equal(text(json(first)), text(json(helpView('en', 'staff', 0))));
  const staffPages = helpPagesOf('staff');
  assert.ok(staffPages.length >= 3, 'the staff group needs more than two pages');
  for (let index = 0; index < staffPages.length; index += 1) {
    const buttons = buttonsOf(helpView('en', 'staff', index));
    const back = buttons.find((button) => button.label === 'Back');
    assert.ok(back, `staff page ${index + 1}: no Back`);
    assert.equal(back.custom_id, index === 0 ? HELP_HOME_ID : `${HELP_PAGE_PREFIX}staff:${index - 1}`);
    const more = buttons.find((button) => button.label === 'More');
    if (index < staffPages.length - 1) {
      assert.ok(more, `staff page ${index + 1}: no More`);
      assert.equal(more.custom_id, `${HELP_PAGE_PREFIX}staff:${index + 1}`);
    } else {
      assert.equal(more, undefined, `staff page ${index + 1}: More on the last page`);
    }
  }
  const more = buttonsOf(first).find((button) => button.label === 'More');
  const second = await click(more.custom_id);
  assert.equal(text(json(second)), text(json(helpView('en', 'staff', 1))));
  const back = buttonsOf(second).find((button) => button.label === 'Back');
  const again = await click(back.custom_id);
  assert.equal(text(json(again)), text(json(helpView('en', 'staff', 0))));
  const home = await click(HELP_HOME_ID);
  assert.deepEqual(buttonsOf(home).map((button) => button.label), LABELS);
});

test('every registered command is reachable in at most two taps from /help', () => {
  const home = helpView('en', 'home');
  const reached = new Map();
  const visit = (payload, taps, via) => {
    for (const name of commandsOn(payload)) {
      if (!reached.has(name)) reached.set(name, { taps, via });
    }
  };
  visit(home, 0, 'home');
  for (const button of buttonsOf(home)) {
    const groupKey = String(button.custom_id).slice(HELP_PAGE_PREFIX.length);
    const page = helpView('en', groupKey, 0);
    visit(page, 1, button.label);
    assert.deepEqual(commandsOn(page), helpPagesOf(groupKey)[0], `${groupKey}: first page`);
    for (const next of buttonsOf(page)) {
      const id = String(next.custom_id);
      if (!id.startsWith(HELP_PAGE_PREFIX)) continue;
      const [key, rawPage] = id.slice(HELP_PAGE_PREFIX.length).split(':');
      const target = helpView('en', key, Number(rawPage) || 0);
      visit(target, 2, `${button.label} > ${next.label}`);
    }
  }
  for (const name of payloads.keys()) {
    const hit = reached.get(name);
    assert.ok(hit, `/${name} is not reachable within two taps`);
    assert.ok(hit.taps <= 2, `/${name} needs ${hit.taps} taps`);
  }
  assert.equal(reached.size, payloads.size, 'not every command was found');
});

test('the help map covers every registered command, and each group starts with the first job', () => {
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
  const firstOf = (key) => HELP_GROUPS.find((group) => group.key === key).commands[0];
  assert.equal(firstOf('upgrade'), 'upgrade');
  assert.equal(firstOf('build'), 'build');
  assert.equal(firstOf('sites'), 'my-sites');
  assert.ok(['price', 'plan'].includes(firstOf('plan')), 'the plan group starts with the plan or the price');
  const moderation = ['kick', 'ban', 'timeout', 'warn', 'clean', 'slowmode', 'lock', 'unlock'];
  assert.deepEqual(HELP_GROUPS.find((group) => group.key === 'staff').commands.slice(0, moderation.length), moderation);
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
  for (const group of HELP_GROUPS) {
    const count = helpPagesOf(group.key).length;
    for (let index = 0; index < count; index += 1) {
      views.push(helpView('en', group.key, index), helpView('de', group.key, index));
    }
  }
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

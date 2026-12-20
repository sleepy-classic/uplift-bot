// /help rebuilt: one private card, five start commands, six categories and
// a select menu that swaps the same message. Every line comes from the real
// command registry.
import test from 'node:test';
import assert from 'node:assert/strict';
import { MessageFlags } from 'discord.js';

import { payloads } from '../src/commands/definitions.js';
import { handlers } from '../src/commands/general.js';
import { createStore } from '../src/store.js';
import { handleUiInteraction } from '../src/features/ui-router.js';
import { VERSION } from '../src/ui/theme.js';
import {
  HELP_CATEGORY_KEYS,
  HELP_FEATURED,
  HELP_LINE_MAX,
  HELP_SELECT_ID,
  categoryCommands,
  featuredCommands,
  helpGaps,
  helpLine,
  helpView,
} from '../src/features/help-pages.js';

const LANGS = ['en', 'de'];
const MARKS = /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2500}-\u{257F}]/gu;
const json = (payload) => JSON.parse(JSON.stringify(payload));
const text = (payload) => JSON.stringify(json(payload));

function commandsOn(payload) {
  return [...text(payload).matchAll(/\*\*\/([a-z-]+)\*\* — /g)].map((match) => match[1]);
}

function menuOf(payload) {
  const container = json(payload.components[0]);
  const rows = (container.components ?? []).filter((child) => child.type === 1);
  return rows.flatMap((row) => row.components ?? []).find((child) => child.type === 3) ?? null;
}

function allKeys(value, out = []) {
  if (Array.isArray(value)) {
    for (const item of value) allKeys(item, out);
  } else if (value && typeof value === 'object') {
    for (const [key, child] of Object.entries(value)) {
      out.push(key);
      allKeys(child, out);
    }
  }
  return out;
}

test('/help front page lists exactly five start commands, the version and the guild language', () => {
  assert.equal(HELP_FEATURED.length, 5);
  assert.deepEqual(featuredCommands(), HELP_FEATURED);
  for (const lang of LANGS) {
    const view = helpView(lang, 'home', { guildLang: 'de' });
    const commands = commandsOn(view);
    assert.equal(commands.length, 5, `${lang}: five start commands`);
    assert.deepEqual(commands, HELP_FEATURED, `${lang}: start commands`);
    for (const name of commands) assert.ok(payloads.has(name), `/${name} is not a registered command`);
    const body = text(view);
    assert.ok(body.includes(`v${VERSION}`), `${lang}: no version`);
    assert.ok(body.includes('Deutsch'), `${lang}: no guild language`);
  }
  const english = text(helpView('en', 'home', { guildLang: 'en' }));
  assert.ok(english.includes('English'), 'no English guild language');
});

test('the select menu has six categories and a back to start option', () => {
  for (const lang of LANGS) {
    for (const category of ['home', ...HELP_CATEGORY_KEYS]) {
      const menu = menuOf(helpView(lang, category));
      assert.ok(menu, `${lang}/${category}: no select menu`);
      assert.equal(menu.custom_id, HELP_SELECT_ID);
      assert.deepEqual(
        menu.options.map((option) => option.value),
        [...HELP_CATEGORY_KEYS, 'home'],
        `${lang}/${category}: category options`,
      );
      const back = menu.options.at(-1);
      assert.equal(back.value, 'home');
      assert.equal(back.label, lang === 'en' ? 'Back to start' : 'Zurück zum Start');
    }
  }
});

test('all six categories list only real commands and cover every command once', () => {
  assert.deepEqual(HELP_CATEGORY_KEYS, ['build', 'sites', 'account', 'billing', 'admin', 'more']);
  assert.deepEqual(helpGaps(), []);
  const seen = new Map();
  for (const key of HELP_CATEGORY_KEYS) {
    const listed = categoryCommands(key);
    assert.ok(listed.length > 0, `${key}: empty category`);
    assert.equal(new Set(listed).size, listed.length, `${key}: repeated command`);
    for (const name of listed) {
      assert.ok(payloads.has(name), `${key}: /${name} is not in the real command list`);
      seen.set(name, (seen.get(name) ?? 0) + 1);
    }
    for (const lang of LANGS) {
      const view = helpView(lang, key, { guildLang: lang });
      const commands = commandsOn(view);
      assert.deepEqual(commands, listed, `${key} ${lang}: listed commands`);
      const body = text(view);
      for (const name of listed) {
        assert.ok(body.includes(`**/${name}** — ${helpLine(name, lang)}`), `${key} ${lang}: /${name} line missing`);
      }
    }
  }
  for (const name of payloads.keys()) {
    assert.equal(seen.get(name), 1, `/${name} must sit in exactly one category`);
  }
  assert.equal(seen.size, payloads.size, 'not every registered command was found');
});

test('the select menu swaps the same message and never sends a new one', async () => {
  const store = createStore({ memory: true });
  const updated = [];
  let replies = 0;
  const interaction = {
    guildId: 'g1',
    user: { id: 'u1' },
    customId: HELP_SELECT_ID,
    isButton: () => false,
    isStringSelectMenu: () => true,
    values: ['admin'],
    update: async (payload) => {
      updated.push(payload);
      return payload;
    },
    reply: async () => {
      replies += 1;
    },
  };
  assert.equal(await handleUiInteraction(interaction, { store }), true);
  assert.equal(updated.length, 1, 'one edit in place');
  assert.equal(replies, 0, 'no new message');
  assert.equal(text(updated[0]), text(helpView('en', 'admin', { guildLang: 'en' })));

  interaction.values = ['home'];
  assert.equal(await handleUiInteraction(interaction, { store }), true);
  assert.equal(updated.length, 2, 'back to start edits the same message');
  assert.equal(replies, 0, 'still no new message');
  assert.equal(text(updated[1]), text(helpView('en', 'home', { guildLang: 'en' })));
});

test('no help page carries inline fields or an embed', () => {
  for (const lang of LANGS) {
    for (const category of ['home', ...HELP_CATEGORY_KEYS]) {
      const view = json(helpView(lang, category, { guildLang: lang }));
      const keys = allKeys(view);
      assert.equal(keys.includes('fields'), false, `${lang}/${category}: inline fields`);
      assert.equal(keys.includes('inline'), false, `${lang}/${category}: inline flag`);
      assert.equal(view.embeds, undefined, `${lang}/${category}: an embed instead of one card`);
      assert.equal(view.components.length, 1, `${lang}/${category}: one message part`);
      const container = view.components[0];
      assert.equal(container.type, 17, `${lang}/${category}: not a container`);
      assert.equal(container.accent_color, 15128248, `${lang}/${category}: not gold`);
    }
  }
});

test('/help is private, gold and clean, in both languages', async () => {
  for (const lang of LANGS) {
    const store = createStore({ memory: true });
    store.setLanguage('g1', lang);
    const sent = [];
    const interaction = {
      guildId: 'g1',
      user: { id: 'u1' },
      reply: async (payload) => {
        sent.push(payload);
        return payload;
      },
    };
    await handlers.help(interaction, { lang, store });
    const payload = sent[0];
    assert.equal(payload.flags, MessageFlags.Ephemeral | MessageFlags.IsComponentsV2, `${lang}: private container`);
    assert.equal(payload.embeds, undefined, `${lang}: a container has no embed`);
    assert.ok(text(payload).includes(`Uplift · v${VERSION}`), `${lang}: no footer`);
    const view = helpView(lang, 'home', { guildLang: lang });
    assert.equal(text(payload.components), text(view.components), `${lang}: the reply differs from the help view`);
    assert.equal(text(payload.files), text(view.files), `${lang}: the pictures differ`);
    const keys = allKeys(json(payload));
    assert.equal(keys.includes('fields'), false, `${lang}: inline fields`);
    const marks = [...new Set(text(payload).match(MARKS) ?? [])].filter((mark) => mark !== '\u2571');
    assert.deepEqual(marks, [], `${lang}: forbidden marks ${marks.join(' ')}`);
    const emoji = /[\u{1F6D0}\u{262F}\u{271D}\u{2625}\u{2626}]/u;
    assert.equal(emoji.test(text(payload)), false, `${lang}: emoji found`);
  }
});

test('every help line is one short line in both languages', () => {
  for (const name of payloads.keys()) {
    for (const lang of LANGS) {
      const line = helpLine(name, lang);
      assert.ok(line.length > 0 && line.length <= HELP_LINE_MAX, `/${name} ${lang}: ${line.length} characters`);
      assert.equal(/[\r\n]/.test(line), false, `/${name} ${lang}: more than one line`);
    }
  }
});

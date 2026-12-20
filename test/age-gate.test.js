// The 16+ confirmation gate before the first /build or /upgrade in a guild.
// A plain button confirmation with a date, once per member and guild. Saying no
// stores nothing. One admin setting turns it off (default on). /mydata lists
// the confirmation and deletion removes it. No birth date is asked or stored.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ButtonStyle, MessageFlags } from 'discord.js';
import { buildPanelPayload } from '../src/ui/panel.js';

import { createStore } from '../src/store.js';
import { flattenKeys, strings } from '../src/i18n.js';
import { ACCENT } from '../src/ui/theme.js';
import { AGE_CONFIRM_ID, AGE_DECLINE_ID, ageGateSpec, needsAgeGate } from '../src/features/age-gate.js';
import { getState, handleFlow, startFlow } from '../src/features/flow.js';
import { deleteMemberData, formatMemberData, listPayload, showMyData } from '../src/features/my-data.js';
import { handlers as buildHandlers } from '../src/commands/build.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const GUILD = '1580588452624212041';
const OTHER_GUILD = '1580588452624212042';
const USER = '111111111111111111';
const OWNER = '222222222222222222';
const EMOJI = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
const E = MessageFlags.Ephemeral;
const T = Date.UTC(2026, 11, 20, 10, 0, 0);

function plain(value) {
  if (Array.isArray(value)) return value.map(plain);
  if (value && typeof value.toJSON === 'function') return plain(value.toJSON());
  if (value && typeof value === 'object') {
    const out = {};
    for (const [key, item] of Object.entries(value)) out[key] = plain(item);
    return out;
  }
  return value;
}

function textOf(payload) {
  return JSON.stringify(plain(payload));
}

function buttonsOf(payload) {
  const found = [];
  const walk = (value) => {
    if (Array.isArray(value)) return value.forEach(walk);
    if (!value || typeof value !== 'object') return;
    if (value.custom_id) found.push(value);
    for (const item of Object.values(value)) walk(item);
  };
  walk(plain(payload));
  return found;
}

function fakeInteraction({
  customId = '',
  commandName = '',
  userId = USER,
  guildId = GUILD,
  admin = false,
  kind = '',
  option = null,
} = {}) {
  const sent = [];
  const modals = [];
  const it = {
    customId,
    commandName,
    guildId,
    guild: { id: guildId, ownerId: OWNER },
    user: { id: userId, username: 'ada' },
    member: { id: userId, permissions: { has: () => admin }, roles: { cache: new Map() } },
    deferred: false,
    replied: false,
    isButton: () => kind === 'button',
    isStringSelectMenu: () => false,
    isModalSubmit: () => false,
    options: { getString: () => option },
    async reply(payload) {
      it.replied = true;
      sent.push(payload);
      return payload;
    },
    async editReply(payload) {
      sent.push(payload);
      return payload;
    },
    async followUp(payload) {
      sent.push(payload);
      return payload;
    },
    async update(payload) {
      sent.push(payload);
      return payload;
    },
    async deferReply() {
      it.deferred = true;
    },
    async deferUpdate() {
      it.deferred = true;
    },
    async showModal(modal) {
      modals.push(modal);
      return modal;
    },
  };
  return { it, sent, modals };
}

async function gateFor(store, commandName, options = {}) {
  const fake = fakeInteraction({ commandName, ...options });
  const handled = await startFlow(fake.it, { lang: options.lang ?? 'en', store });
  assert.equal(handled, true, `/${commandName} was not handled`);
  return fake;
}

test('the gate appears before the first build and before the first upgrade, not after', async () => {
  for (const commandName of ['build', 'upgrade']) {
    const store = createStore({ memory: true });
    const fake = await gateFor(store, commandName);
    assert.equal(fake.sent.length, 1, 'the gate must be the first reply');
    const payload = fake.sent[0];
    const body = textOf(payload);
    assert.ok(body.includes(strings.en.ageGate.intro), 'the one sentence is missing');
    assert.ok(body.includes('/mydata'), 'the /mydata hint is missing');
    assert.ok(body.includes('/privacy'), 'the privacy page hint is missing');
    assert.ok(body.includes('user id') && body.includes('brief') && body.includes('site address'), 'stored data line');
    assert.equal(getState(fake.it)?.flow, 'age-gate', 'the command did not wait at the gate');
    assert.ok((payload.flags & E) !== 0, 'the gate must be private');
    assert.equal(plain(payload.components)[0].accent_color, ACCENT, 'the gate must be the gold card');
    assert.doesNotMatch(body, EMOJI, 'the gate has an emoji');
    const buttons = buttonsOf(payload);
    assert.equal(buttons.length, 2, 'the gate needs two buttons');
    assert.equal(buttons.filter((button) => button.style === ButtonStyle.Primary).length, 1, 'one Primary button');
    assert.equal(buttons.find((button) => button.custom_id === AGE_CONFIRM_ID)?.label, 'I am 16 or older');
    assert.equal(buttons.find((button) => button.custom_id === AGE_CONFIRM_ID)?.style, ButtonStyle.Primary);
    assert.equal(buttons.find((button) => button.custom_id === AGE_DECLINE_ID)?.label, 'No');
    assert.equal(buttons.find((button) => button.custom_id === AGE_DECLINE_ID)?.style, ButtonStyle.Secondary);
  }
});

test('confirming once records the date and carries on; the next build in that guild skips the gate', async () => {
  const store = createStore({ memory: true });
  await gateFor(store, 'build');
  assert.equal(needsAgeGate(store, GUILD, USER), true);

  const confirm = fakeInteraction({ customId: AGE_CONFIRM_ID, kind: 'button' });
  await handleFlow(confirm.it, { store });
  const record = store.ageConfirmation(GUILD, USER);
  assert.ok(record?.at > 0, 'no date stored');
  assert.equal(record.method, 'button');
  assert.equal(getState(confirm.it)?.flow, 'build', 'the build flow must carry on after confirm');
  assert.equal(getState(confirm.it)?.step, 1);
  assert.ok(textOf(confirm.sent[0]).includes(strings.en.build.styleTitle), 'build step 1 must show after confirm');
  assert.equal(needsAgeGate(store, GUILD, USER), false);

  // Same member, same guild: no gate again.
  const again = await gateFor(store, 'build');
  assert.equal(getState(again.it)?.flow, 'build');
  assert.ok(!textOf(again.sent[0]).includes(strings.en.ageGate.intro), 'the gate came back');
  assert.equal(store.ageConfirmation(GUILD, USER).at, record.at, 'the first date must not change');

  // Same member, another guild: the gate comes once per guild.
  const other = await gateFor(store, 'upgrade', { guildId: OTHER_GUILD });
  assert.equal(getState(other.it)?.flow, 'age-gate');
  assert.ok(textOf(other.sent[0]).includes(strings.en.ageGate.intro));
  assert.equal(store.ageConfirmation(OTHER_GUILD, USER), null);

  // Upgrade in the confirmed guild also skips the gate.
  const upgrade = await gateFor(store, 'upgrade');
  assert.equal(getState(upgrade.it)?.flow, 'upgrade');
});

test('No keeps the other commands working, stores no refusal, and the gate comes back', async () => {
  const store = createStore({ memory: true });
  await gateFor(store, 'build');

  const no = fakeInteraction({ customId: AGE_DECLINE_ID, kind: 'button' });
  await handleFlow(no.it, { store });
  assert.equal(no.sent.length, 1);
  const body = textOf(no.sent[0]);
  assert.match(body, /other commands/i);
  assert.equal(no.sent[0].content, strings.en.ageGate.declined, 'No must reply with the plain sentence');
  assert.ok(!('embeds' in no.sent[0]) && !('components' in no.sent[0]), 'No must be one plain sentence');
  assert.equal(store.ageConfirmation(GUILD, USER), null, 'No must not store a confirmation');
  assert.deepEqual(store.guild(GUILD).ageConfirmations, {}, 'No must not store a refusal block');
  assert.deepEqual(store.guild(GUILD).members, {}, 'No must not store a member record');

  // Other commands still work.
  const link = await gateFor(store, 'link');
  assert.ok(!textOf(link.sent[0]).includes(strings.en.ageGate.intro), 'another command was gated');
  assert.equal(getState(link.it)?.flow, 'link');

  // Asking to build again shows the gate again.
  const again = await gateFor(store, 'build');
  assert.equal(getState(again.it)?.flow, 'age-gate');
  assert.ok(textOf(again.sent[0]).includes(strings.en.ageGate.intro));
});

test('the admin setting is on by default, skips the gate when off, and back on gates again', async () => {
  const store = createStore({ memory: true });
  assert.equal(store.ageGateEnabled(GUILD), true, 'the default must be on');
  assert.equal(strings.en.ageGate.settingLabel, 'Ask for 16+ confirmation before a member builds or upgrades');

  // Non-admin cannot turn it off.
  const denied = fakeInteraction({ admin: false, option: 'off' });
  await buildHandlers['age-gate'](denied.it, { lang: 'en', store });
  assert.equal(store.ageGateEnabled(GUILD), true, 'a member changed the setting');
  assert.ok(textOf(denied.sent[0]).includes(strings.en.ageGate.cannotChange));

  // Admin turns it off with one setting.
  const off = fakeInteraction({ admin: true, option: 'off' });
  await buildHandlers['age-gate'](off.it, { lang: 'en', store });
  assert.equal(store.ageGateEnabled(GUILD), false);
  assert.ok(textOf(off.sent[0]).includes(strings.en.ageGate.settingOff));

  for (const commandName of ['build', 'upgrade']) {
    const direct = await gateFor(store, commandName);
    assert.equal(getState(direct.it)?.flow, commandName, 'the gate was shown while off');
    assert.ok(!textOf(direct.sent[0]).includes(strings.en.ageGate.intro));
  }
  assert.equal(store.ageConfirmation(GUILD, USER), null, 'no confirmation when the gate is off');

  // Admin turns it back on.
  const on = fakeInteraction({ admin: true, option: 'on' });
  await buildHandlers['age-gate'](on.it, { lang: 'en', store });
  assert.equal(store.ageGateEnabled(GUILD), true);
  const gated = await gateFor(store, 'build');
  assert.equal(getState(gated.it)?.flow, 'age-gate');

  // A check without a state changes nothing.
  const check = fakeInteraction({ admin: true, option: null });
  await buildHandlers['age-gate'](check.it, { lang: 'en', store });
  assert.equal(store.ageGateEnabled(GUILD), true);
  assert.ok(textOf(check.sent[0]).includes(strings.en.ageGate.settingOn));
});

test('/mydata lists the age confirmation with the date and deletion removes it', async () => {
  const store = createStore({ memory: true });
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'uplift-age-'));
  try {
    store.touchMember(GUILD, USER, { displayName: 'Ada', at: T });
    store.confirmAge(GUILD, USER, { at: T });

    const items = [{ key: 'ageConfirmation', data: store.ageConfirmation(GUILD, USER) }];
    for (const lang of ['en', 'de']) {
      const formatted = formatMemberData(lang, items);
      assert.equal(formatted[0].title, strings[lang].mydata.items.ageConfirmation.title);
      assert.ok(formatted[0].value.includes(strings[lang].mydata.ageButton), `${lang}: button line missing`);
      assert.ok(formatted[0].value.includes('2026-12-20 10:00'), `${lang}: date missing`);
      const payload = listPayload(lang, items);
      const body = textOf(payload);
      assert.equal(payload.flags, E, `${lang}: not private`);
      assert.ok(body.includes(strings[lang].mydata.items.ageConfirmation.title), `${lang}: list title missing`);
      assert.ok(body.includes('2026-12-20 10:00'), `${lang}: list date missing`);
      assert.doesNotMatch(body, EMOJI, `${lang}: emoji in the list`);
    }

    const shown = fakeInteraction();
    await showMyData(shown.it, { lang: 'en', store, dir });
    assert.ok(textOf(shown.sent[0]).includes('Age confirmation'));

    const result = deleteMemberData({ store, guildId: GUILD, userId: USER, dir });
    assert.ok(result.items.some((item) => item.key === 'ageConfirmation'), 'confirmation was not listed for deletion');
    assert.equal(store.ageConfirmation(GUILD, USER), null, 'deletion did not remove the confirmation');
    assert.equal(store.guild(GUILD).ageConfirmations[USER], undefined);
    assert.equal(store.ageGateEnabled(GUILD), true, 'member deletion must not change the guild setting');
    assert.equal(store.guild(GUILD).members[USER], undefined);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('no birth date is asked or stored anywhere', async () => {
  const store = createStore({ memory: true });
  const fake = await gateFor(store, 'build');
  assert.equal(fake.modals.length, 0, 'the gate must not open a form');

  const confirm = fakeInteraction({ customId: AGE_CONFIRM_ID, kind: 'button' });
  await handleFlow(confirm.it, { store });
  const record = store.ageConfirmation(GUILD, USER);
  assert.deepEqual(Object.keys(record).sort(), ['at', 'method'], 'the record must hold only the date and the way');
  assert.equal(typeof record.at, 'number');
  assert.equal(record.method, 'button');

  const saved = JSON.stringify(store.data);
  assert.doesNotMatch(saved, /birth|geburt|dob|born/i, 'a birth date field reached the store');
  assert.ok(!('birth' in record));

  // No source file defines a birth date field.
  const files = fs
    .readdirSync(path.join(ROOT, 'src'), { recursive: true })
    .filter((file) => String(file).endsWith('.js'));
  for (const file of files) {
    const source = fs.readFileSync(path.join(ROOT, 'src', String(file)), 'utf8');
    assert.doesNotMatch(source, /\b(birthDate|birth_date|dateOfBirth|date_of_birth|birthday|dob)\b/i, `${file}: birth date field`);
  }

  // The gate text says plainly that it is a confirmation, not a check.
  assert.match(strings.en.ageGate.storesLine, /I do not ask for or check your birth date/);
  assert.match(strings.de.ageGate.storesLine, /Ich frage nicht nach deinem Geburtsdatum und prüfe es nicht/);
});

test('both languages carry the whole gate, the admin setting and the /mydata entry', () => {
  assert.deepEqual(flattenKeys(strings.en.ageGate), flattenKeys(strings.de.ageGate));
  assert.deepEqual(flattenKeys(strings.en.mydata), flattenKeys(strings.de.mydata));

  assert.equal(strings.en.ageGate.intro, 'You need to be 16 or older to build sites with Uplift here.');
  assert.equal(strings.de.ageGate.intro, 'Du musst mindestens 16 Jahre alt sein, um hier mit Uplift Websites zu bauen.');
  assert.equal(strings.en.ageGate.confirm, 'I am 16 or older');
  assert.equal(strings.de.ageGate.confirm, 'Ich bin 16 oder älter');
  assert.equal(strings.en.ageGate.decline, 'No');
  assert.equal(strings.de.ageGate.decline, 'Nein');

  for (const lang of ['en', 'de']) {
    const spec = ageGateSpec(lang, { siteUrl: 'https://example.test' });
    const payload = buildPanelPayload(spec, 0, null);
    const body = textOf(payload);
    assert.ok(body.includes(strings[lang].ageGate.intro), `${lang}: intro missing`);
    assert.ok(body.includes('/mydata'), `${lang}: /mydata missing`);
    assert.ok(body.includes('https://example.test/privacy'), `${lang}: privacy URL missing`);
    assert.ok(body.includes(strings[lang].ageGate.confirm), `${lang}: confirm label missing`);
    assert.ok(body.includes(strings[lang].ageGate.decline), `${lang}: decline label missing`);
    assert.ok(body.includes(strings[lang].ageGate.storesLabel), `${lang}: stores label missing`);
    assert.ok(body.includes(strings[lang].ageGate.moreLabel), `${lang}: more label missing`);
    assert.doesNotMatch(body, EMOJI, `${lang}: emoji in the gate`);
    assert.equal(plain(payload.components)[0].accent_color, ACCENT, `${lang}: not the gold card`);
    const buttons = buttonsOf(payload);
    assert.equal(buttons.length, 2, `${lang}: button count`);
    assert.equal(buttons.filter((button) => button.style === ButtonStyle.Primary).length, 1, `${lang}: Primary count`);
    assert.equal(buttons.find((button) => button.custom_id === AGE_CONFIRM_ID)?.label, strings[lang].ageGate.confirm);
    assert.equal(buttons.find((button) => button.custom_id === AGE_DECLINE_ID)?.label, strings[lang].ageGate.decline);
  }
});

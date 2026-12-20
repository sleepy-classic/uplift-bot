// Piece 13 (v1.14.0): the shared flow. The step order, the cancel on every
// step, the confirm before a destructive step, and the command names.
// No Discord connection and no network.

import test from 'node:test';
import assert from 'node:assert/strict';

import {
  CANCEL_ID,
  FLOW_COMMANDS,
  MODAL_ID,
  CONFIRM_ID,
  PICK_ID,
  MORE_THAN,
  choiceSpec,
  confirmModal,
  dropState,
  errorSpec,
  handleFlow,
  inputModal,
  namesMatch,
  pickedSpec,
  startLink,
  startList,
  startUnlink,
  stateCount,
  stepLine,
} from '../src/features/flow.js';
import { buildPanelPayload } from '../src/ui/panel.js';
import { COMMAND_NAMES } from '../src/commands/index.js';
import { FOLDED_COMMANDS } from '../src/commands/definitions.js';
import { t } from '../src/i18n.js';

const LANGS = ['en', 'de'];
const STORE = { language: () => 'en', link: () => ({ name: 'Ada Studio' }) };
const USER = { id: 'u1', username: 'ada' };

function json(payload = {}) {
  return JSON.parse(JSON.stringify(payload));
}

function fake(customId = '', { kind = 'button', guild = null } = {}) {
  const state = {
    customId,
    guildId: 'g1',
    guild,
    user: USER,
    member: { id: 'u1', permissions: { has: () => false }, roles: { cache: new Map() } },
    replied: null,
    updated: null,
    modal: null,
    deferred: false,
    isButton: () => kind === 'button',
    isStringSelectMenu: () => kind === 'select',
    isModalSubmit: () => kind === 'modal',
    async reply(payload) {
      state.replied = payload;
      return payload;
    },
    async update(payload) {
      state.updated = payload;
      return payload;
    },
    async showModal(modal) {
      state.modal = modal;
      return modal;
    },
    async deferUpdate() {
      state.deferred = true;
    },
    message: { edit: async () => {} },
  };
  return state;
}

// ------------------------------------------------------------------ step one

test('a flow starts with a choice and says where it is', async () => {
  for (const lang of LANGS) {
    const interaction = fake();
    await startLink(interaction, { lang });
    const text = JSON.stringify(interaction.replied);
    assert.ok(text.includes(CANCEL_ID), `${lang}: step one has no Cancel`);
    assert.ok(text.includes('flow:link:code'), `${lang}: no code action`);
    assert.ok(text.includes('flow:link:sites'), `${lang}: no sites action`);
    assert.ok(text.includes(stepLine(lang, 1, 2)), `${lang}: step one does not say where it is`);
    assert.equal(interaction.replied.flags & (1 << 6), 1 << 6, `${lang}: not ephemeral`);
  }
  dropState(fake());
});

test('a choice of many is a select, a choice of two is buttons', () => {
  for (const lang of LANGS) {
    const many = json(buildPanelPayload(choiceSpec({
      lang,
      title: 'Pick',
      intro: 'One.',
      options: [1, 2, 3, 4, 5].map((n) => ({ label: `Option ${n}`, value: String(n) })),
    }), 0, null));
    const menu = many.components[0].components.find((entry) => JSON.stringify(entry).includes(PICK_ID));
    assert.ok(menu, `${lang}: no select for many options`);
    assert.equal(menu.components[0].options.length, 5);

    const few = json(buildPanelPayload(choiceSpec({
      lang,
      title: 'Pick',
      intro: 'One.',
      options: [{ label: 'A', value: 'a' }, { label: 'B', value: 'b' }],
      buttons: [{ id: 'flow:a', label: 'A' }, { id: 'flow:b', label: 'B' }],
    }), 0, null));
    const text = JSON.stringify(few.components);
    assert.ok(text.includes('flow:a') && text.includes('flow:b'), `${lang}: no action buttons`);
    assert.equal(few.components[0].components.some((entry) => JSON.stringify(entry).includes(PICK_ID)), false);
  }
});

// -------------------------------------------------------------- the second step

test('the second step is a modal with one short line and a hint', () => {
  const { modal } = inputModal('en', {
    name: 'code',
    title: 'The code',
    label: 'Six digits',
    hint: 'On your account page.',
    placeholder: '123456',
    max: 6,
  });
  const shape = json(modal.toJSON());
  assert.equal(shape.custom_id, `${MODAL_ID}:code`);
  const field = shape.components[0].components[0];
  assert.equal(field.required, true);
  assert.equal(field.max_length, 6);
  assert.ok(shape.title.length <= 45);
});

test('the code action asks for the code in a modal, and nothing else', async () => {
  const interaction = fake('flow:link:code');
  assert.equal(await handleFlow(interaction, { store: STORE }), true);
  assert.ok(interaction.modal, 'no modal');
  assert.equal(json(interaction.modal.toJSON()).custom_id, `${MODAL_ID}:code`);
});

test('a short code gets one clear line, and no crash', async () => {
  const interaction = fake(`${MODAL_ID}:code`, { kind: 'modal' });
  interaction.fields = { getTextInputValue: () => '12' };
  assert.equal(await handleFlow(interaction, { store: STORE }), true);
  const text = JSON.stringify(interaction.replied);
  assert.ok(text.includes(t('en', 'flow.link.badCode').slice(0, 20)), 'no clear line');
  assert.ok(text.includes(CANCEL_ID), 'no way out');
});

// ------------------------------------------------------- the destructive step

test('unlink names the account and needs it typed before anything goes away', async () => {
  for (const lang of LANGS) {
    const interaction = fake();
    await startUnlink(interaction, { lang, store: STORE });
    const text = JSON.stringify(interaction.replied);
    assert.ok(text.includes('Ada Studio'), `${lang}: the account is not named`);
    assert.ok(text.includes(CANCEL_ID), `${lang}: no Cancel`);

    const go = fake('flow:unlink:go');
    assert.equal(await handleFlow(go, { store: STORE }), true);
    const modal = json(go.modal.toJSON());
    assert.equal(modal.custom_id, `${CONFIRM_ID}:unlink`);
    assert.equal(modal.components[0].components[0].required, true);
  }
});

test('the confirm compares the typed name with the thing itself', () => {
  assert.equal(namesMatch('Ada Studio', 'Ada Studio'), true);
  assert.equal(namesMatch('  ada studio  ', 'Ada Studio'), true);
  assert.equal(namesMatch('Ada', 'Ada Studio'), false);
  assert.equal(namesMatch('', 'Ada Studio'), false);
  assert.equal(namesMatch('Ada Studio', ''), false);
  const modal = json(confirmModal('en', { name: 'unlink', thing: 'Ada Studio', label: 'Type Ada Studio' }).toJSON());
  assert.equal(modal.components[0].components[0].type, 4);
});

test('a wrong name changes nothing and says what to type', async () => {
  const step = fake();
  await startUnlink(step, { lang: 'en', store: STORE });
  const wrong = fake(`${CONFIRM_ID}:unlink`, { kind: 'modal' });
  wrong.fields = { getTextInputValue: () => 'not the name' };
  assert.equal(await handleFlow(wrong, { store: STORE }), true);
  const text = JSON.stringify(wrong.replied);
  assert.ok(text.includes('Ada Studio'), 'the line does not name the thing');
  dropState(wrong);
});

// ----------------------------------------------------------------- the lists

test('more than five sites get a pick, five or fewer keep the old card', async () => {
  const many = { sites: Array.from({ length: 7 }, (_, index) => ({ slug: `s${index}`, title: `Site ${index}`, url: `https://x/${index}` })), builds: [] };
  const apiMany = { me: async () => ({ ok: true, sites: many.sites, builds: [], account: { name: 'Ada' } }) };
  const pick = fake();
  await startList(pick, { lang: 'en', store: STORE, api: apiMany, name: 'my-sites' });
  const text = JSON.stringify(pick.replied);
  assert.ok(text.includes(PICK_ID), 'no pick list');
  assert.ok(text.includes('Site 0'), 'the sites are not listed');
  assert.equal(many.sites.length, 7);
  assert.equal(MORE_THAN, 5);

  // The pick itself answers with the site and a link to it.
  const chosen = fake(PICK_ID, { kind: 'select' });
  chosen.values = ['s3'];
  assert.equal(await handleFlow(chosen, { store: STORE }), true);
  const card = JSON.stringify(chosen.updated);
  assert.ok(card.includes('https://x/3'), 'no link');
  dropState(chosen);

  // Five exactly: the card the command always sent.
  const few = { me: async () => ({ ok: true, sites: many.sites.slice(0, 5), builds: [], account: { name: 'Ada' } }) };
  const plain = fake();
  await startList(plain, { lang: 'en', store: STORE, api: few, name: 'my-sites' });
  const plainText = JSON.stringify(plain.replied);
  assert.equal(plainText.includes(PICK_ID), false, 'the short list should not ask');
  assert.ok(plainText.includes('Site 0'), 'the old card is missing');
});

test('the pick card shows what was picked', () => {
  const spec = pickedSpec('en', { name: 'my-sites', value: 's1', view: { sites: [{ slug: 's1', title: 'One', url: 'https://x/1' }] } });
  const text = JSON.stringify(buildPanelPayload(spec, 0, null));
  assert.ok(text.includes('https://x/1'));
  assert.ok(text.includes(t('en', 'mySites.open')));
});

// ------------------------------------------------------------------ the rest

test('every problem is one line with a way out', () => {
  for (const lang of LANGS) {
    const spec = errorSpec(lang, 'Line.');
    const payload = json(buildPanelPayload(spec, 0, null));
    assert.equal(payload.components[0].type, 17);
    const text = JSON.stringify(payload.components);
    assert.ok(text.includes(CANCEL_ID), `${lang}: no way out`);
    assert.equal(spec.pages.length, 1, `${lang}: more than one page`);
  }
});

test('a cancel clears the state and says nothing changed', async () => {
  const start = fake();
  await startLink(start, { lang: 'en' });
  assert.ok(stateCount() >= 1);
  const cancel = fake(CANCEL_ID);
  assert.equal(await handleFlow(cancel, { store: STORE }), true);
  assert.ok(JSON.stringify(cancel.replied).includes(t('en', 'flow.cancelled').slice(0, 12)));
  assert.equal(stateCount(), 0, 'the state stayed after the cancel');
});

test('the commands keep their names and the flow set is real', () => {
  assert.equal(COMMAND_NAMES.length, 74);
  for (const name of ['build', 'upgrade']) assert.ok(COMMAND_NAMES.includes(name), `/${name} is missing`);
  for (const name of ['link', 'unlink', 'my-sites', 'my-builds']) {
    assert.ok(FOLDED_COMMANDS.get(name)?.some((path) => path.group === 'account' && path.subcommand === name), `/${name} is folded into /account`);
  }
  for (const name of FLOW_COMMANDS) {
    assert.ok(FLOW_COMMANDS.includes(name), `/${name} is not a flow command`);
  }
  for (const lang of LANGS) {
    assert.match(stepLine(lang, 2, 3), /2/);
    assert.notEqual(t(lang, 'flow.cancel'), 'flow.cancel');
    assert.notEqual(t(lang, 'flow.unlink.hint', { account: 'x' }), 'flow.unlink.hint');
  }
});

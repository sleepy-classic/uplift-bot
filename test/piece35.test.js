// Piece 35 (v1.27.0): the front door /start, /knowledge and the /help list.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { SECTIONS, payloads } from '../src/commands/definitions.js';
import { COMMAND_COUNT, docsGaps, helpLines } from '../src/features/command-docs.js';
import { startSpec, startTicketsSpec, startWhatSpec, START_HOME_ID, START_TICKETS_ID, START_WHAT_ID } from '../src/commands/front.js';
import { handlers } from '../src/commands/knowledge.js';
import { knowledgeCard, reportLines, sizeWords } from '../src/commands/knowledge.js';
import { FOOTER } from '../src/ui/theme.js';
import { loadKnowledge as readSite } from '../src/knowledge/live.js';
import { resetKnowledge } from '../src/knowledge/search.js';

// A boot with no network: fast, and the same as a dead site.
const loadKnowledge = (options = {}) =>
  readSite({ fetchImpl: async () => { throw new Error('no network'); }, perPageMs: 5, ...options });

const STAFF = { permissions: { has: () => true }, roles: { cache: new Map([['staff', true]]) } };
const MEMBER = { permissions: { has: () => false }, roles: { cache: new Map() } };
const text = (payload) => JSON.stringify(payload);

const buttons = (spec) => spec.buttons.flatMap((row) => row.components.map((button) => button.data));

test('/start: one gold card, the name, one line, and rows of two buttons', () => {
  const spec = startSpec('en');
  assert.equal(spec.image, 'header');
  assert.equal(spec.pages.length, 1);
  assert.equal(spec.pages[0].title, 'Uplift');
  assert.ok(spec.pages[0].intro.length < 90, 'the one line stays short');
  for (const row of spec.buttons) assert.ok(row.components.length <= 2, 'two buttons per row at most');
  assert.ok(buttons(spec).length >= 6, 'the door has its buttons');
});

test('/start: every link opens a real page of the site', () => {
  const spec = startSpec('en');
  const links = buttons(spec).filter((button) => button.url);
  assert.equal(links.length, 4, 'four links open the site');
  const paths = links.map((button) => button.url.replace(/^https?:\/\/[^/]+/, '') || '/');
  assert.deepEqual(paths, ['/#check', '/best', '/wall', '/']);
  for (const button of links) assert.match(button.url, /^https:\/\//);
});

test('/start: the two doors inside Discord, and the four things in plain words', () => {
  const spec = startSpec('en');
  const ids = buttons(spec).map((button) => button.custom_id).filter(Boolean);
  assert.ok(ids.includes('support:human'), 'no door to a person');
  assert.ok(ids.includes(START_TICKETS_ID), 'no door to my tickets');
  assert.ok(ids.includes(START_WHAT_ID), 'no "What can you do?"');
  const labels = buttons(spec).map((button) => button.label);
  assert.deepEqual(
    labels.slice(0, 6),
    ['Check my site', 'Best this week', 'The wall', 'Get help', 'My tickets', 'The site'],
  );

  const what = startWhatSpec('en');
  const body = text(what.pages[0]);
  for (const line of ['Check your site', '24.99 EUR', 'open a ticket', 'score out of 100']) {
    assert.ok(body.includes(line), `the four things miss "${line}"`);
  }
  assert.equal(what.buttons[0].components[0].data.custom_id, START_HOME_ID, 'no way back');
});

test('/start speaks German too', () => {
  const spec = startSpec('de');
  const labels = buttons(spec).map((button) => button.label);
  assert.deepEqual(labels.slice(0, 6), ['Seite prüfen', 'Bestes der Woche', 'Die Wand', 'Hilfe holen', 'Meine Tickets', 'Die Website']);
  const what = text(startWhatSpec('de').pages[0]);
  assert.ok(what.includes('24,99 EUR') && what.includes('Ticket'));
  assert.match(text(startTicketsSpec('de', '123').pages[0]), /Dein Ticket ist hier/);
  assert.match(text(startTicketsSpec('de').pages[0]), /kein offenes Ticket/);
});

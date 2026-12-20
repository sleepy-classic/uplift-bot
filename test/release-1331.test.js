// Release 1.33.1: the version is 1.33.1 in the one source and everywhere it is
// shown, the changelog and docs tell the whole story, the command count is 95,
// and the command text stays under Discord's 8000-character limit.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { VERSION, PACKAGE_JSON } from '../src/version.js';
import { VERSION as DEFINED_VERSION, payloads } from '../src/commands/definitions.js';
import { VERSION as THEME_VERSION, FOOTER } from '../src/ui/theme.js';
import { sectionOf } from '../src/features/changelog.js';
import { helpView } from '../src/features/help-pages.js';
import { healthSpec } from '../src/features/health.js';
import { buildPanelPayload } from '../src/ui/panel.js';
import { card } from '../src/ui/embeds.js';
import { handlers as generalHandlers } from '../src/commands/general.js';
import { COMMAND_COUNT } from '../src/features/command-docs.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const readJson = (file) => JSON.parse(fs.readFileSync(path.join(ROOT, file), 'utf8'));
const text = (value) => JSON.stringify(value);

test('the bot version is 1.33.1 in package.json, the lockfile and the code', () => {
  const pkg = readJson('package.json');
  const lock = readJson('package-lock.json');
  assert.equal(pkg.version, '1.33.1');
  assert.equal(VERSION, '1.33.1');
  assert.equal(PACKAGE_JSON.version, VERSION);
  assert.equal(DEFINED_VERSION, VERSION);
  assert.equal(THEME_VERSION, VERSION);
  assert.equal(lock.version, '1.33.1');
  assert.equal(lock.packages?.['']?.version, '1.33.1');
  assert.equal(FOOTER, 'Uplift · v1.33.1');
});

test('/help, /status, /health and card footers show 1.33.1', async () => {
  const help = text(helpView('en', 'home', { guildLang: 'en' }));
  assert.ok(help.includes('v1.33.1'), '/help does not show 1.33.1');

  const health = text(buildPanelPayload(healthSpec('en'), 0, null));
  assert.ok(health.includes('1.33.1'), '/health does not show 1.33.1');

  const sent = [];
  const interaction = {
    createdTimestamp: Date.now(),
    client: {
      ws: { ping: 10 },
      uptime: 5000,
      guilds: { cache: { size: 1 } },
      commands: { size: 95 },
    },
    reply: async (payload) => {
      sent.push(payload);
      return payload;
    },
  };
  await generalHandlers.status(interaction, {
    lang: 'en',
    client: interaction.client,
    stats: { snapshot: () => ({ messages: 0, todayCommands: 0, todayMessages: 0 }) },
  });
  assert.ok(text(sent[0]).includes('v1.33.1'), '/status does not show v1.33.1');

  const footer = card({ lang: 'en', title: 'x', intro: 'y' }).toJSON().footer.text;
  assert.equal(footer, 'Uplift · v1.33.1');
  assert.equal(text(buildPanelPayload(healthSpec('de'), 0, null)).includes('Uplift · v1.33.1'), true);
});

test('the newest changelog entry is 1.33.1 and lists the four changes in plain words', () => {
  const markdown = fs.readFileSync(path.join(ROOT, 'CHANGELOG.md'), 'utf8');
  const headings = [...markdown.matchAll(/^##\s+(\S+)/gm)].map((match) => match[1]);
  assert.ok(headings.length > 0, 'no changelog headings');
  assert.equal(headings[0], '1.33.1', 'the newest heading must be 1.33.1');

  const section = sectionOf(markdown, '1.33.1');
  assert.ok(section, 'no 1.33.1 section');
  assert.equal(section.lines.length, 4, 'the entry must list four items');
  const body = section.lines.join('\n');
  assert.match(body, /16\+ confirmation before build/);
  assert.match(body, /first `\/build` or `\/upgrade`/);
  assert.match(body, /I am 16 or older/);
  assert.match(body, /Admin setting `\/age-gate`/);
  assert.match(body, /Age entry in `\/mydata`/);
  assert.match(body, /no birth date is asked or stored/i);
  assert.match(body, /95 commands/);
  assert.doesNotMatch(body, /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2500}-\u{257F}]/u, 'no emoji or box characters');
});

test('the docs and README quote 1.33.1, 95 commands and the privacy line', () => {
  const readme = fs.readFileSync(path.join(ROOT, 'README.md'), 'utf8');
  assert.match(readme, /95 slash commands/);
  assert.doesNotMatch(readme, /\b94\b|1\.33\.0/, 'README still quotes the old number or version');
  assert.match(readme, /## Privacy/);
  assert.match(readme, /16\+ confirmation before the first `\/build` or `\/upgrade` is stored in `store\.json`/);
  assert.match(readme, /ageConfirmations\[member id\] = \{ at, method: "button" \}/);
  assert.match(readme, /no birth date is asked or stored/);

  for (const file of ['DEPLOY.md', 'MOVE-HOST.md', 'docs/testing.md']) {
    const doc = fs.readFileSync(path.join(ROOT, file), 'utf8');
    assert.doesNotMatch(doc, /1\.33\.0|\b94\b/, `${file} still quotes the old version or count`);
  }
  assert.match(fs.readFileSync(path.join(ROOT, 'DEPLOY.md'), 'utf8'), /v1\.33\.1.*95 slash commands/);
  assert.match(fs.readFileSync(path.join(ROOT, 'docs/testing.md'), 'utf8'), /95 commands/);
  assert.match(fs.readFileSync(path.join(ROOT, 'MOVE-HOST.md'), 'utf8'), /Uplift v1\.33\.1/);
});

test('the command count is 95 and the command text stays under the 8000-character limit', () => {
  assert.equal(COMMAND_COUNT, 95);
  assert.equal(payloads.size, 95);
  const total = [...payloads.values()].reduce(
    (sum, payload) =>
      sum +
      payload.name.length +
      (payload.description?.length ?? 0) +
      Object.values(payload.description_localizations ?? {}).reduce((all, line) => all + String(line).length, 0),
    0,
  );
  assert.ok(total < 8000, `command text is ${total} characters (Discord allows 8000)`);
  assert.equal(total, 7960, 'command text total changed');
});

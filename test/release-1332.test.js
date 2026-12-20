// Release 1.33.2: the version is 1.33.2 in the one source and everywhere it is
// shown, the changelog names the groups and the new count, the docs agree, and
// the command text stays under Discord's 8000-character limit.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { VERSION, PACKAGE_JSON } from '../src/version.js';
import { VERSION as DEFINED_VERSION, payloads } from '../src/commands/definitions.js';
import { VERSION as THEME_VERSION, FOOTER } from '../src/ui/theme.js';
import { sectionOf } from '../src/features/changelog.js';
import { helpView, featuredCommands } from '../src/features/help-pages.js';
import { healthSpec } from '../src/features/health.js';
import { buildPanelPayload } from '../src/ui/panel.js';
import { card } from '../src/ui/embeds.js';
import { handlers as generalHandlers } from '../src/commands/general.js';
import { COMMAND_COUNT } from '../src/features/command-docs.js';
import { commandPayloads } from '../src/commands/index.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const readJson = (file) => JSON.parse(fs.readFileSync(path.join(ROOT, file), 'utf8'));
const text = (value) => JSON.stringify(value);

test('the bot version is 1.33.2 in package.json, the lockfile and the code', () => {
  const pkg = readJson('package.json');
  const lock = readJson('package-lock.json');
  assert.equal(pkg.version, '1.33.2');
  assert.equal(VERSION, '1.33.2');
  assert.equal(PACKAGE_JSON.version, VERSION);
  assert.equal(DEFINED_VERSION, VERSION);
  assert.equal(THEME_VERSION, VERSION);
  assert.equal(lock.version, '1.33.2');
  assert.equal(lock.packages?.['']?.version, '1.33.2');
  assert.equal(FOOTER, 'Uplift · v1.33.2');
});

test('/help, /status, /health and card footers show 1.33.2', async () => {
  assert.deepEqual(featuredCommands(), ['setup-check', 'language', 'upgrade', 'build', 'help']);
  const help = text(helpView('en', 'home', { guildLang: 'en' }));
  assert.ok(help.includes('v1.33.2'), '/help does not show 1.33.2');

  const health = text(buildPanelPayload(healthSpec('en'), 0, null));
  assert.ok(health.includes('1.33.2'), '/health does not show 1.33.2');

  const sent = [];
  const interaction = {
    createdTimestamp: Date.now(),
    client: {
      ws: { ping: 10 },
      uptime: 5000,
      guilds: { cache: { size: 1 } },
      commands: { size: 74 },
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
  assert.ok(text(sent[0]).includes('v1.33.2'), '/status does not show v1.33.2');

  const footer = card({ lang: 'en', title: 'x', intro: 'y' }).toJSON().footer.text;
  assert.equal(footer, 'Uplift · v1.33.2');
  assert.equal(text(buildPanelPayload(healthSpec('de'), 0, null)).includes('Uplift · v1.33.2'), true);
});

test('the newest changelog entry is 1.33.2 and names the groups and the new count', () => {
  const markdown = fs.readFileSync(path.join(ROOT, 'CHANGELOG.md'), 'utf8');
  const headings = [...markdown.matchAll(/^##\s+(\S+)/gm)].map((match) => match[1]);
  assert.ok(headings.length > 0, 'no changelog headings');
  assert.equal(headings[0], '1.33.2', 'the newest heading must be 1.33.2');

  const section = sectionOf(markdown, '1.33.2');
  assert.ok(section, 'no 1.33.2 section');
  const body = section.lines.join('\n');
  assert.match(body, /`\/admin`/);
  assert.match(body, /`\/room`/);
  assert.match(body, /`\/account`/);
  assert.match(body, /74 top-level slash commands/);
  for (const name of ['setup-check', 'language', 'upgrade', 'build', 'help']) {
    assert.ok(body.includes(`\`/${name}\``), `/changelog does not name /${name}`);
  }
  assert.doesNotMatch(body, /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2500}-\u{257F}]/u, 'no emoji or box characters');
});

test('the README and docs quote 1.33.2 and 74 slash commands', () => {
  const readme = fs.readFileSync(path.join(ROOT, 'README.md'), 'utf8');
  assert.match(readme, /74 slash commands/);
  assert.doesNotMatch(readme, /\b95 slash commands\b|1\.33\.1/, 'README still quotes the old number or version');
  for (const file of ['DEPLOY.md', 'MOVE-HOST.md', 'docs/testing.md']) {
    const doc = fs.readFileSync(path.join(ROOT, file), 'utf8');
    assert.doesNotMatch(doc, /1\.33\.1|\b95 (slash )?commands\b/, `${file} still quotes the old version or count`);
  }
  for (const file of ['DEPLOY.md', 'docs/testing.md']) {
    const doc = fs.readFileSync(path.join(ROOT, file), 'utf8');
    assert.match(doc, /74 (slash )?commands/, `${file} does not quote 74 commands`);
  }
  assert.match(fs.readFileSync(path.join(ROOT, 'DEPLOY.md'), 'utf8'), /v1\.33\.2/);
  assert.match(fs.readFileSync(path.join(ROOT, 'MOVE-HOST.md'), 'utf8'), /Uplift v1\.33\.2/);
});

test('the command count is 74 and the command text stays under the 8000-character limit', () => {
  assert.equal(COMMAND_COUNT, 74);
  assert.equal(payloads.size, 74);
  const total = commandPayloads().reduce(
    (sum, payload) =>
      sum +
      payload.name.length +
      (payload.description?.length ?? 0) +
      Object.values(payload.description_localizations ?? {}).reduce((all, line) => all + String(line).length, 0),
    0,
  );
  assert.ok(total < 8000, `command text is ${total} characters (Discord allows 8000)`);
});

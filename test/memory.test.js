// v1.33.2: the real memory line at startup, the same line every 6 hours, one
// after 100 simulated interactions, memory in /health, and the free host facts.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

import { MEMORY_LOG_MS, logAfterInteractions, startMemoryLog } from '../src/features/memory-log.js';
import { healthSpec } from '../src/features/health.js';
import { handlers } from '../src/commands/account.js';
import { createStats } from '../src/features/stats.js';
import { commands, commandPayloads } from '../src/commands/index.js';
import { profileCardPayload } from '../src/features/profile-card.js';
import { sectionOf } from '../src/features/changelog.js';
import { VERSION } from '../src/ui/theme.js';
import { strings } from '../src/i18n.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const text = (value) => JSON.stringify(value);
const LINE = /mem rss=(\d+(?:\.\d+)?) heapUsed=(\d+(?:\.\d+)?) version=(\S+) commands=(\d+)/;

function parseLine(line) {
  const found = String(line).match(LINE);
  assert.ok(found, `bad memory line: ${line}`);
  const [, rss, heapUsed, version, count] = found;
  const numbers = { rss: Number(rss), heapUsed: Number(heapUsed), commands: Number(count) };
  assert.equal(Number.isFinite(numbers.rss), true, 'rss is not a number');
  assert.equal(Number.isFinite(numbers.heapUsed), true, 'heapUsed is not a number');
  assert.equal(Number.isFinite(numbers.commands), true, 'commands is not a number');
  assert.ok(numbers.rss > 0, 'rss must be above zero');
  assert.ok(numbers.heapUsed > 0, 'heapUsed must be above zero');
  assert.ok(numbers.commands > 0, 'commands must be above zero');
  return { ...numbers, version };
}

test('the startup log writes the memory line in the right shape with numbers', () => {
  // A real run of the entry point, in dry mode: no login and no Discord call.
  const output = execFileSync(process.execPath, ['src/index.js'], {
    cwd: ROOT,
    env: { ...process.env, DRY_RUN: '1', DISCORD_TOKEN: 'test-token' },
    encoding: 'utf8',
    timeout: 20_000,
  });
  const line = output.split('\n').find((entry) => entry.includes('mem rss='));
  assert.ok(line, 'the startup log has no memory line');
  const parsed = parseLine(line);
  assert.equal(parsed.version, VERSION);
  assert.equal(parsed.commands, commands.size);
  assert.equal(output.includes('test-token'), false, 'the log must not carry a secret');
});

test('the same line is logged now and every 6 hours', () => {
  const lines = [];
  let every = null;
  let tick = null;
  const memory = { rss: 64 * 1024 * 1024, heapUsed: 20 * 1024 * 1024 };
  const loop = startMemoryLog({
    version: VERSION,
    commands: commands.size,
    memory: () => memory,
    say: (line) => lines.push(line),
    setIntervalFn: (fn, ms) => {
      tick = fn;
      every = ms;
      return { unref() {} };
    },
  });
  assert.equal(every, MEMORY_LOG_MS);
  assert.equal(MEMORY_LOG_MS, 6 * 60 * 60 * 1000);
  assert.equal(typeof tick, 'function');
  assert.equal(lines.length, 1, 'one line at startup');
  const first = parseLine(lines[0]);
  assert.equal(first.rss, 64);
  assert.equal(first.heapUsed, 20);
  assert.equal(first.version, VERSION);
  assert.equal(first.commands, commands.size);
  tick();
  assert.equal(lines.length, 2, 'the 6-hour timer writes the same line');
  assert.equal(parseLine(lines[1]).commands, commands.size);
  assert.equal(loop.everyMs, MEMORY_LOG_MS);
});

test('one memory line is written after 100 simulated interactions', async () => {
  const stats = createStats();
  const replies = [];
  const interaction = {
    user: { id: 'owner-1', username: 'owner' },
    member: { id: 'owner-1', guild: { ownerId: 'someone' }, permissions: { has: () => true } },
    guild: { ownerId: 'someone' },
    guildId: 'g1',
    client: { commands: { size: commands.size } },
    options: { getBoolean: () => false },
    async reply(payload) {
      replies.push(payload);
      return payload;
    },
  };
  const lines = [];
  await logAfterInteractions(
    () =>
      handlers.health(interaction, {
        lang: 'en',
        store: { linkedCount: () => 0 },
        stats,
        live: null,
        client: interaction.client,
      }),
    { count: 100, version: VERSION, commands: commands.size, say: (line) => lines.push(line) },
  );
  assert.equal(replies.length, 100, '100 simulated interactions must answer');
  assert.equal((JSON.parse(JSON.stringify(replies[0])).flags ?? 0) & 64, 64, 'the reply stays private');
  assert.equal(lines.length, 1, 'one line after 100 interactions');
  const parsed = parseLine(lines[0]);
  assert.equal(parsed.version, VERSION);
  assert.equal(parsed.commands, commands.size);
});

test('/health shows uptime, command count and memory in MB, owner-only and private', async () => {
  const view = {
    version: VERSION,
    uptimeMs: 90_000,
    commands: commands.size,
    memory: { heapUsed: 8 * 1024 * 1024, rss: 20 * 1024 * 1024 },
  };
  for (const lang of ['en', 'de']) {
    const body = text(healthSpec(lang, view));
    assert.ok(body.includes('20.00 MB'), `${lang}: no memory in MB`);
    assert.ok(body.includes(String(commands.size)), `${lang}: no command count`);
    assert.ok(body.includes('1m 30s'), `${lang}: no uptime`);
    assert.equal(typeof strings[lang].health.commands, 'string', `${lang}: no health.commands text`);
  }

  const replies = [];
  const owner = {
    user: { id: 'owner-1', username: 'owner' },
    member: { id: 'owner-1', guild: { ownerId: 'someone' }, permissions: { has: () => true } },
    guild: { ownerId: 'someone' },
    guildId: 'g1',
    client: { commands: { size: commands.size } },
    options: { getBoolean: () => false },
    async reply(payload) {
      replies.push(payload);
      return payload;
    },
  };
  await handlers.health(owner, {
    lang: 'en',
    store: { linkedCount: () => 0 },
    stats: createStats(),
    live: null,
    client: owner.client,
  });
  assert.equal(replies.length, 1);
  const payload = JSON.parse(JSON.stringify(replies[0]));
  assert.equal((payload.flags ?? 0) & 64, 64, '/health must stay private');
  assert.ok(text(payload).includes(`${commands.size}`), '/health shows the command count');
  assert.match(text(payload), /MB/, '/health shows memory in MB');

  const denied = [];
  await handlers.health(
    { ...owner, member: { id: 'member-1', permissions: { has: () => false } }, user: { id: 'member-1' }, async reply(p) { denied.push(p); return p; } },
    { lang: 'en', store: null, stats: null, live: null, client: owner.client },
  );
  assert.equal(denied.length, 1);
  assert.match(text(denied[0]), /Owner only/, '/health must stay owner-only');
});

test('the changelog free places number comes from the real command list', () => {
  const slash = commandPayloads().length;
  const registered = [...commandPayloads(), profileCardPayload()].length;
  const free = 100 - registered;
  const markdown = fs.readFileSync(path.join(ROOT, 'CHANGELOG.md'), 'utf8');
  const body = sectionOf(markdown, '1.33.2').lines.join('\n');
  assert.ok(body.includes(`${slash} top-level slash commands`), 'changelog does not name the real slash count');
  assert.ok(body.includes(`${free} free places`), `changelog must say ${free} free places`);
  for (const match of body.matchAll(/(\d+) free places/g)) {
    assert.equal(Number(match[1]), free, 'a free places number does not match the command list');
  }
});

test('the README has a Free hosts section with the real limits', () => {
  const readme = fs.readFileSync(path.join(ROOT, 'README.md'), 'utf8');
  assert.match(readme, /^## Free hosts$/m);
  const body = readme.slice(readme.indexOf('## Free hosts')).split('\n## ')[0];
  assert.match(body, /SillyDev/);
  assert.match(body, /256 MB/);
  assert.match(body, /no renewals/i);
  assert.match(body, /Wispbyte/);
  assert.match(body, /512 MB/);
  assert.match(body, /every 14 days/);
  assert.match(body, /may remove a server that is never used/i);
  assert.match(body, /daily health check counts as use/i);
});

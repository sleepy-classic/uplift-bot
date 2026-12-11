// Piece 17 (v1.24.0): the bot says plainly what it cannot do.
import test from 'node:test';
import assert from 'node:assert/strict';

import { checkReadiness, readinessPayload, readinessSpec, resetPreflight, runPreflight } from '../src/features/preflight.js';
import { handlers } from '../src/commands/account.js';
import { payloads, VERSION } from '../src/commands/definitions.js';
import { VERSION as THEME } from '../src/ui/theme.js';

const FULL = { DISCORD_TOKEN: 't', UPLIFT_STATS_KEY: 's', UPL_BOT_KEY: 'b', GEMINI_API_KEY: 'a' };

function fakeGuild({ canSend = true } = {}) {
  const sent = [];
  const me = { id: 'me' };
  const make = (id, name) => ({
    id,
    name,
    type: 0,
    permissionsFor: () => ({ has: () => canSend }),
    async send(payload) {
      sent.push(payload);
      return { id: `m${sent.length}` };
    },
  });
  const cache = new Map(['stats', 'changelog', 'staff-notes'].map((name, i) => [`c${i}`, make(`c${i}`, name)]));
  cache.find = (fn) => [...cache.values()].find(fn);
  return { guild: { id: 'g1', name: 'Uplift', members: { me }, channels: { cache } }, sent };
}

const clientFor = (guild) => ({ guilds: { cache: new Map([[guild.id, guild]]) } });

// The card is a components container: read every text block from its JSON.
function lines(payload) {
  return [...JSON.stringify(payload).matchAll(/"content":"((?:[^"\\]|\\.)*)"/g)]
    .map((m) => JSON.parse(`"${m[1]}"`))
    .join('\n')
    .split('\n');
}

test('v1.24.0, 81 commands and a check option on /health', () => {
  assert.equal(VERSION, '1.24.0');
  assert.equal(THEME, '1.24.0');
  assert.equal(payloads.size, 81);
  const options = (payloads.get('health').options ?? []).map((option) => option.name);
  assert.ok(options.includes('check'), '/health has no check option');
});

test('nothing missing means no post at all', async () => {
  const { guild, sent } = fakeGuild();
  assert.equal(checkReadiness({ guild, env: FULL }).missing.length, 0);
  resetPreflight();
  const result = await runPreflight(clientFor(guild), { env: FULL, say: () => {}, guildId: guild.id });
  assert.equal(result.posted, false);
  assert.equal(result.reason, 'ready');
  assert.equal(sent.length, 0, 'a clean start must not post');
});

test('one missing key gives one line that names the key and its commands', () => {
  const { guild } = fakeGuild();
  const report = checkReadiness({ guild, env: { ...FULL, UPLIFT_STATS_KEY: '' } });
  assert.equal(report.missing.length, 1);
  assert.equal(report.missing[0].name, 'UPLIFT_STATS_KEY');
  const hits = lines(readinessPayload('en', report)).filter((line) => line.includes('/vitals'));
  assert.equal(hits.length, 1, 'one line for the missing key');
  assert.match(hits[0], /UPLIFT_STATS_KEY/);
});

test('a room without send permission gives one line, and the card goes out once', async () => {
  const { guild, sent } = fakeGuild({ canSend: false });
  resetPreflight();
  const first = await runPreflight(clientFor(guild), { env: FULL, say: () => {}, guildId: guild.id });
  assert.equal(first.posted, true);
  assert.equal(sent.length, 1, 'one card');
  const text = lines(sent[0]).join('\n');
  assert.match(text, /cannot post in `#stats`/);
  assert.match(text, /cannot post in `#changelog`/);
  const second = await runPreflight(clientFor(guild), { env: FULL, say: () => {}, guildId: guild.id });
  assert.equal(second.reason, 'once');
  assert.equal(sent.length, 1, 'the same boot must not post twice');
});

test('a key value never appears in the card, only its name', () => {
  const { guild } = fakeGuild();
  const secret = 'super-secret-value-4711';
  const report = checkReadiness({ guild, env: { ...FULL, UPL_BOT_KEY: '', GEMINI_API_KEY: secret } });
  const text = JSON.stringify(readinessPayload('en', report));
  assert.match(text, /UPL_BOT_KEY/, 'the missing key is named');
  assert.ok(!text.includes(secret), 'a key value must never be shown');
});

test('the private check always answers, in both languages', () => {
  const { guild } = fakeGuild();
  for (const lang of ['en', 'de']) {
    const ready = lines(readinessPayload(lang, checkReadiness({ guild, env: FULL }))).join('\n');
    assert.match(ready, /4/, `${lang}: the ready line names the four keys`);
    assert.ok(!ready.includes('{'), `${lang}: placeholders left`);
    const spec = readinessSpec(lang, checkReadiness({ guild, env: { ...FULL, DISCORD_TOKEN: '' } }));
    assert.ok(spec.pages[0].title.length > 0 && spec.pages[0].sections.length > 0, `${lang}: nothing to show`);
  }
});

test('/health check answers the staff member, in private', async () => {
  const { guild } = fakeGuild();
  const replies = [];
  const interaction = {
    user: { id: 'u1', username: 'staff' },
    member: { id: 'u1', guild: { ownerId: 'other' }, permissions: { has: () => true } },
    guild,
    guildId: guild.id,
    client: clientFor(guild),
    options: { getBoolean: (name) => name === 'check' },
    async reply(payload) {
      replies.push(payload);
      return payload;
    },
  };
  await handlers.health(interaction, { lang: 'en', store: null, stats: null, live: null });
  assert.equal(replies.length, 1, 'the check must answer');
  assert.equal((JSON.parse(JSON.stringify(replies[0])).flags ?? 0) & 64, 64, 'the answer must be private');
  assert.match(JSON.stringify(replies[0]), /What I cannot do/);
});

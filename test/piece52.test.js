// Piece 52: no command or flow dies at Discord's 3 second limit.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { MessageFlags } from 'discord.js';
import { DEFER_WINDOW_MS, LONGEST_NETWORK_WAIT_MS, deferFirst, nextStep, replyAfter } from '../src/features/network-reply.js';
import { SITE_TIMEOUT_MS } from '../src/features/site-build.js';
import { t } from '../src/i18n.js';
import { linkWithCode, showMySites, unlinkFlow } from '../src/features/link.js';
import { handleBriefInteraction, MODAL_ID as BRIEF_MODAL } from '../src/features/briefs.js';
import { openTicket } from '../src/features/tickets.js';
import { createStore } from '../src/store.js';
import { handlers as liveHandlers } from '../src/commands/live.js';
import { handlers as eventsHandlers } from '../src/commands/events.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const E = MessageFlags.Ephemeral;
let guildN = 0;
const freshGuild = () => `g52-${++guildN}`;

function orderFake(extra = {}) {
  const s = {
    order: [], deferCalls: [], edits: [], replies: [], deferred: false, replied: false,
    guildId: 'g1', channelId: 'c1',
    user: { id: 'u1', username: 'ada', tag: 'ada#1' },
    member: { id: 'u1', permissions: { has: () => true }, roles: { cache: new Map() } },
    async deferReply(o = {}) { s.deferred = true; s.order.push('defer'); s.deferCalls.push(o); },
    async editReply(p) { s.order.push('edit'); s.edits.push(p); return p; },
    async reply(p) { s.replied = true; s.order.push('reply'); s.replies.push(p); return p; },
    async followUp(p) { s.order.push('followup'); s.replies.push(p); return p; },
    ...extra,
  };
  return s;
}

const text = (v) => JSON.stringify(v ?? {});

function deferredBeforeNetwork(i, ephemeral = true) {
  const d = i.order.indexOf('defer');
  const n = i.order.indexOf('network');
  assert.ok(d >= 0, 'never deferred');
  assert.ok(n > d, 'network came before defer');
  assert.equal(i.deferCalls[0]?.flags === E, ephemeral, 'ephemeral changed');
  assert.equal(i.replies.length, 0, 'final answer must be edited');
  assert.ok(i.edits.length > 0, 'deferred reply not edited');
}

function plainFailure(payload, what) {
  const body = text(payload);
  assert.ok(body.includes(what), `missing failure text ${what}`);
  assert.ok(body.includes(nextStep('en', 'retry')) || body.includes(nextStep('en', 'setup')), 'no next step');
  assert.ok(!/something went wrong/i.test(body));
}

test('15 minute defer window covers the longest network wait', () => {
  assert.equal(DEFER_WINDOW_MS, 15 * 60_000);
  assert.equal(LONGEST_NETWORK_WAIT_MS, SITE_TIMEOUT_MS);
  assert.ok(SITE_TIMEOUT_MS < DEFER_WINDOW_MS, 'no keepalive status line is needed');
});

test('deferFirst keeps the flag and is a no-op once answered; replyAfter edits', async () => {
  const a = orderFake();
  await deferFirst(a, { ephemeral: true });
  await deferFirst(a, { ephemeral: true });
  assert.equal(a.deferCalls.length, 1);
  assert.equal(a.deferCalls[0].flags, E);
  await replyAfter(a, { content: 'x' });
  assert.equal(a.edits.length, 1);
  assert.equal(a.replies.length, 0);
  const pub = orderFake();
  await deferFirst(pub);
  assert.equal(pub.deferCalls[0]?.flags, undefined);
  const old = { n: 0, async reply() { this.n += 1; } };
  await deferFirst(old, { ephemeral: true });
  await replyAfter(old, { content: 'legacy' });
  assert.equal(old.n, 1);
});

test('my-sites and my-builds defer ephemeral before api.me', async () => {
  const flow = await import('../src/features/flow.js');
  for (const name of ['my-sites', 'my-builds']) {
    const i = orderFake();
    const view = { ok: true, account: { name: 'Ada' }, sites: [{ title: 'Ada', slug: 'ada', url: 'https://ada.example' }], builds: [] };
    const api = { async me() { i.order.push('network'); return view; } };
    await flow.startList(i, { lang: 'en', store: null, api, name });
    deferredBeforeNetwork(i);
  }
});

test('link defers ephemeral; noKey failure is plain and names setup', async () => {
  const ok = orderFake();
  await linkWithCode(ok, { lang: 'en', store: null, code: '123456', api: { async exchange() { ok.order.push('network'); return { ok: true, account: { name: 'Ada' }, sites: [], builds: [] }; } } });
  deferredBeforeNetwork(ok);
  const bad = orderFake();
  await linkWithCode(bad, { lang: 'en', store: null, code: '123456', api: { async exchange() { bad.order.push('network'); return { ok: false, reason: 'noKey' }; } } });
  deferredBeforeNetwork(bad);
  plainFailure(bad.edits.at(-1), t('en', 'link.notReady'));
  assert.ok(text(bad.edits.at(-1)).includes(nextStep('en', 'setup')));
});

test('my-sites and unlink defer ephemeral before network', async () => {
  const a = orderFake();
  await showMySites(a, { lang: 'en', store: null, api: { async me() { a.order.push('network'); return { ok: false, reason: 'busy' }; } } });
  deferredBeforeNetwork(a);
  const b = orderFake();
  await unlinkFlow(b, { lang: 'en', store: null, api: { async unlink() { b.order.push('network'); return { ok: false, reason: 'noKey' }; } } });
  deferredBeforeNetwork(b);
  plainFailure(b.edits.at(-1), t('en', 'link.notReady'));
});

test('build and upgrade defer ephemeral, show the working card, and name a next step on failure', async () => {
  const flow = await import('../src/features/flow.js');
  const b = orderFake({ guildId: freshGuild() });
  flow.setState(b, { flow: 'build', step: 4, answers: { style: 'quiet', about: 'Bread and cake baked every day.', language: 'en' } });
  const buildSite = { async build() { b.order.push('network'); return { ok: false, reason: 'timeout' }; } };
  await flow.runBuild(b, { lang: 'en', site: buildSite });
  deferredBeforeNetwork(b);
  assert.ok(b.order.indexOf('edit') < b.order.indexOf('network'), 'working card must show before the build');
  const bFail = text(b.edits.at(-1));
  assert.ok(bFail.includes(t('en', 'build.failed')), 'build failure is not named');
  assert.ok(bFail.includes(nextStep('en')), 'build failure has no next step');
  assert.ok(!/something went wrong/i.test(bFail));

  const u = orderFake({ guildId: freshGuild() });
  flow.setState(u, { flow: 'upgrade', step: 4, answers: { url: 'https://ada.example', strength: 'clean' } });
  const upSite = { async upgrade() { u.order.push('network'); return { ok: false, reason: 'timeout' }; } };
  await flow.runUpgrade(u, { lang: 'en', site: upSite });
  deferredBeforeNetwork(u);
  assert.ok(u.order.indexOf('edit') < u.order.indexOf('network'), 'working card must show before the upgrade');
  const uFail = text(u.edits.at(-1));
  assert.ok(uFail.includes(t('en', 'upgrade.failed')), 'upgrade failure is not named');
  assert.ok(uFail.includes(nextStep('en')), 'upgrade failure has no next step');

  const uOk = orderFake({ guildId: freshGuild() });
  flow.setState(uOk, { flow: 'upgrade', step: 4, answers: { url: 'https://ada.example', strength: 'clean' } });
  const okSite = { async upgrade() { uOk.order.push('network'); return { ok: true, url: 'https://ada.example', before: 40, after: 92, fixes: [] }; } };
  await flow.runUpgrade(uOk, { lang: 'en', site: okSite });
  deferredBeforeNetwork(uOk);
  assert.ok(text(uOk.edits.at(-1)).includes('92') || uOk.edits.length >= 2);
});

test('brief defers ephemeral before opening its thread', async () => {
  const g = freshGuild();
  const submit = orderFake({
    guildId: g, customId: BRIEF_MODAL, isModalSubmit: () => true,
    fields: { getTextInputValue: (id) => ({ brief_name: 'Ada Bakery', brief_what: 'Bread and cake baked fresh every day.', brief_look: 'warm and quiet', brief_email: 'ada@example.com' })[id] ?? '' },
    user: { id: 'u1', username: 'ada', tag: 'ada#1', send: async () => ({}) },
    channel: { threads: { async create() { submit.order.push('network'); return { id: 'th1', send: async () => ({ id: 'm1' }) }; } } },
    client: { user: { id: 'bot1' } },
  });
  await handleBriefInteraction(submit, { store: createStore({ memory: true }), lang: 'en' });
  deferredBeforeNetwork(submit);
  assert.equal(submit.edits.at(-1)?.flags, E, 'ephemeral flag must stay on final edit');
});

test('ticket defers ephemeral before channels.create', async () => {
  const i = orderFake({
    guild: {
      id: 'g1', channels: { cache: new Map(), async fetch() { return new Map(); }, async create() { i.order.push('network'); return { id: 'room1', send: async () => ({ id: 'm1' }) }; } },
      roles: { cache: new Map(), everyone: { id: 'e1' } }, members: { cache: new Map(), async fetch() { return null; } },
    },
    client: { user: { id: 'bot1' } },
    options: { getUser: () => ({ id: 'u1', username: 'ada', tag: 'ada#1' }), getString: () => 'Need help with my plan.' },
  });
  await openTicket(i, { lang: 'en' });
  deferredBeforeNetwork(i);
});

test('event defers ephemeral before scheduledEvents.create; events defers public before fetch', async () => {
  const ev = orderFake({
    guild: { id: 'g1', scheduledEvents: { async create(p) { ev.order.push('network'); return { id: 'ev1', url: 'https://discord.com/events/1/ev1', ...p }; } } },
    options: { getString: (n) => ({ title: 'Launch', description: 'A calm launch', start: '2026-12-31 18:00', place: 'Here' })[n] ?? '', getChannel: () => null, getInteger: () => 60 },
    channel: { id: 'c1' },
  });
  await eventsHandlers.event(ev, { lang: 'en' });
  deferredBeforeNetwork(ev);
  const list = orderFake({ guild: { id: 'g1', scheduledEvents: { async fetch() { list.order.push('network'); return new Map(); } } } });
  await eventsHandlers.events(list, { lang: 'en' });
  deferredBeforeNetwork(list, false);
});

test('scanner: every network call in commands and core flows has a defer before it', () => {
  const NETWORK = [
    /\bscoreSite\s*\(/, /\bcurrentRoadmap\s*\(/, /\bpostRelease\s*\(/, /\bpostBuildingCard\s*\(/,
    /\bdigestNow\s*\(/, /\bweeklyNow\s*\(/, /\breadStats\s*\(/, /\bwallSites\s*\(/,
    /\bapi\.(?:me|exchange|unlink)\s*\(/, /\bsite\.(?:build|upgrade)\s*\(/,
    /\bloadKnowledge\s*\(/, /\baskAssistant\s*\(/, /\bcheckSetup\s*\(/, /\bopenThread\s*\(/,
    /\bscheduledEvents\.(?:create|fetch)\s*\(/, /\bchannels\.create\s*\(/, /\bthreads\.create\s*\(/,
    /\bchannel\.send\s*\(/, /\binteraction\.user\.send\s*\(/, /\bfetchOwner\s*\(/, /\bmembers\.fetch\s*\(/,
    /\bbuildTranscript\s*\(/, /\bcreateTicket\s*\(/, /\bendGiveaway\s*\(/, /\bensureSelfRoles\s*\(/,
    /\btoggleSelfRole\s*\(/, /\bensureToggleRole\s*\(/, /\bfetchRole\s*\(/,
    /\bsubmitApplication\s*\(/, /\bdecideApplication\s*\(/,
  ];
  const MARK = [/\bdeferFirst\s*\(/, /\bdeferReply\s*\(/, /\.deferUpdate\s*\(/];
  const ALLOWED = new Set([
    'src/features/briefs.js:openThread', 'src/features/link.js:refreshLink',
    'src/commands/live.js:wallSites', 'src/commands/giveaway.js:timers',
  ]);
  const strip = (src) => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  const functionsOf = (src) => {
    const out = [];
    const re = /^(?:export\s+)?(?:async\s+)?function\s+(\w+)\s*\(/gm;
    let m;
    while ((m = re.exec(src))) {
      const start = src.indexOf('{', m.index);
      if (start < 0) continue;
      let depth = 0;
      let end = src.length;
      for (let i = start; i < src.length; i += 1) {
        if (src[i] === '{') depth += 1;
        else if (src[i] === '}') {
          depth -= 1;
          if (depth === 0) { end = i + 1; break; }
        }
      }
      out.push({ name: m[1], body: src.slice(start, end) });
    }
    return out;
  };
  const violations = (src) => {
    const bad = [];
    for (const fn of functionsOf(strip(src))) {
      let firstNet = Infinity;
      for (const re of NETWORK) {
        const m = re.exec(fn.body);
        if (m && m.index < firstNet) firstNet = m.index;
      }
      if (firstNet === Infinity) continue;
      let firstDefer = Infinity;
      for (const re of MARK) {
        const m = re.exec(fn.body);
        if (m && m.index < firstDefer) firstDefer = m.index;
      }
      if (firstDefer >= firstNet) bad.push(fn.name);
    }
    return bad;
  };
  const sampleBad = `async function newNetworkCommand(interaction) { const r = await scoreSite('https://a.example'); return interaction.reply({ content: '' + r.score }); }`;
  assert.deepEqual(violations(sampleBad), ['newNetworkCommand'], 'scanner missed a new networked command');
  const sampleGood = `async function newNetworkCommand(interaction) { await deferFirst(interaction, { ephemeral: true }); const r = await scoreSite('https://a.example'); return interaction.editReply({ content: '' + r.score }); }`;
  assert.deepEqual(violations(sampleGood), []);

  const files = [
    ...fs.readdirSync(path.join(ROOT, 'src/commands')).filter((n) => n.endsWith('.js')).map((n) => `src/commands/${n}`),
    'src/features/flow.js', 'src/features/link.js', 'src/features/briefs.js', 'src/features/tickets.js', 'src/features/interactions.js',
  ];
  const failures = [];
  for (const file of files) {
    const src = fs.readFileSync(path.join(ROOT, file), 'utf8');
    for (const name of violations(src)) {
      if (!ALLOWED.has(`${file}:${name}`)) failures.push(`${file}:${name}`);
    }
  }
  assert.deepEqual(failures, [], `network call before defer in: ${failures.join(', ')}`);
});

test('i18n failure copy names a next step in English and German', () => {
  for (const lang of ['en', 'de']) {
    for (const key of ['common.somethingWrong', 'link.notReady', 'suggest.failed', 'giveaway.postFailed']) {
      assert.ok(t(lang, key).length > 10, `${lang}:${key}`);
    }
    assert.ok(t(lang, 'common.somethingWrong').includes(nextStep(lang)), `${lang}: somethingWrong has no next step`);
    for (const key of ['retry', 'link', 'setup', 'channel', 'command']) {
      assert.ok(nextStep(lang, key).length > 5, `${lang}: network.next.${key}`);
    }
    const stepMark = lang === 'de' ? /Nächster Schritt:/ : /Next step:/;
    for (const key of ['score.failFetch', 'score.timeout', 'score.tooBig', 'score.notHtml']) {
      assert.match(t(lang, key), stepMark, `${lang}: ${key} has no next step`);
    }
  }
});

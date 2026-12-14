// v1.32.0: the slowest command of the last hour, on /health. No Discord, no
// network: the counters and the card are built in memory.

import test from 'node:test';
import assert from 'node:assert/strict';

import { createStats } from '../src/features/stats.js';
import { healthSpec } from '../src/features/health.js';
import { strings } from '../src/i18n.js';
import { buildPanelPayload } from '../src/ui/panel.js';

const json = (value) => JSON.parse(JSON.stringify(value));

test('the slowest command of the hour is named, with how often it ran', () => {
  const stats = createStats();
  assert.equal(stats.speed().hour, null, 'no replies, no slowest name');
  for (const ms of [40, 60, 55]) stats.timing('/score', ms);
  stats.timing('/health', 900);
  const speed = stats.speed();
  assert.equal(speed.hour.name, '/health');
  assert.equal(speed.hour.ms, 900);
  assert.equal(speed.hour.count, 1);
  // p50 and p95 still describe every reply, not just the slowest name.
  assert.equal(speed.count, 4);
  assert.equal(speed.p50, 55);
});

test('/health shows the slowest line, and says nothing when the hour is quiet', () => {
  const stats = createStats();
  for (const ms of [30, 30, 1200]) stats.timing('/score', ms);
  const view = { speed: stats.speed(), cache: null };
  const body = JSON.stringify(json(buildPanelPayload(healthSpec('en', view), 0, null)));
  assert.ok(body.includes('/score'), 'no command name');
  assert.ok(body.includes('1200 ms'), 'no time');
  assert.match(body, /Slowest this hour/);

  const quiet = JSON.stringify(json(buildPanelPayload(healthSpec('en', { speed: createStats().speed() }), 0, null)));
  assert.doesNotMatch(quiet, /Slowest this hour/, 'a quiet hour must not invent a name');
});

test('the slowest line exists in both languages', () => {
  for (const lang of ['en', 'de']) {
    assert.equal(typeof strings[lang].health.slowest, 'string', `${lang} is missing health.slowest`);
    assert.ok(strings[lang].health.slowest.includes('{name}'), `${lang}: no name placeholder`);
    const view = { speed: { count: 3, p50: 20, p95: 40, hour: { name: '/score', ms: 800, count: 3 } } };
    const body = JSON.stringify(json(buildPanelPayload(healthSpec(lang, view), 0, null)));
    assert.ok(body.includes('/score'), `${lang}: no command name`);
    assert.ok(!body.includes('{name}'), `${lang}: a placeholder was left`);
  }
});

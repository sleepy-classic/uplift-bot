// Piece B1 (v1.32.0): before and after pictures on the build and upgrade cards.
import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeUpgrade } from '../src/features/site-build.js';
import { buildCard, upgradeCard } from '../src/features/flow.js';
import { buildPanelPayload, page } from '../src/ui/panel.js';

const A = 'https://image.thum.io/get/width/800/https://a.example';
const B = 'https://image.thum.io/get/width/800/https://b.example';

test('normalizeUpgrade keeps real picture links only', () => {
  const both = normalizeUpgrade({ before: 40, after: 88, beforeImage: A, afterImage: B });
  assert.equal(both.ok, true);
  assert.equal(both.beforeImage, A);
  assert.equal(both.afterImage, B);
  assert.equal(both.before, 40);
  assert.equal(both.after, 88);
  const one = normalizeUpgrade({ before: 40, after: 88, afterImage: B });
  assert.equal(one.beforeImage, '');
  assert.equal(one.afterImage, B);
  const bad = normalizeUpgrade({ beforeImage: 'javascript:alert(1)', afterImage: 'not a link' });
  assert.equal(bad.beforeImage, '');
  assert.equal(bad.afterImage, '');
  const plain = normalizeUpgrade({ before: 40, after: 88 });
  assert.equal(plain.beforeImage, '');
  assert.equal(plain.afterImage, '');
});

test('the upgrade card shows both pictures in order, one, or none', () => {
  const both = upgradeCard('en', { before: 40, after: 88, facts: 3, pictures: 2, resultUrl: 'https://uplift.example/r', beforeImage: A, afterImage: B });
  assert.deepEqual(both.pages[0].gallery, [A, B]);
  const one = upgradeCard('en', { before: 40, after: 88, afterImage: B });
  assert.deepEqual(one.pages[0].gallery, [B]);
  const none = upgradeCard('en', { before: 40, after: 88 });
  assert.equal(none.pages[0].gallery, null);
  // A bad link changes nothing: the card is the same as today.
  assert.deepEqual(upgradeCard('en', { before: 40, after: 88, beforeImage: 'bad' }), none);
  assert.deepEqual(JSON.stringify(buildPanelPayload(none, 0, null)), JSON.stringify(buildPanelPayload(upgradeCard('en', { before: 40, after: 88 }), 0, null)));
});

test('the build card shows both pictures in order, one, or none', () => {
  const both = buildCard('en', { style: 'quiet', about: 'A shop' }, { name: 'shop', pages: 5, previewUrl: 'https://uplift.example/p', beforeImage: A, afterImage: B });
  assert.deepEqual(both.pages[0].gallery, [A, B]);
  const one = buildCard('en', { style: 'quiet' }, { name: 'shop', beforeImage: A });
  assert.deepEqual(one.pages[0].gallery, [A]);
  const none = buildCard('en', { style: 'quiet' }, { name: 'shop' });
  assert.equal(none.pages[0].gallery, null);
});

test('the panel gallery takes a direct https link and still takes a local art key', () => {
  const payload = buildPanelPayload(
    upgradeCard('en', { before: 40, after: 88, resultUrl: 'https://uplift.example/r', beforeImage: A, afterImage: B }),
    0,
    null,
  );
  const text = JSON.stringify(payload);
  assert.equal(text.includes(A), true);
  assert.equal(text.includes(B), true);
  assert.equal(text.indexOf(A) < text.indexOf(B), true);
  const local = buildPanelPayload({ lang: 'en', pages: [page({ title: 'Badges', gallery: ['header'] })] }, 0, null);
  const first = JSON.parse(JSON.stringify(local.components[0]));
  assert.equal(first.type, 17);
  assert.equal(JSON.stringify(local).includes('"type":12'), true);
  // The gold accent stays, and no emoji or box characters enter the card.
  const json = JSON.stringify(payload.components[0]);
  assert.equal(json.includes('"accent_color":15128248'), true);
  // The bot's own slash mark U+2571 is part of the card design; nothing else is allowed.
  const marks = /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2500}-\u{257F}]/gu;
  const found = [...new Set(json.match(marks) ?? [])].filter((mark) => mark !== '\u2571');
  assert.deepEqual(found, [], `forbidden marks: ${found.join(' ')}`);
  assert.equal(/[\u{1F6D0}\u{262F}\u{271D}\u{2625}\u{2626}]/u.test(json), false);
});

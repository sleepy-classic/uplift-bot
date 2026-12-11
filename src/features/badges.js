// v1.12.0: the badges of a member, from real data only.
// Every rule reads one fact that the bot already has: the join date, the linked
// account, the sites and builds behind that account, and the boost.
// A badge is never invented: no fact, no badge.
// Earned badges are written to the store, which lives in DATA_DIR, so a restart
// does not take one away.

export const BADGE_KEYS = ['early', 'firstSite', 'firstBuild', 'linked', 'booster', 'tenSites'];

// The order of the three that go on the card: the hardest first.
export const BADGE_ORDER = ['tenSites', 'early', 'firstSite', 'firstBuild', 'linked', 'booster'];

export const TOP_BADGES = 3;

// The three chip pictures, one for each place on the card: ring, chevron,
// diamond. Rank first, so the row always shows three different chips.
export const BADGE_CHIPS = ['badge1', 'badge2', 'badge3'];

const WEEK = 7 * 86_400_000;

// The facts in, the badges out. A missing fact is false, never true.
export function badgeRules({
  joinedAt = null,
  guildCreatedAt = null,
  sites = 0,
  builds = 0,
  linked = false,
  boosting = false,
} = {}) {
  const siteCount = Math.max(0, Number(sites) || 0);
  const buildCount = Math.max(0, Number(builds) || 0);
  const joined = Number(joinedAt);
  const created = Number(guildCreatedAt);
  const early = Number.isFinite(joined) && Number.isFinite(created) && joined > 0 && created > 0 && joined - created < WEEK;

  return {
    early,
    firstSite: siteCount >= 1,
    firstBuild: buildCount >= 1,
    linked: Boolean(linked),
    booster: Boolean(boosting),
    tenSites: siteCount >= 10,
  };
}

// The earned keys, in one stable order.
export function earnedBadges(facts = {}) {
  const earned = badgeRules(facts);
  return BADGE_KEYS.filter((key) => earned[key]);
}

// What the member has now: the earned ones and the ones the store kept.
export function allBadges(earned = [], stored = {}) {
  const kept = stored && typeof stored === 'object' ? Object.keys(stored) : [];
  const keys = new Set([...(earned ?? []), ...kept]);
  return BADGE_KEYS.filter((key) => keys.has(key));
}

// The three that go on the card as pictures.
export function topBadges(keys = [], count = TOP_BADGES) {
  const list = Array.isArray(keys) ? keys : [];
  return BADGE_ORDER.filter((key) => list.includes(key)).slice(0, Math.max(0, count));
}

// The chips for the gallery: one picture per place, in the order of the card.
export function badgePictures(keys = [], count = TOP_BADGES) {
  return BADGE_CHIPS.slice(0, Math.min(Math.max(0, count), topBadges(keys, count).length));
}

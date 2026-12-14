// English texts, part 33 (v1.31.0): the one-tap site check and the reply time
// of the health card.
export default {
  quick: {
    title: 'Check my site',
    modalTitle: 'Check a site',
    modalLabel: 'The link of the page',
    modalHint: 'https://your-site.com',
    score: 'Score',
    fix: 'Fix this first',
    passes: 'Passed checks',
    host: 'Site',
    nothing: 'Nothing to fix. The page passes every check.',
    again: 'Check again',
    audit: 'Every check',
    back: 'Back',
    openSite: 'Open the page',
    auditTitle: 'Every check',
    auditIntro: 'All ten checks of {host}, with the points each one carries.',
    checks: 'Checks',
    recentTitle: 'Checked lately',
    recentIntro: 'The last checks in this server.',
    noRecent: 'No check yet. Yours is the first.',
    cachedFor: 'Read {seconds} seconds ago, from the cache. No new read.',
    fresh: 'Read now. The score is kept for five minutes.',
    footer: 'Free score · ten checks',
  },
  health: {
    speed: 'Reply time',
    speedLine: 'p50 {p50} · p95 {p95} · {count} replies',
    cache: 'Cache',
    cacheLine: '{hits} hits · {misses} misses · {rate}%',
  },
  support: {
    checkNow: 'Check now',
  },
};

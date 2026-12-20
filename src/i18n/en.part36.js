// v1.33.0: every failure says what happened and one next step, in both languages.
const F = {
  title: 'That did not work',
  nextLabel: 'What to do',
  retry: 'Try again',
  retryInOne: 'Next step: try again in a minute.',
  retryInSeconds: 'Next step: try again in {seconds} seconds.',
  retryInSecondOne: 'Next step: try again in 1 second.',
  retryIn: 'Next step: try again in {minutes} minutes.',
  generic: {
    what: 'Something went wrong on my side.',
    next: 'Next step: try again in a minute. Use /help to find the command.',
  },
  address: {
    what: 'The site address is missing or not a full link.',
    next: 'Next step: enter a full link that starts with https://, like https://example.com.',
  },
  build: {
    what: 'The site build did not finish.',
    next: 'Next step: try again in a minute.',
  },
  upgrade: {
    what: 'The site upgrade did not finish.',
    next: 'Next step: try again in a minute.',
  },
  modelLimit: {
    what: 'The assistant hit its question limit for now.',
    next: 'Next step: try again in a minute.',
  },
  assistantMember: {
    what: 'You hit the assistant limit for this hour.',
    next: 'Next step: try again in a minute.',
  },
  assistantServer: {
    what: 'The assistant hit its question limit for today.',
    next: 'Next step: try again tomorrow.',
  },
  rateLimit: {
    what: 'The site hit its request limit for now.',
    next: 'Next step: try again in a minute.',
  },
  checkLimit: {
    what: 'You hit the check limit for now.',
    next: 'Next step: try again in a minute.',
  },
  siteBusy: {
    what: 'The site is busy right now.',
    next: 'Next step: try again in a minute.',
  },
  noKey: {
    what: 'The site connection is not set up yet.',
    next: 'Next step: ask an admin to finish the site connection.',
  },
  siteTimeout: {
    what: 'I could not read the page because it did not answer within 20 seconds.',
    next: 'Next step: try again in a minute.',
  },
  siteLogin: {
    what: 'The page is behind a login, so I could not read it.',
    next: 'Next step: send a public page link, or open the site and paste the link there.',
  },
  siteNotFound: {
    what: 'That site is not on the wall.',
    next: 'Next step: run /wall to see the current sites, or add yours with /score.',
  },
  siteFetch: {
    what: 'I could not load that page.',
    next: 'Next step: check the link and try again.',
  },
  siteBody: {
    what: 'That page sent an answer I could not read.',
    next: 'Next step: check the link and try again in a minute.',
  },
  siteHttp: {
    what: 'The site refused that request.',
    next: 'Next step: check the link and try again in a minute.',
  },
  siteHtml: {
    what: 'That link did not return a web page.',
    next: 'Next step: check the link and try again.',
  },
  siteTooBig: {
    what: 'The page is too big to check.',
    next: 'Next step: try a smaller page or check the link again.',
  },
  freeSites: {
    what: 'The free plan holds {count} site draft a month, and that draft is already used.',
    next: 'Next step: pick a paid plan in your saved brief thread, or try again next month.',
  },
  planLimit: {
    what: 'Your plan holds {count} site drafts a month, and the limit is reached.',
    next: 'Next step: pick a bigger plan in your saved brief thread, or try again next month.',
  },
  wrongLanguage: {
    what: 'That language is not supported here.',
    next: 'Next step: use /language and pick English or German.',
  },
  expired: {
    what: 'This button or form is too old, so nothing changed.',
    next: 'Next step: run the command again. Use /help to find it.',
  },
  briefExpired: {
    what: 'This brief is no longer saved, so the plan did not change.',
    next: 'Next step: run /brief and make a new brief.',
  },
  wallExpired: {
    what: 'This wall page is too old, so the buttons no longer work.',
    next: 'Next step: run /wall again to get fresh buttons.',
  },
  checkExpired: {
    what: 'This check button is too old, so I cannot check that page again.',
    next: 'Next step: run /score with the link again.',
  },
  announceExpired: {
    what: 'This preview is too old, so nothing was posted.',
    next: 'Next step: run /announce again.',
  },
  ticketExpired: {
    what: 'This ticket form is too old, so nothing was sent.',
    next: 'Next step: open a new ticket with /support.',
  },
  permissionPost: {
    what: 'I cannot post in that channel because I am missing permission.',
    next: 'Next step: ask a server admin to give me Send Messages in that channel.',
  },
  permissionCommand: {
    what: 'You are missing the permission for that.',
    next: 'Next step: ask a server admin to give it to you.',
  },
};

export default {
  failures: F,
  common: {
    somethingWrong: `${F.generic.what} ${F.generic.next}`,
    expired: `${F.expired.what} ${F.expired.next}`,
    hurry: `${F.checkLimit.what} Next step: try again in {seconds} seconds.`,
    needPerm: `You are missing the **{perm}** permission for that. Next step: ask a server admin to give it to you.`,
    needBotPerm: `I am missing the **{perm}** permission for that. Next step: ask a server admin to give it to me.`,
    noChannelPerm: 'I cannot change that channel because I am missing permission. Next step: ask a server admin to check my channel permissions.',
  },
  assistant: {
    limit: {
      member: `${F.assistantMember.what} Next step: try again in {minutes} minutes.`,
      server: `${F.assistantServer.what} ${F.assistantServer.next}`,
    },
  },
  site: {
    noKey: F.noKey.what,
    timeout: `${F.siteTimeout.what} ${F.siteTimeout.next}`,
    busy: `${F.siteBusy.what} ${F.siteBusy.next}`,
    fetch: `${F.siteFetch.what} ${F.siteFetch.next}`,
    body: `${F.siteBody.what} ${F.siteBody.next}`,
    http: `${F.siteHttp.what} ${F.siteHttp.next}`,
  },
  score: {
    badUrl: F.address.what,
    failFetch: `${F.siteFetch.what} ${F.siteFetch.next}`,
    timeout: `${F.siteTimeout.what} ${F.siteTimeout.next}`,
    tooBig: `${F.siteTooBig.what} ${F.siteTooBig.next}`,
    notHtml: `${F.siteHtml.what} ${F.siteHtml.next}`,
  },
  build: {
    failed: 'The build did not finish',
  },
  upgrade: {
    failed: 'The upgrade did not finish',
    badUrl: F.address.what,
  },
  language: {
    invalid: `${F.wrongLanguage.what} ${F.wrongLanguage.next}`,
    cannotChange: 'Only a server admin can change the language. Next step: ask a server admin to set it with /language.',
  },
  brief: {
    limit: `${F.freeSites.what} ${F.freeSites.next}`,
    gone: `${F.briefExpired.what} ${F.briefExpired.next}`,
  },
  wall: {
    notFound: `${F.siteNotFound.what} ${F.siteNotFound.next}`,
    expired: `${F.wallExpired.what} ${F.wallExpired.next}`,
  },
  flow: {
    expired: `${F.expired.what} ${F.expired.next}`,
  },
  ticketForm: {
    expired: `${F.ticketExpired.what} ${F.ticketExpired.next}`,
    link: {
      bad: `${F.address.what} ${F.address.next}`,
    },
  },
  announcePreview: {
    expired: `${F.announceExpired.what} ${F.announceExpired.next}`,
  },
  dm: {
    slow: `${F.rateLimit.what} Next step: try again in {minutes} minutes.`,
    fail: `${F.siteFetch.what} ${F.siteFetch.next}`,
  },
  link: {
    notReady: F.noKey.what,
  },
  room: {
    again: 'You hit the check limit for this link: it was checked in the last 24 hours and scored {score}/100. Next step: try again in {hours} hours.',
  },
};

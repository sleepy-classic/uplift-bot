// v1.31.0: plain failure words and one next step for deferred network replies.
export default {
  common: {
    somethingWrong: 'The command could not finish that step. Next step: try again in a minute.',
  },
  network: {
    next: {
      retry: 'Next step: try again in a minute.',
      link: 'Next step: check the link and run the command again.',
      setup: 'Next step: ask an admin to finish the bot setup.',
      channel: 'Next step: check my permissions in this channel and try again.',
      command: 'Next step: run the command again.',
    },
    failedTitle: 'That did not work',
    fallback: 'The command could not finish the step.',
  },
  score: {
    failFetch: 'I could not load that page: {error} Next step: check the link and try again.',
    timeout: 'The page took too long to answer. Next step: try again in a minute.',
    tooBig: 'The page is too big to check (over 3 MB). Next step: check the page size and try a smaller page.',
    notHtml: 'That link did not return an HTML page. Next step: check the link and try again.',
  },
  live: {
    failLine: 'The live numbers did not answer. Next step: try again in a minute.',
  },
  roadmap: {
    live: {
      noCopy: 'I cannot read the list right now. Next step: try again in a minute.',
      stale: 'I could not read the list just now. This is the last good copy, read {when} ago. Next step: try again in a minute.',
    },
  },
  welcomeVariants: {
    testFail: 'I could not send a DM to you.',
  },
  suggest: {
    failed: 'I could not post the suggestion in that channel.',
  },
  giveaway: {
    postFailed: 'I could not post the giveaway card in this channel.',
  },
};

// English texts, part 21 (v1.22.0): the roadmap follows the repo.
export default {
  roadmap: {
    live: {
      intro: 'The list from the repo.',
      stale: 'I could not read the list just now. This is the last good copy, read {when} ago.',
      noCopy: 'I cannot read the list right now. Nothing here would be real, so I show nothing.',
      empty: '-',
      more: 'Show more',
      next: 'In the next version',
      building: 'Being built now',
      owner: 'Waiting for you',
      planned: 'Planned',
      plannedCount: 'Planned ({shown} of {total})',
      buildingIntro: 'The open pull requests in the repo.',
      posted: 'The "Being built now" list is in #roadmap.',
      unchanged: 'The list has not changed. I posted nothing.',
      emptyList: 'No open pull request. I posted nothing.',
      noChannel: 'No `#roadmap` room: the card could not go out.',
      noCopyPost: 'I have no copy of the list yet. I posted nothing.',
    },
  },
  release: {
    items: {
      v1220: {
        l1: 'The bot reads the open issues and the open pull requests of the shop repo every ten minutes and keeps a small copy.',
        l2: '`/roadmap` shows "In the next version", "Being built now", "Waiting for you" and "Planned", straight from that copy.',
        l3: 'When the read fails, the card keeps the last good copy and says when it was last read. With no copy it says the list cannot be read right now.',
        l4: 'A new option on `/announce` posts the "Being built now" list in #roadmap. It posts nothing when the list has not changed.',
        l5: 'Every line is the number, a short title, and the label or the version. "Planned" shows ten lines and a button for more.',
        l6: 'The command count stays 81.',
      },
    },
  },
};

// English texts, part 28 (v1.27.0): the live site at boot, /knowledge and /start.
export default {
  help: {
    commands: {
      start: { example: '/start', note: 'The front door: four links to the site and two doors inside Discord.' },
      knowledge: {
        example: '/knowledge',
        note: 'Staff only. Reads the site again now and shows where each page came from.',
      },
    },
  },
  start: {
    title: 'Uplift',
    intro: 'Better web pages for small shops. Free to look.',
    ask: 'The four things I do',
    button: {
      check: 'Check my site',
      best: 'Best this week',
      wall: 'The wall',
      help: 'Get help',
      tickets: 'My tickets',
      site: 'The site',
      what: 'What can you do?',
      back: 'Back',
    },
    what: {
      title: 'What can you do?',
      intro: 'Four things, in plain words.',
      list: 'The four things',
      line1: 'Check your site: a score out of 100, and the three things to fix first.',
      line2: 'Build it again in one of the styles, or look at a demo before you decide.',
      line3: 'The first check is free. Premium is 24.99 EUR a month, Max 49.99 EUR, the code alone 19 EUR.',
      line4: 'Ask me here, or open a ticket and a person reads it.',
      nextLabel: 'Next step',
      next: 'Press "Check my site", or open a ticket. A person answers within a day.',
    },
    tickets: {
      title: 'My tickets',
      found: 'Your ticket is here: {channel}. Say what you need there.',
      none: 'You have no ticket open. A ticket is a private room with the team.',
    },
  },
  knowledge: {
    title: 'The knowledge file',
    intro: 'I read the site again, just now. This is what I answer from.',
    counts: 'Where the pages come from',
    countsLine: '{live} from the live site, {cached} from the saved copy, {builtin} built-in.',
    lastGood: 'Last good read',
    page: 'Page, source and size',
    failed: 'Pages that did not answer',
    none: 'None.',
    live: 'live',
    cached: 'saved',
    builtin: 'built-in',
    notStaff: 'Only staff may read the site again.',
  },
  release: {
    items: {
      v1270: {
        l1: 'At boot the bot reads the real site pages once, with a short timeout, and answers from those words.',
        l2: 'A 404, a slow page or no network keeps the built-in copy and leaves a note. The bot always starts.',
        l3: '`/knowledge` (staff) reads the site again without a restart and names the source, the size and the last good read.',
        l4: 'The last good copy waits on disk, so the next start begins with it.',
        l5: '`/start` is the front door: one gold card and rows of two buttons to the site, the wall and a ticket.',
        l6: 'Two commands are new, so the count is 85.',
      },
    },
  },
};

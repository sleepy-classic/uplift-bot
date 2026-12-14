// The one file the support assistant knows Uplift from.
// Edit the facts here, not the prompt: the prompt only wraps them with rules.
// Every line is taken from the Uplift site or from what the bot really does.

export const SITE_URL = 'https://uplift-nro00c.freebuff.site';

export const FACTS = {
  // What Uplift does, in the order a customer meets it.
  product: {
    oneLine:
      "Uplift checks a website, shows the problems, rebuilds the page in the customer's own brand, and then the customer picks a style.",
    steps: [
      'Send one public link. The bot reads the page once. No account, no card.',
      'Read the score out of 100 and the list of problems, in plain words.',
      'Say yes to a rebuild. Your words, links and images stay. The page is rebuilt in your own brand.',
      'Pick a style and keep the code: one HTML file, no scripts, no trackers, no lock-in.',
    ],
    who: 'Small shops, freelancers, agencies and clubs. Anyone who keeps their own page and wants it better without a redesign bill.',
    doesNot: 'Uplift does not publish your page, does not host it and does not change your old page. It reads the page to check it, and the new file is yours to download.',
  },

  // The price wording. Use these words, never a different number.
  price: {
    line: 'Free to look. Premium is 24.99 € a month for 5 sites, Max 49.99 € for unlimited sites, and the code alone is 19 €.',
    look: 'The audit, the fix list and the demos are free. No account and no card.',
    keep: 'Premium includes 5 sites a month and the code. Max has no site limit. The code alone is 19 € for one site.',
    beta: 'There is no checkout in Discord. Write to signtouplift@gmail.com and a person answers.',
    never: 'No yearly fee. Premium and Max run month by month; the code alone is one payment.',
  },

  // What the score means, for the bot and for the site.
  audit: {
    bot: 'The bot scores a page out of 100. Ten checks, each with its own weight: HTTPS 10, title 12, meta description 10, phone viewport 10, page language 8, image alt text 12, one main heading 10, heading order 10, form labels 8, page weight 10.',
    meaning: [
      '90 and more: great work, nothing big to fix.',
      '70 to 89: solid, a few things left.',
      '45 to 69: a start. Fix the list and go again.',
      'Under 45: much to do. Start with the top three.',
    ],
    site: 'The site runs twelve checks on every page, rules only and no model: it adds links on the page, enough text and content without JavaScript to the ten the bot uses.',
    time: 'About ten seconds for the site, under a minute for the bot.',
    allGood: 'A page can reach 100. Then every check passes and there is nothing to fix.',
  },

  // The seven styles. The four main directions are the ones the site and /theme show.
  styles: {
    count: 7,
    shown: [
      { name: 'Quiet', line: 'Calm, warm, one light. Cream paper, dark ink, one gold thread.' },
      { name: 'Editorial', line: 'Big serif headline over a narrow column, tight grid.' },
      { name: 'Noir', line: 'Near black ground, high contrast, one sharp accent.' },
      { name: 'Soft', line: 'Warm light paper, soft corners, low contrast, easy to read.' },
    ],
    note: 'Seven styles in total. The four main directions above are on the site and in /theme; the full set is on the site under Designs.',
  },

  // The three demo shops and their links.
  demos: [
    { name: 'Bäckerei Sommer', what: 'Bakery, warm cream', path: '/demos/sommer/' },
    { name: 'Elektro Meyer', what: 'Electrical trade, steel and signal', path: '/demos/meyer/' },
    { name: 'Nora Feld', what: 'Photography, quiet paper', path: '/demos/feld/' },
  ],

  // The waitlist on the site.
  waitlist: {
    where: 'The waitlist is on the site, in the Waitlist section.',
    what: 'Leave an email and Uplift writes once, when the next piece is ready.',
    line: 'The upgrade is live. More comes next.',
  },

  // How the Discord server works.
  server: {
    channels: [
      '#welcome — the first card a new member sees.',
      '#rules — short and simple.',
      '#announcements — news from the team.',
      '#show-your-site — post your link and get a score.',
      '#design-talk — type, layout, colour.',
      '#help — questions. Answers in under a day.',
      '#bugs — something broken.',
      '#general — everything else, with the ping role.',
      '#applications — staff applications.',
      '#mod-log — staff only.',
    ],
    commands: [
      '/score <link> — the score out of 100 and what to fix.',
      '/audit <link> — all ten checks, ticked or crossed.',
      '/compare <link> — what Uplift would change.',
      '/theme — the four Uplift designs. /demos — the three examples. /price — the price.',
      '/support — the help panel with categories, ten questions and a person.',
      '/ask <question> — a private answer from this assistant.',
      '/ticket — a private room with the team. /close — closes it.',
      '/language — English or German per server.',
    ],
    tone: 'The server is friendly and small. Be kind, no spam, no invite links.',
  },
};

export const CHANNELS = FACTS.server.channels;
export const COMMANDS = FACTS.server.commands;

// The block the assistant reads. Plain text, one fact per line.
export function knowledgeText() {
  const lines = [
    'ABOUT UPLIFT',
    FACTS.product.oneLine,
    ...FACTS.product.steps.map((step) => `- ${step}`),
    `Who it is for: ${FACTS.product.who}`,
    FACTS.product.doesNot,
    '',
    'PRICE',
    `Line: ${FACTS.price.line}`,
    `Look: ${FACTS.price.look}`,
    `Keep: ${FACTS.price.keep}`,
    FACTS.price.beta,
    FACTS.price.never,
    '',
    'THE SCORE',
    FACTS.audit.bot,
    ...FACTS.audit.meaning.map((line) => `- ${line}`),
    FACTS.audit.site,
    `Time: ${FACTS.audit.time}`,
    FACTS.audit.allGood,
    '',
    'THE STYLES',
    `Seven styles in total (${FACTS.styles.count}).`,
    ...FACTS.styles.shown.map((style) => `- ${style.name}: ${style.line}`),
    FACTS.styles.note,
    '',
    'THE THREE DEMOS',
    ...FACTS.demos.map((demo) => `- ${demo.name} (${demo.what}): ${SITE_URL}${demo.path}`),
    '',
    'THE WAITLIST',
    `${FACTS.waitlist.where} ${FACTS.waitlist.what} The heading on the site is "${FACTS.waitlist.line}".`,
    '',
    'THE DISCORD SERVER',
    ...FACTS.server.channels.map((line) => `- ${line}`),
    ...FACTS.server.commands.map((line) => `- ${line}`),
    `Tone: ${FACTS.server.tone}`,
    '',
    `THE SITE: ${SITE_URL}`,
  ];
  return lines.join('\n');
}

// One flat list of the facts a test can check one by one.
export function knowledgeFacts() {
  return [
    SITE_URL,
    FACTS.price.line,
    '24.99 €',
    '49.99 €',
    '19 €',
    'free',
    ...FACTS.demos.map((demo) => demo.name),
    ...FACTS.demos.map((demo) => `${SITE_URL}${demo.path}`),
    ...FACTS.styles.shown.map((style) => style.name),
    'Seven styles',
    ...CHANNELS,
    ...COMMANDS,
  ];
}

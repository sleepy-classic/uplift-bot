// What the Uplift site and this bot really say, page by page (v1.26.0).
// Every line is copied from a page of the site or from a card of the bot.
// No price, time, limit or promise lives anywhere else.
// The German words sit next to the English ones, so one search serves both.
export default [
  {
    id: 'home',
    url: '/',
    title: 'The home page',
    tags: 'home start uplift paste site better audit free beta leipzig shop startseite seite eingeben kostenlos pruefen',
    quote: 'Paste your site. Get a better one.',
    lines: [
      'Send one public link. The home page checks it at once: no sign-up, no card.',
      '12 checks on every page, rules only and no model.',
      'Free to look while the beta runs. Made in Leipzig.',
    ],
  },
  {
    id: 'ai',
    url: '/ai/',
    title: 'AI chat',
    tags: 'ai chat generated model writer ki schreiben text seite entwerfen',
    quote: 'AI answers are generated. The audit and the demos are the source of truth.',
    lines: [
      'The AI chat on the site writes a page from your words.',
      'The site says it itself: AI answers are generated, and the audit and the demos are the source of truth.',
      'For a score from rules alone, send the link here with /score.',
    ],
  },
  {
    id: 'build',
    url: '/build/',
    title: 'The builder',
    tags: 'build builder whole site six pages stylesheet script neu bauen ganze seite sechs',
    quote: 'One sentence. A whole site.',
    lines: [
      'Say what the business is. Uplift builds six real pages, a stylesheet and a small script.',
      'You look at it, change it and keep it.',
    ],
  },
  {
    id: 'best',
    url: '/best',
    title: 'Best of the week',
    tags: 'best week weekly ranking gain visits besucher woche beste gewinner',
    quote: 'Real upgrades from the last seven days. Ranked by score gain first, then by visits.',
    lines: [
      'Every number on that page comes from the wall.',
      'A new account gets one free published site.',
    ],
  },
  {
    id: 'wall',
    url: '/wall',
    title: 'The wall',
    tags: 'wall demos examples before after wand vorher nachher beispiele',
    quote: 'Real small-shop pages, rebuilt by Uplift. See the score they started with and the page they kept.',
    lines: [
      'Each entry shows the old page and the page the shop kept.',
      'The wall lives on the site and in /wall here.',
    ],
  },
  {
    id: 'price',
    url: '/#price',
    title: 'The price',
    tags: 'price cost euro free pay buy subscription first check trial preis kostet kosten teuer guenstig gratis erste pruefung bezahlen kaufen monatlich',
    quote: 'Free to look. Premium 24.99 € a month, Max 49.99 €, the code alone 19 €.',
    lines: [
      'The audit, the fix list and the demos are free: no account, no card.',
      'Premium is 24.99 € a month for 5 sites, code included. Max is 49.99 € a month for unlimited sites.',
      'The code alone is 19 € for one site, paid once.',
      'There is no checkout in Discord. Write to signtouplift@gmail.com.',
    ],
  },
  {
    id: 'score',
    url: '/#check',
    title: 'The score',
    tags: 'score points check audit result failing fix punkte bewertung ergebnis fehler beheben',
    quote: '12 checks on every page. Rules only, no model.',
    lines: [
      'The bot scores a page out of 100 over ten checks, each with a fixed weight.',
      'The site adds two: links on the page and enough text without JavaScript.',
      'About ten seconds on the site, under a minute for the bot.',
      '90 and up is great. 70 to 89 is solid. 45 to 69 is a start. Under 45, fix the top three first.',
    ],
  },
  {
    id: 'commands',
    url: '/',
    title: 'The commands here',
    tags: 'commands command help welche befehle hilfe frage question ask score audit compare theme demos',
    quote: '/score <link> — the score out of 100 and what to fix.',
    lines: [
      '/audit shows all ten checks, /compare what Uplift would change.',
      '/theme shows four styles, /demos three examples, /price the price.',
      '/ask answers here, /answer searches these pages, /ticket opens a private room.',
      '/kb <words> searches these pages, the design library and the command list.',
      '/status-public posts the status card; the ticket card holds the saved answers and the team workload.',
      '/transcript <number> sends the file of a closed ticket; /answers add saves a new one.',
    ],
  },
  {
    id: 'ticket',
    url: '/',
    title: 'A person',
    tags: 'human person staff team support ticket answer time mensch jemand hilfe team antwort zeit',
    quote: '/ticket — a private room with the team. /close — closes it.',
    lines: [
      'A person answers in #help, in under a day.',
      'The conversation goes with the ticket, so nobody asks twice.',
    ],
  },
  {
    id: 'styles',
    url: '/#designs',
    title: 'The styles',
    tags: 'styles style design designs theme quiet editorial noir soft colours colors fonts stil designs farben schriften thema',
    quote: 'Seven styles in total. The four main directions are on the site and in /theme.',
    lines: [
      'Quiet: calm, warm, one light. Cream paper, dark ink, one gold thread.',
      'Editorial: a big serif headline over a narrow column.',
      'Noir and Soft are the other two directions. The full set is on the site.',
      'Next step: /theme shows four of them here.',
    ],
  },
  {
    id: 'demos',
    url: '/#examples',
    title: 'The three demos',
    tags: 'demos demo example examples shop bakery beispiele vorlage baekerei sommer meyer feld',
    quote: 'Three shops are rebuilt as demos, before and after.',
    lines: [
      'Baeckerei Sommer, a bakery: /demos/sommer/ on the site.',
      'Elektro Meyer, an electrical trade: /demos/meyer/ on the site.',
      'Nora Feld, a photographer: /demos/feld/ on the site.',
      'Next step: /demos shows them here.',
    ],
  },
];

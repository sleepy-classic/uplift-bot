// German texts, part 28 (v1.27.0): live site at boot, /knowledge and /start.
export default {
  help: {
    commands: {
      start: { example: '/start', note: 'Die Tür: vier Links zur Website und zwei Wege hier im Discord.' },
      knowledge: {
        example: '/knowledge',
        note: 'Nur Team. Liest die Website jetzt neu und zeigt, woher jede Seite kommt.',
      },
    },
  },
  start: {
    title: 'Uplift',
    intro: 'Bessere Webseiten für kleine Läden. Anschauen ist gratis.',
    ask: 'Die vier Dinge, die ich tue',
    button: {
      check: 'Seite prüfen',
      best: 'Bestes der Woche',
      wall: 'Die Wand',
      help: 'Hilfe holen',
      tickets: 'Meine Tickets',
      site: 'Die Website',
      what: 'Was kannst du?',
      back: 'Zurück',
    },
    what: {
      title: 'Was kannst du?',
      intro: 'Vier Dinge, in einfachen Worten.',
      list: 'Die vier Dinge',
      line1: 'Seite prüfen: eine Punktzahl von 100 und die drei Dinge, die zuerst dran sind.',
      line2: 'Neu bauen in einem der Stile, oder erst eine Demo ansehen, bevor du dich entscheidest.',
      line3: 'Die erste Prüfung ist gratis. Premium kostet 24,99 EUR im Monat, Max 49,99 EUR, nur der Code 19 EUR.',
      line4: 'Frag mich hier, oder öffne ein Ticket, dann liest es ein Mensch.',
      nextLabel: 'Nächster Schritt',
      next: 'Drück „Seite prüfen“, oder öffne ein Ticket. Ein Mensch antwortet binnen eines Tages.',
    },
    tickets: {
      title: 'Meine Tickets',
      found: 'Dein Ticket ist hier: {channel}. Schreib dort, was du brauchst.',
      none: 'Du hast kein offenes Ticket. Ein Ticket ist ein privater Raum mit dem Team.',
    },
  },
  knowledge: {
    title: 'Die Wissensdatei',
    intro: 'Ich habe die Website gerade neu gelesen. Daraus antworte ich.',
    counts: 'Woher die Seiten kommen',
    countsLine: '{live} von der Live-Website, {cached} aus der gespeicherten Kopie, {builtin} eingebaut.',
    lastGood: 'Letzte gute Runde',
    page: 'Seite, Quelle und Größe',
    failed: 'Seiten ohne Antwort',
    none: 'Keine.',
    live: 'live',
    cached: 'gespeichert',
    builtin: 'eingebaut',
    notStaff: 'Nur das Team darf die Website neu lesen.',
  },
  release: {
    items: {
      v1270: {
        l1: 'Beim Start liest der Bot die echten Seiten einmal, mit kurzer Wartezeit, und antwortet aus diesen Worten.',
        l2: 'Ein 404, eine langsame Seite oder kein Netz: die eingebaute Kopie bleibt, mit einer Notiz. Der Bot startet immer.',
        l3: '`/knowledge` (Team) liest die Website ohne Neustart neu und nennt Quelle, Größe und die letzte gute Runde.',
        l4: 'Die letzte gute Kopie liegt auf der Platte, damit der nächste Start mit ihr beginnt.',
        l5: '`/start` ist die Tür: eine goldene Karte und Reihen mit zwei Knöpfen zur Website, zur Wand und zum Ticket.',
        l6: 'Zwei Befehle sind neu, die Zahl ist also 85.',
      },
    },
  },
};

// German texts, part 21 (v1.22.0): die Roadmap folgt dem Repo.
export default {
  roadmap: {
    live: {
      intro: 'Die Liste aus dem Repo.',
      stale: 'Ich konnte die Liste gerade nicht lesen. Das ist die letzte gute Kopie, gelesen vor {when}.',
      noCopy: 'Ich kann die Liste gerade nicht lesen. Nichts hier wäre echt, also zeige ich nichts.',
      empty: '-',
      more: 'Mehr zeigen',
      next: 'In der nächsten Version',
      building: 'Wird gerade gebaut',
      owner: 'Wartet auf dich',
      planned: 'Geplant',
      plannedCount: 'Geplant ({shown} von {total})',
      buildingIntro: 'Die offenen Pull Requests im Repo.',
      posted: 'Die Liste "Wird gerade gebaut" ist in #roadmap.',
      unchanged: 'Die Liste hat sich nicht geändert. Ich habe nichts gepostet.',
      emptyList: 'Kein offener Pull Request. Ich habe nichts gepostet.',
      noChannel: 'Kein Raum `#roadmap`: die Karte konnte nicht raus.',
      noCopyPost: 'Ich habe noch keine Kopie der Liste. Ich habe nichts gepostet.',
    },
  },
  release: {
    items: {
      v1220: {
        l1: 'Der Bot liest alle zehn Minuten die offenen Issues und Pull Requests des Shop-Repos und behält eine kleine Kopie.',
        l2: '`/roadmap` zeigt "In der nächsten Version", "Wird gerade gebaut", "Wartet auf dich" und "Geplant", direkt aus dieser Kopie.',
        l3: 'Wenn das Lesen scheitert, behält die Karte die letzte gute Kopie und sagt, wann sie zuletzt gelesen wurde. Ohne Kopie sagt sie, dass die Liste gerade nicht lesbar ist.',
        l4: 'Eine neue Option an `/announce` postet die Liste "Wird gerade gebaut" in #roadmap. Sie postet nichts, wenn die Liste sich nicht geändert hat.',
        l5: 'Jede Zeile ist die Nummer, ein kurzer Titel und das Label oder die Version. "Geplant" zeigt zehn Zeilen und einen Knopf für mehr.',
        l6: 'Die Zahl der Befehle bleibt 81.',
      },
    },
  },
};

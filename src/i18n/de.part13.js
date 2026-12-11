// German texts, part 13 (v1.14.0): the shared flow. A choice first, then a
// short line, a Cancel on every step and a confirm that names the thing.
export default {
  flow: {
    step: 'Schritt {step} von {steps}',
    cancel: 'Abbrechen',
    back: 'Zurück',
    pick: 'Wähle eins',
    hint: 'Was zu tun ist',
    problem: 'Das hat nicht geklappt',
    done: 'Geschlossen',
    cancelled: 'Nichts geändert. Starte den Befehl neu, wenn du bereit bist.',
    expired: 'Dieser Ablauf ist alt. Starte den Befehl neu.',
    confirmTitle: 'Bestätigen',
    wrongName: 'Das ist nicht der Name. Tippe {thing} genau so.',
    many: '{count} Einträge. Wähle einen.',
    picked: 'Gewählt',
    pickedIntro: 'Hier ist es. Der Button öffnet es.',
    pickedLine: '`{value}`',
    link: {
      title: 'Was willst du tun?',
      intro: 'Wähle eine Aktion. Dann den Code, in einem kurzen Formular.',
      hint: 'Der Code steht auf deiner Uplift-Konto-Seite. Er hat sechs Ziffern und gilt einmal.',
      withCode: 'Mit Code verbinden',
      withCodeHint: 'Die sechs Ziffern von der Konto-Seite',
      sites: 'Meine Seiten',
      sitesHint: 'Deine veröffentlichten Seiten',
      codeHint: 'Sechs Ziffern von deiner Konto-Seite.',
      badCode: 'Der Code muss sechs Ziffern haben. Starte /link neu und füge ihn unverändert ein.',
    },
    unlink: {
      title: 'Konto trennen',
      intro: 'Das entfernt die Verbindung zu **{account}**.',
      what: 'Was weggeht',
      whatLine: 'Die Verbindung zwischen diesem Discord-Konto und **{account}**. Deine Seiten bleiben auf der Website.',
      hint: 'Tippe **{account}** ins Formular. Bei einem falschen Namen passiert nichts.',
      type: '{account} tippen',
      confirm: 'Trennen',
    },
    sites: {
      title: 'Welche Seite?',
      hint: 'Wähle eine Seite. Die nächste Karte öffnet sie mit ihrem Link.',
      picked: 'Deine Seite',
    },
    builds: {
      title: 'Welcher Build?',
      hint: 'Wähle einen Build. Die nächste Karte zeigt Punktzahl und Stil.',
      picked: 'Dein Build',
    },
  },
  release: {
    items: {
      v1140: {
        l1: 'Ein gemeinsamer Ablauf für die Befehle mit Eingabe: erst eine Auswahl, dann eine kurze Zeile.',
        l2: '/link fragt, was du willst, und nimmt den sechsstelligen Code in einem Formular.',
        l3: '/unlink verlangt den Kontonamen, damit nichts aus Versehen verschwindet.',
        l4: '/my-sites und /my-builds zeigen eine Auswahlliste, sobald du mehr als fünf hast.',
        l5: 'Jeder Schritt sagt, wo er ist, hat ein Abbrechen, und ein Problem ist eine klare Zeile.',
        l6: 'Fünf oder weniger Seiten oder Builds behalten ihre Karte.',
      },
    },
  },
};

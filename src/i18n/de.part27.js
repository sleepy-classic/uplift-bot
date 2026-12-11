// Deutsche Texte, Teil 27 (v1.26.0): belegte Antworten, Stimmen, Tickets, /answer.
export default {
  help: {
    commands: {
      answer: { example: '/answer words: Preis Wand Demo' },
      unanswered: { example: '/unanswered', note: 'Nur Team. Die zehn neuesten "Nicht ganz"-Antworten, jede mit einem Knopf.' },
    },
  },
  ask: {
    unknown: 'Das steht nicht in dem, was ich weiß, also rate ich nicht. Ich kenne die Seiten der Website, die Preiszeile und die Befehle hier. Drück "Ticket öffnen", dann liest es ein Mensch.',
    next: 'Nächster Schritt: frag noch einmal, oder öffne ein Ticket. Alles, was ich sage, kommt von {site}.',
  },
  answer: {
    title: 'Was in der Datei steht',
    intro: 'Die {count} nächsten Seiten, Wort für Wort zitiert. Ohne KI.',
    wordsLabel: 'Deine Worte',
  },
  unanswered: {
    title: 'Antworten, die nicht halfen',
    intro: 'Die letzten {count} Fragen mit "Nicht ganz", neueste zuerst.',
    when: 'Gedrückt {time}',
    empty: 'Noch kein "Nicht ganz". Jede Antwort hat geholfen.',
    notStaff: 'Nur das Team sieht die Antworten, die nicht halfen.',
  },
  assistant: {
    vote: {
      yes: 'Das half',
      no: 'Nicht ganz',
      human: 'Ticket öffnen',
    },
  },
  ticket: {
    priorQuestion: 'Was vorher gefragt wurde',
    priorAnswer: 'Die Antwort darauf',
    priorMessages: 'Die drei letzten Nachrichten',
    roleMember: 'Mitglied',
    roleAssistant: 'Uplift-Assistent',
  },
  release: {
    items: {
      v1260: {
        l1: '`/ask` antwortet jetzt aus einer kleinen lokalen Datei mit den Seiten der Website und den Befehlen. Aus nichts anderem. Kein Preis, keine Zeit und kein Versprechen von woanders.',
        l2: 'Eine Frage, die die Datei nicht beantwortet, bekommt eine klare Zeile und einen Ticket-Knopf. Der Bot rät nicht.',
        l3: 'Jede Antwort endet mit zwei Knöpfen: "Das half" und "Nicht ganz". Ein Tipp, auf dem Server gezählt. "Nicht ganz" bietet "Ticket öffnen" an.',
        l4: 'Das Ticket trägt, was vorher gefragt wurde: die Frage, die Antwort und die drei letzten Nachrichten.',
        l5: '`/unanswered` zeigt dem Team die zehn neuesten "Nicht ganz"-Fragen, jede mit einem Knopf. `/answer <Worte>` zitiert die nächsten Seiten und nutzt keine KI.',
        l6: 'Zwei Befehle sind neu, also ist die Zahl 83.',
      },
    },
  },
};

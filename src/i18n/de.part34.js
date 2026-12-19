// v1.31.0: klare Fehlerworte und ein nächster Schritt für verzögerte Antworten.
export default {
  common: {
    somethingWrong: 'Der Befehl konnte diesen Schritt nicht abschließen. Nächster Schritt: Versuch es in einer Minute noch einmal.',
  },
  network: {
    next: {
      retry: 'Nächster Schritt: Versuch es in einer Minute noch einmal.',
      link: 'Nächster Schritt: Prüf den Link und starte den Befehl noch einmal.',
      setup: 'Nächster Schritt: Bitte einen Admin, das Bot-Setup fertigzustellen.',
      channel: 'Nächster Schritt: Prüf meine Rechte in diesem Kanal und versuch es noch einmal.',
      command: 'Nächster Schritt: Starte den Befehl noch einmal.',
    },
    failedTitle: 'Das hat nicht geklappt',
    fallback: 'Der Befehl konnte den Schritt nicht abschließen.',
  },
  score: {
    failFetch: 'Diese Seite konnte ich nicht laden: {error} Nächster Schritt: Prüf den Link und versuch es noch einmal.',
    timeout: 'Die Seite hat zu lange gebraucht. Nächster Schritt: Versuch es in einer Minute noch einmal.',
    tooBig: 'Die Seite ist zu groß für die Prüfung (über 3 MB). Nächster Schritt: Prüf die Seitengröße und versuch es mit einer kleineren Seite.',
    notHtml: 'Der Link liefert keine HTML-Seite. Nächster Schritt: Prüf den Link und versuch es noch einmal.',
  },
  live: {
    failLine: 'Die Live-Zahlen haben nicht geantwortet. Nächster Schritt: Versuch es in einer Minute noch einmal.',
  },
  roadmap: {
    live: {
      noCopy: 'Ich kann die Liste gerade nicht lesen. Nächster Schritt: Versuch es in einer Minute noch einmal.',
      stale: 'Ich konnte die Liste gerade nicht lesen. Das ist die letzte gute Kopie, gelesen vor {when}. Nächster Schritt: Versuch es in einer Minute noch einmal.',
    },
  },
  welcomeVariants: {
    testFail: 'Ich konnte dir keine DM schicken.',
  },
  suggest: {
    failed: 'Ich konnte den Vorschlag in diesem Kanal nicht posten.',
  },
  giveaway: {
    postFailed: 'Ich konnte die Giveaway-Karte in diesem Kanal nicht posten.',
  },
};

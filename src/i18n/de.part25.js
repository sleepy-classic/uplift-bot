// German texts, part 25 (v1.24.0): die Hinweise, wo ein Befehl etwas verbirgt.
export default {
  help: {
    commands: {
      ask: { note: 'Zehn Fragen pro Mitglied und Stunde. Ein Bild, höchstens 8 MB, png, jpg oder webp.' },
      score: { note: 'In #show-your-site bekommt ein Link eine Note pro 24 Stunden. Ein Link per DM hat sein eigenes Limit.' },
      build: { note: 'Ein Bau verbraucht einen Auftrag deines Kontos.' },
      upgrade: { note: 'Fragt einmal, bevor ein Auftrag verbraucht wird.' },
      ticket: { note: 'Ein Ticket zur Zeit. Schließe es mit /close.' },
      close: { note: 'Fragt nach einem Grund. Das Gespräch geht in #mod-log.' },
      announce: { note: 'Die Roadmap-Option postet nur, wenn sich die Liste "Wird gerade gebaut" geändert hat.' },
      changelog: { note: 'Die Karte postet von selbst beim ersten Start einer neuen Version.' },
      digest: { note: 'Die Teamkarte. Die Tageskarte geht zusätzlich um 08:00 Berlin in #stats raus, ohne Befehl.' },
      permissions: { note: 'Nur Team. Mitglieder sehen die Zugangswörter nie.' },
      'server-reset': { note: 'Braucht das Wort RESET und läuft einmal pro zehn Minuten.' },
    },
  },
  release: {
    items: {
      v1240: {
        l1: 'Jeder der 81 Befehle hat eine Zeile, ein Beispiel und das Zugangswort, auf Englisch und auf Deutsch.',
        l2: '`/help` behält die Auswahl der Gruppen und zeigt unter jedem Befehl eine Zeile "Beispiel", dazu einen kurzen Hinweis, wo ein Befehl etwas verbirgt.',
        l3: 'Ein Mitglied sieht das Zugangswort nie. Das Team sieht, wer welchen Befehl nutzen darf.',
        l4: 'Ein neuer Test schlägt fehl, wenn einem Befehl die Zeile, das Beispiel oder die Zugangszeile fehlt, oder wenn Englisch und Deutsch nicht passen.',
        l5: '`README.md` und `DEPLOY.md` beschreiben jetzt die 81 Befehle, die Räume, die Schlüssel, die Tages- und Wochenkarten und den Weg über die Patches.',
        l6: 'Die Zahl der Befehle bleibt 81.',
      },
    },
  },
};

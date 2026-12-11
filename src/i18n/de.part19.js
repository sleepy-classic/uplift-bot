// German texts, part 19 (v1.20.0): ein Link in #show-your-site wird hier geprüft.
export default {
  room: {
    title: 'Prüfung aus dem Raum',
    intro: 'Du hast {host} gepostet. Ich habe nachgesehen.',
    opened: 'Ich prüfe den Link hier, privat.',
    fieldScore: 'Note',
    fieldFixes: 'Was zu tun ist',
    fieldChecks: 'Prüfungen',
    fieldWhen: 'Wann',
    upgrade: 'Auf der Website verbessern',
    audit: 'Vollständiger Check',
    remove: 'Entfernen',
    again: 'Ich habe diesen Link in den letzten 24 Stunden geprüft. Er hatte {score}/100. In {hours} Stunden kann ich ihn wieder prüfen.',
    fail: 'Ich konnte diese Seite nicht lesen. {reason}',
    failReason: 'Die Seite sagte: {reason}',
    noReason: 'Die Seite hat nicht geantwortet.',
    onlyOwner: 'Nur das Mitglied, das den Link gepostet hat, oder das Team kann diesen Thread entfernen.',
    removed: 'Der Thread ist weg.',
    stats: 'Prüfungen aus dem Raum diese Woche',
    items: {
      v1200: {
        l1: 'Ein Mitglied postet einen Link in `#show-your-site`, und der Bot prüft ihn von selbst, in einem privaten Thread unter der Nachricht.',
        l2: 'Die Karte zeigt die Note von 100, die nicht bestandenen Prüfungen mit je einer kurzen Zeile zur Lösung und zwei Knöpfe: "Auf der Website verbessern" und "Vollständiger Check".',
        l3: 'Eine Prüfung pro Link in 24 Stunden. Eine Wiederholung antwortet mit der letzten Note und damit, wann die Prüfung wieder geht.',
        l4: 'Eine Nachricht ohne Link, ein Link, der nicht http ist, ein Bot oder ein Teammitglied: kein Thread, keine Antwort. Eine fehlgeschlagene Prüfung bekommt eine ehrliche Zeile, nie eine Note, die nicht gemessen wurde.',
        l5: 'Ein Knopf "Entfernen" löscht den Thread. Nur das Mitglied, das den Link gepostet hat, oder das Team kann ihn drücken.',
        l6: 'Die Statistik-Karte und `/stats` zählen die Prüfungen aus dem Raum diese Woche. Die Zahl der Befehle bleibt 81.',
      },
    },
  },
};

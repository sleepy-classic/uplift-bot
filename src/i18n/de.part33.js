// German texts, part 33 (v1.31.0): der Seiten-Check mit einem Tipp und die
// Antwortzeit der Health-Karte.
export default {
  quick: {
    title: 'Seite prüfen',
    modalTitle: 'Eine Seite prüfen',
    modalLabel: 'Der Link der Seite',
    modalHint: 'https://deine-seite.de',
    score: 'Punkte',
    fix: 'Das zuerst beheben',
    passes: 'Bestandene Prüfungen',
    host: 'Seite',
    nothing: 'Nichts zu beheben. Die Seite besteht jede Prüfung.',
    again: 'Noch einmal prüfen',
    audit: 'Alle Prüfungen',
    back: 'Zurück',
    openSite: 'Seite öffnen',
    auditTitle: 'Alle Prüfungen',
    auditIntro: 'Alle zehn Prüfungen von {host}, mit den Punkten jeder Prüfung.',
    checks: 'Prüfungen',
    recentTitle: 'Zuletzt geprüft',
    recentIntro: 'Die letzten Prüfungen in diesem Server.',
    noRecent: 'Noch keine Prüfung. Deine ist die erste.',
    cachedFor: 'Vor {seconds} Sekunden gelesen, aus dem Cache. Kein neuer Abruf.',
    fresh: 'Jetzt gelesen. Die Punkte bleiben fünf Minuten.',
    footer: 'Kostenlose Punkte · zehn Prüfungen',
  },
  health: {
    speed: 'Antwortzeit',
    speedLine: 'p50 {p50} · p95 {p95} · {count} Antworten',
    cache: 'Cache',
    cacheLine: '{hits} Treffer · {misses} Fehlgriffe · {rate}%',
  },
  support: {
    checkNow: 'Jetzt prüfen',
  },
};

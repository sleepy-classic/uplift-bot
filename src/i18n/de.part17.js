// German texts, part 17 (v1.18.0): was der Bot nicht kann, klar gesagt.
export default {
  preflight: {
    title: 'Was ich nicht kann',
    intro: 'Dieser Start fand {count} Dinge, die ich nicht kann. Jede Zeile sagt, was wartet.',
    ready: 'Alle {keys} Schlüssel und {rooms} Kanäle sind bereit.',
    sectionMissing: 'Was wartet',
    sectionKeys: 'Schlüssel',
    sectionRooms: 'Kanäle',
    noToken: 'Kein `DISCORD_TOKEN`: ich kann mich gar nicht anmelden.',
    noStats: 'Kein `UPLIFT_STATS_KEY`: `/stats` und `/vitals` zeigen eine stille Zeile.',
    noBotKey: 'Kein `UPL_BOT_KEY`: `/link`, `/my-sites` und `/my-builds` sagen, dass Verknüpfen nicht eingerichtet ist.',
    noAssistant: 'Kein `GEMINI_API_KEY`: `/ask` antwortet nur aus den geschriebenen Notizen.',
    noStatsRoom: 'Ich kann nicht in `#stats` posten: die Live-Karte bleibt aus, bis ich es kann.',
    noChangelogRoom: 'Ich kann nicht in `#changelog` posten: die Karte der neuen Version wartet, bis ich es kann.',
    items: {
      v1180: {
        l1: 'Beim Start schaut der Bot auf die vier Schlüssel und die zwei Kanäle, die er braucht.',
        l2: 'Jedes fehlende Ding wird eine kurze Zeile, die sagt, was nicht geht.',
        l3: 'Die Zeilen gehen einmal, in einer kleinen Karte in `#staff-notes`, und nur wenn etwas fehlt. Ein sauberer Start postet nichts.',
        l4: 'Ein Schlüsselwert erscheint nie in der Karte, nur sein Name.',
        l5: 'Das Team fragt die Karte jederzeit mit `/health check` ab, privat. Fehlt nichts, sagt sie, dass alles bereit ist.',
        l6: 'Die Zahl der Befehle bleibt 81.',
      },
    },
  },
};

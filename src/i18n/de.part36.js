// v1.33.0: Jeder Fehler sagt, was passiert ist und welcher eine Schritt folgt.
const F = {
  title: 'Das hat nicht geklappt',
  nextLabel: 'Was du tun kannst',
  retry: 'Nochmal',
  retryInOne: 'Nächster Schritt: Versuch es in einer Minute noch einmal.',
  retryInSeconds: 'Nächster Schritt: Versuch es in {seconds} Sekunden noch einmal.',
  retryInSecondOne: 'Nächster Schritt: Versuch es in 1 Sekunde noch einmal.',
  retryIn: 'Nächster Schritt: Versuch es in {minutes} Minuten noch einmal.',
  generic: {
    what: 'Auf meiner Seite ist etwas schiefgelaufen.',
    next: 'Nächster Schritt: Versuch es in einer Minute noch einmal. Nutze /help, um den Befehl zu finden.',
  },
  address: {
    what: 'Die Website-Adresse fehlt oder ist kein vollständiger Link.',
    next: 'Nächster Schritt: Gib einen vollständigen Link ein, der mit https:// beginnt, zum Beispiel https://example.com.',
  },
  build: {
    what: 'Der Bau der Website wurde nicht fertig.',
    next: 'Nächster Schritt: Versuch es in einer Minute noch einmal.',
  },
  upgrade: {
    what: 'Der Umbau der Website wurde nicht fertig.',
    next: 'Nächster Schritt: Versuch es in einer Minute noch einmal.',
  },
  modelLimit: {
    what: 'Der Assistent hat seine Fragengrenze vorerst erreicht.',
    next: 'Nächster Schritt: Versuch es in einer Minute noch einmal.',
  },
  assistantMember: {
    what: 'Du hast die Grenze des Assistenten für diese Stunde erreicht.',
    next: 'Nächster Schritt: Versuch es in einer Minute noch einmal.',
  },
  assistantServer: {
    what: 'Der Assistent hat seine Fragengrenze für heute erreicht.',
    next: 'Nächster Schritt: Versuch es morgen noch einmal.',
  },
  rateLimit: {
    what: 'Die Website hat ihre Anfragegrenze vorerst erreicht.',
    next: 'Nächster Schritt: Versuch es in einer Minute noch einmal.',
  },
  checkLimit: {
    what: 'Du hast die Prüfgrenze für jetzt erreicht.',
    next: 'Nächster Schritt: Versuch es in einer Minute noch einmal.',
  },
  siteBusy: {
    what: 'Die Website ist gerade beschäftigt.',
    next: 'Nächster Schritt: Versuch es in einer Minute noch einmal.',
  },
  noKey: {
    what: 'Die Verbindung zur Website ist noch nicht eingerichtet.',
    next: 'Nächster Schritt: Bitte einen Admin, die Website-Anbindung fertig einzurichten.',
  },
  siteTimeout: {
    what: 'Ich konnte die Seite nicht lesen, weil sie innerhalb von 20 Sekunden nicht geantwortet hat.',
    next: 'Nächster Schritt: Versuch es in einer Minute noch einmal.',
  },
  siteLogin: {
    what: 'Die Seite liegt hinter einem Login, deshalb konnte ich sie nicht lesen.',
    next: 'Nächster Schritt: Schick einen öffentlichen Link, oder öffne die Seite und füge den Link dort ein.',
  },
  siteNotFound: {
    what: 'Diese Seite ist nicht an der Wand.',
    next: 'Nächster Schritt: Nutze /wall für die aktuellen Seiten, oder füge deine mit /score hinzu.',
  },
  siteFetch: {
    what: 'Diese Seite konnte ich nicht laden.',
    next: 'Nächster Schritt: Prüf den Link und versuch es noch einmal.',
  },
  siteBody: {
    what: 'Diese Seite hat eine Antwort geschickt, die ich nicht lesen konnte.',
    next: 'Nächster Schritt: Prüf den Link und versuch es in einer Minute noch einmal.',
  },
  siteHttp: {
    what: 'Die Website hat diese Anfrage abgelehnt.',
    next: 'Nächster Schritt: Prüf den Link und versuch es in einer Minute noch einmal.',
  },
  siteHtml: {
    what: 'Dieser Link hat keine Webseite geliefert.',
    next: 'Nächster Schritt: Prüf den Link und versuch es noch einmal.',
  },
  siteTooBig: {
    what: 'Die Seite ist zu groß für die Prüfung.',
    next: 'Nächster Schritt: Versuch es mit einer kleineren Seite oder prüf den Link noch einmal.',
  },
  freeSites: {
    what: 'Der kostenlose Plan enthält {count} Seitenentwurf pro Monat, und dieser Entwurf ist schon genutzt.',
    next: 'Nächster Schritt: Wähle in deinem gespeicherten Thread einen bezahlten Plan, oder versuch es nächsten Monat noch einmal.',
  },
  planLimit: {
    what: 'Dein Plan enthält {count} Seitenentwürfe pro Monat, und die Grenze ist erreicht.',
    next: 'Nächster Schritt: Wähle in deinem gespeicherten Thread einen größeren Plan, oder versuch es nächsten Monat noch einmal.',
  },
  wrongLanguage: {
    what: 'Diese Sprache wird hier nicht unterstützt.',
    next: 'Nächster Schritt: Nutze /language und wähle Englisch oder Deutsch.',
  },
  expired: {
    what: 'Dieser Knopf oder dieses Formular ist zu alt. Es hat sich nichts geändert.',
    next: 'Nächster Schritt: Starte den Befehl noch einmal. Nutze /help, um ihn zu finden.',
  },
  briefExpired: {
    what: 'Dieses Briefing ist nicht mehr gespeichert. Der Plan hat sich nicht geändert.',
    next: 'Nächster Schritt: Starte /brief und erstelle ein neues Briefing.',
  },
  wallExpired: {
    what: 'Diese Wandseite ist zu alt. Die Knöpfe gehen nicht mehr.',
    next: 'Nächster Schritt: Starte /wall noch einmal für neue Knöpfe.',
  },
  checkExpired: {
    what: 'Dieser Prüfknopf ist zu alt. Ich kann die Seite nicht noch einmal prüfen.',
    next: 'Nächster Schritt: Starte /score noch einmal mit dem Link.',
  },
  announceExpired: {
    what: 'Diese Vorschau ist zu alt. Es wurde nichts gepostet.',
    next: 'Nächster Schritt: Starte /announce noch einmal.',
  },
  ticketExpired: {
    what: 'Dieses Ticket-Formular ist zu alt. Es wurde nichts gesendet.',
    next: 'Nächster Schritt: Öffne ein neues Ticket mit /support.',
  },
  permissionPost: {
    what: 'Ich kann in diesem Kanal nicht posten, weil mir die Berechtigung fehlt.',
    next: 'Nächster Schritt: Bitte einen Server-Admin, mir dort „Nachrichten senden“ zu geben.',
  },
  permissionCommand: {
    what: 'Dir fehlt die Berechtigung dafür.',
    next: 'Nächster Schritt: Bitte einen Server-Admin, sie dir zu geben.',
  },
};

export default {
  failures: F,
  common: {
    somethingWrong: `${F.generic.what} ${F.generic.next}`,
    expired: `${F.expired.what} ${F.expired.next}`,
    hurry: `${F.checkLimit.what} Nächster Schritt: Versuch es in {seconds} Sekunden noch einmal.`,
    needPerm: `Dir fehlt die Berechtigung **{perm}**. Nächster Schritt: Bitte einen Server-Admin, sie dir zu geben.`,
    needBotPerm: `Mir fehlt die Berechtigung **{perm}**. Nächster Schritt: Bitte einen Server-Admin, sie mir zu geben.`,
    noChannelPerm: 'Ich kann diesen Kanal nicht ändern, weil mir die Berechtigung fehlt. Nächster Schritt: Bitte einen Server-Admin, meine Kanalrechte zu prüfen.',
  },
  assistant: {
    limit: {
      member: `${F.assistantMember.what} Nächster Schritt: Versuch es in {minutes} Minuten noch einmal.`,
      server: `${F.assistantServer.what} ${F.assistantServer.next}`,
    },
  },
  site: {
    noKey: F.noKey.what,
    timeout: `${F.siteTimeout.what} ${F.siteTimeout.next}`,
    busy: `${F.siteBusy.what} ${F.siteBusy.next}`,
    fetch: `${F.siteFetch.what} ${F.siteFetch.next}`,
    body: `${F.siteBody.what} ${F.siteBody.next}`,
    http: `${F.siteHttp.what} ${F.siteHttp.next}`,
  },
  score: {
    badUrl: F.address.what,
    failFetch: `${F.siteFetch.what} ${F.siteFetch.next}`,
    timeout: `${F.siteTimeout.what} ${F.siteTimeout.next}`,
    tooBig: `${F.siteTooBig.what} ${F.siteTooBig.next}`,
    notHtml: `${F.siteHtml.what} ${F.siteHtml.next}`,
  },
  build: {
    failed: 'Der Bau der Website wurde nicht fertig',
  },
  upgrade: {
    failed: 'Der Umbau der Website wurde nicht fertig',
    badUrl: F.address.what,
  },
  language: {
    invalid: `${F.wrongLanguage.what} ${F.wrongLanguage.next}`,
    cannotChange: 'Nur ein Server-Admin kann die Sprache ändern. Nächster Schritt: Bitte einen Server-Admin, sie mit /language einzustellen.',
  },
  brief: {
    limit: `${F.freeSites.what} ${F.freeSites.next}`,
    gone: `${F.briefExpired.what} ${F.briefExpired.next}`,
  },
  wall: {
    notFound: `${F.siteNotFound.what} ${F.siteNotFound.next}`,
    expired: `${F.wallExpired.what} ${F.wallExpired.next}`,
  },
  flow: {
    expired: `${F.expired.what} ${F.expired.next}`,
  },
  ticketForm: {
    expired: `${F.ticketExpired.what} ${F.ticketExpired.next}`,
    link: {
      bad: `${F.address.what} ${F.address.next}`,
    },
  },
  announcePreview: {
    expired: `${F.announceExpired.what} ${F.announceExpired.next}`,
  },
  dm: {
    slow: `${F.rateLimit.what} Nächster Schritt: Versuch es in {minutes} Minuten noch einmal.`,
    fail: `${F.siteFetch.what} ${F.siteFetch.next}`,
  },
  link: {
    notReady: F.noKey.what,
  },
  room: {
    again: 'Du hast die Prüfgrenze für diesen Link erreicht: Er wurde in den letzten 24 Stunden geprüft und hatte {score}/100. Nächster Schritt: Versuch es in {hours} Stunden noch einmal.',
  },
};

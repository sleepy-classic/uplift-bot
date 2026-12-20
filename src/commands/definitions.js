// All slash command definitions, in English with German localization.
// The dry test validates these payloads without touching Discord.

import { SlashCommandBuilder, PermissionFlagsBits } from 'discord.js';

import { VERSION } from '../version.js';

export { VERSION };
export const POLL_MAX_OPTIONS = 5;

// v1.8.0: who may use which command. Every command is listed here, and the
// startup check logs a command that is not.
const ALL_ACCESS = new Map();
export const ACCESS_LEVELS = ['everyone', 'staff', 'admin', 'owner'];

function base(name, description, descriptionDe, permissions = null, level = null) {
  const builder = new SlashCommandBuilder()
    .setName(name)
    .setDescription(description)
    .setDescriptionLocalizations({ de: descriptionDe })
    // null means everyone: no default restriction is sent.
    .setDefaultMemberPermissions(permissions ?? null)
    // No command works in a DM: they all need the server and its channels.
    .setDMPermission(false);
  ALL_ACCESS.set(name, { name, level: level ?? (permissions === null ? 'everyone' : 'staff'), permissions });
  return builder;
}

function userOption(builder, name = 'member', describe = 'The member.', describeDe = 'Das Mitglied.') {
  return builder.addUserOption((option) =>
    option
      .setName(name)
      .setDescription(describe)
      .setDescriptionLocalizations({ de: describeDe })
      .setRequired(name === 'member'),
  );
}

function reasonOption(builder) {
  return builder.addStringOption((option) =>
    option
      .setName('reason')
      .setDescription('Why. Optional.')
      .setDescriptionLocalizations({ de: 'Warum. Optional.' })
      .setRequired(false)
      .setMaxLength(400),
  );
}

function urlOption(builder, describe, describeDe) {
  return builder.addStringOption((option) =>
    option
      .setName('url')
      .setDescription(describe)
      .setDescriptionLocalizations({ de: describeDe })
      .setRequired(true)
      .setMaxLength(500),
  );
}

const logicalBuilders = [
  // ------------------------------------------------------------ start here
  // v1.30.0: /help is back as its own gold card, one group at a time.
  base('help', 'What I can do, one group at a time.', 'Was ich kann, Gruppe für Gruppe.'),
  base('ping', 'Checks that I am awake.', 'Prüft, ob ich wach bin.'),
  base('status', 'Uptime, latency and what I am doing.', 'Laufzeit, Latenz und was ich tue.'),
  // Piece 42: the public status card, in a channel and by command.
  base('status-public', 'The site, the assistant and the wall.', 'Website, Assistent und Wand.'),
  base('rules', 'Shows the rules.', 'Zeigt die Regeln.'),
  base(
    'language',
    'Sets the bot language here. Admins only.',
    'Setzt die Bots-Sprache hier. Nur Admins.',
    PermissionFlagsBits.ManageGuild,
    'admin',
  ).addStringOption((option) =>
    option
      .setName('language')
      .setDescription('English or German. Leave empty to check.')
      .setDescriptionLocalizations({ de: 'Englisch oder Deutsch. Leer lassen zum Prüfen.' })
      .setRequired(false)
      .addChoices({ name: 'English (en)', value: 'en' }, { name: 'Deutsch (de)', value: 'de' }),
  ),
  base(
    'age-gate',
    'Turns the 16+ build confirmation on or off. Admins only.',
    'Schaltet die 16+-Bestätigung vor dem Bauen ein oder aus. Nur Admin.',
    PermissionFlagsBits.ManageGuild,
    'admin',
  ).addStringOption((option) =>
    option
      .setName('state')
      .setDescription('On or off. Leave empty to check.')
      .setDescriptionLocalizations({ de: 'Ein oder aus. Leer lassen zum Prüfen.' })
      .setRequired(false)
      .addChoices(
        { name: 'On', name_localizations: { de: 'Ein' }, value: 'on' },
        { name: 'Off', name_localizations: { de: 'Aus' }, value: 'off' },
      ),
  ),
  base('site', 'Shows the Uplift site.', 'Zeigt die Uplift-Website.'),
  base('invite', 'Gives you my invite link.', 'Gibt dir meinen Invite-Link.'),

  // --------------------------------------------------------- uplift studio
  urlOption(
    base('score', 'Scores a site out of 100 with a fix list.', 'Bewertet eine Seite mit 100 Punkten und Fix-Liste.'),
    'The full link, like https://example.com',
    'Der vollständige Link, z. B. https://example.com',
  ),
  urlOption(
    base('audit', 'Full audit: every check, ticked or crossed.', 'Vollständiger Check: jede Prüfung, bestanden oder nicht.'),
    'The page to audit.',
    'Die Seite zum Prüfen.',
  ),
  urlOption(
    base('compare', 'Shows what Uplift would change on your page.', 'Zeigt, was Uplift an deiner Seite ändern würde.'),
    'The page to compare.',
    'Die Seite zum Vergleichen.',
  ),
  // v1.15.0: the two commands that use the site's own functions.
  base(
    'build',
    'Builds a site from one line.',
    'Baut eine Seite aus einer Zeile.',
  ),
  base(
    'upgrade',
    'Upgrades a site, with the code.',
    'Upgradet eine Seite, mit Code.',
  ),
  // v1.30.0: the site brief and the plan card read what is stored.
  base('brief', 'Opens a site brief in a private thread.', 'Öffnet eine Seitenbeschreibung in einem privaten Thread.'),
  base(
    'plan',
    'Your plan and what this month used.',
    'Dein Plan und was diesen Monat genutzt wurde.',
  ).addUserOption((option) =>
    option
      .setName('member')
      .setDescription('Another member. Staff only.')
      .setDescriptionLocalizations({ de: 'Ein anderes Mitglied. Nur Team.' })
      .setRequired(false),
  ),
  base('theme', 'Shows the four Uplift designs.', 'Zeigt die vier Uplift-Designs.'),
  base('colors', 'Shows the Uplift colour palette.', 'Zeigt die Uplift-Farbpalette.'),
  base('demos', 'The three demo shops.', 'Die drei Demo-Läden.'),
  base(
    'price',
    'Free. Premium 24.99, Max 49.99, code 19 EUR.',
    'Kostenlos. Premium 24,99, Max 49,99, Code 19 EUR.',
  ),
  // v1.10.0: the three share tools live here, so the command count stays 74.
  base(
    'links',
    'All Uplift links, a badge, share card and code.',
    'Alle Uplift-Links, Abzeichen, Share-Karte, Code.',
  )
    .addStringOption((option) =>
      option
        .setName('tool')
        .setDescription('What to make: a badge, a share card, or your referral code.')
        .setDescriptionLocalizations({ de: 'Was du willst: ein Abzeichen, eine Share-Karte oder deinen Code.' })
        .setRequired(false)
        .addChoices(
          { name: 'badge', value: 'badge' },
          { name: 'sharecard', value: 'sharecard' },
          { name: 'referral', value: 'referral' },
        ),
    )
    .addStringOption((option) =>
      option
        .setName('url')
        .setDescription('The site link, for badge and sharecard.')
        .setDescriptionLocalizations({ de: 'Der Link der Seite, für Abzeichen und Share-Karte.' })
        .setRequired(false)
        .setMaxLength(300),
    )
    .addStringOption((option) =>
      option
        .setName('code')
        .setDescription('A friend\'s referral code, if you have one.')
        .setDescriptionLocalizations({ de: 'Der Empfehlungscode eines Freundes, wenn du einen hast.' })
        .setRequired(false)
        .setMaxLength(20),
    ),
  base('faq', 'Six short questions and answers.', 'Sechs kurze Fragen und Antworten.'),
  // v1.30.0: the referral card and the partner code.
  base(
    'referral',
    'Shows your code, or saves a friend\'s.',
    'Zeigt deinen Code oder speichert den eines Freundes.',
  ).addStringOption((option) =>
    option
      .setName('code')
      .setDescription('A friend\'s code, like UP-1ED82.')
      .setDescriptionLocalizations({ de: 'Der Code eines Freundes, z. B. UP-1ED82.' })
      .setRequired(false)
      .setMaxLength(20),
  ),

  // ------------------------------------------------------------ community
  (() => {
    const poll = base(
      'poll',
      'A poll with buttons and a live count.',
      'Umfrage mit Buttons und Live-Zähler.',
      PermissionFlagsBits.ManageMessages,
      'staff',
    );
    poll.addStringOption((option) =>
      option
        .setName('question')
        .setDescription('The question.')
        .setDescriptionLocalizations({ de: 'Die Frage.' })
        .setRequired(true)
        .setMaxLength(200),
    );
    for (let index = 1; index <= POLL_MAX_OPTIONS; index += 1) {
      // Two to five answers. The command reads only these five options.
      poll.addStringOption((option) =>
        option
          .setName(`option${index}`)
          .setDescription(`Option ${index}.`)
          .setDescriptionLocalizations({ de: `Option ${index}.` })
          .setRequired(false)
          .setMaxLength(100),
      );
    }
    return poll;
  })(),
  base('serverinfo', 'Shows facts about this server.', 'Zeigt Fakten zu diesem Server.'),
  base('userinfo', 'Shows info about a member.', 'Zeigt Infos zu einem Mitglied.').addUserOption((option) =>
    option
      .setName('user')
      .setDescription('The member. Default: you.')
      .setDescriptionLocalizations({ de: 'Das Mitglied. Standard: du.' })
      .setRequired(false),
  ),
  base('idea', 'Sends a feature idea to the team.', 'Schickt dem Team eine Feature-Idee.').addStringOption((option) =>
    option
      .setName('text')
      .setDescription('Your idea, in one or two sentences.')
      .setDescriptionLocalizations({ de: 'Deine Idee, in einem oder zwei Sätzen.' })
      .setRequired(true)
      .setMaxLength(400),
  ),
  base(
    'ideas',
    'Lists saved ideas. Staff only.',
    'Listet gespeicherte Ideen. Nur Team.',
    PermissionFlagsBits.ManageMessages,
  ),
  base('rank', 'Shows your level and points.', 'Zeigt dein Level und deine Punkte.').addUserOption((option) =>
    option
      .setName('user')
      .setDescription('The member. Default: you.')
      .setDescriptionLocalizations({ de: 'Das Mitglied. Standard: du.' })
      .setRequired(false),
  ),
  base('leaderboard', 'The ten members with most points.', 'Die zehn Mitglieder mit den meisten Punkten.'),
  base('remind', 'Reminds you in a DM at the time you pick.', 'Erinnert dich per DM zur gewählten Zeit.')
    .addStringOption((option) =>
      option
        .setName('when')
        .setDescription('When: 20m, 2h, 1d, or 2026-12-20 18:00.')
        .setDescriptionLocalizations({ de: 'Wann: 20m, 2h, 1d oder 20.12.2026 18:00.' })
        .setRequired(true)
        .setMaxLength(40),
    )
    .addStringOption((option) =>
      option
        .setName('what')
        .setDescription('What to remind you about.')
        .setDescriptionLocalizations({ de: 'Woran ich dich erinnern soll.' })
        .setRequired(true)
        .setMaxLength(300),
    ),
  base('ticket', 'Opens a private ticket channel.', 'Öffnet einen privaten Ticket-Channel.'),
  base('close', 'Closes your ticket channel.', 'Schließt deinen Ticket-Channel.'),
  base('stats', 'Live numbers: visitors, checks and upgrades.', 'Live-Zahlen: Besucher, Checks und Upgrades.'),
  base('welcome-preview', 'Shows what a new member sees.', 'Zeigt, was ein neues Mitglied sieht.'),

  // ----------------------------------------------------------- moderation
  base(
    'announce',
    'Posts an announcement. Admins only.',
    'Postet eine Ankündigung. Nur Admins.',
    PermissionFlagsBits.ManageGuild,
    'admin',
  )
    .addStringOption((option) =>
      option
        .setName('text')
        .setDescription('The text. Not needed for the roadmap list.')
        .setDescriptionLocalizations({ de: 'Der Text. Nicht nötig für die Roadmap-Liste.' })
        .setRequired(false)
        .setMaxLength(3800),
    )
    .addStringOption((option) =>
      option
        .setName('title')
        .setDescription('A title. Optional.')
        .setDescriptionLocalizations({ de: 'Ein Titel. Optional.' })
        .setRequired(false)
        .setMaxLength(250),
    )
    .addBooleanOption((option) =>
      // v1.22.0: one option posts the "Being built now" list in #roadmap.
      option
        .setName('roadmap')
        .setDescription('Post the "Being built now" list in #roadmap.')
        .setDescriptionLocalizations({ de: 'Die Liste "Wird gerade gebaut" in #roadmap posten.' })
        .setRequired(false),
    ),
  reasonOption(userOption(base('kick', 'Kicks a member. Mods only.', 'Kickt ein Mitglied. Nur Mods.', PermissionFlagsBits.KickMembers))),
  reasonOption(userOption(base('ban', 'Bans a member. Mods only.', 'Bannt ein Mitglied. Nur Mods.', PermissionFlagsBits.BanMembers))),
  reasonOption(
    userOption(
      base('timeout', 'Gives a member a timeout. Mods only.', 'Gibt einem Mitglied eine Auszeit. Nur Mods.', PermissionFlagsBits.ModerateMembers),
    ).addIntegerOption((option) =>
      option
        .setName('minutes')
        .setDescription('Minutes. 0 removes the timeout.')
        .setDescriptionLocalizations({ de: 'Minuten. 0 entfernt die Auszeit.' })
        .setRequired(true)
        .setMinValue(0)
        .setMaxValue(40320),
    ),
  ),
  reasonOption(
    userOption(
      base('warn', 'Warns a member. 3 warns = timeout.', 'Verwarnt ein Mitglied. 3 Verwarnungen = Auszeit.', PermissionFlagsBits.ModerateMembers),
    ),
  ),
  base('clean', 'Deletes recent messages. Mods only.', 'Löscht neue Nachrichten. Nur Mods.', PermissionFlagsBits.ManageMessages).addIntegerOption(
    (option) =>
      option
        .setName('count')
        .setDescription('How many messages. 1 to 100.')
        .setDescriptionLocalizations({ de: 'Wie viele Nachrichten. 1 bis 100.' })
        .setRequired(true)
        .setMinValue(1)
        .setMaxValue(100),
  ),
  base(
    'slowmode',
    'Sets slowmode in this channel. Mods only.',
    'Setzt den Slowmode in diesem Channel. Nur Mods.',
    PermissionFlagsBits.ManageChannels,
  ).addIntegerOption((option) =>
    option
      .setName('seconds')
      .setDescription('Seconds between messages. 0 turns it off.')
      .setDescriptionLocalizations({ de: 'Sekunden zwischen Nachrichten. 0 schaltet ihn aus.' })
      .setRequired(true)
      .setMinValue(0)
      .setMaxValue(21600),
  ),
  base('lock', 'Locks this channel for members. Mods only.', 'Sperrt diesen Channel für Mitglieder. Nur Mods.', PermissionFlagsBits.ManageChannels),
  base('unlock', 'Opens this channel again. Mods only.', 'Öffnet diesen Channel wieder. Nur Mods.', PermissionFlagsBits.ManageChannels),
  base(
    'setup-check',
    'Checks the server setup and fixes it. Admins only.',
    'Prüft das Server-Setup und repariert es. Nur Admins.',
    PermissionFlagsBits.ManageGuild,
    'admin',
  ),
  // ------------------------------------------------------------- v1.5.0 panels
  base('support', 'The help panel: categories, questions and a person.', 'Das Hilfe-Panel: Kategorien, Fragen, ein Mensch.'),
  base('profile', 'Your profile: level, badges, top commands and rank.', 'Dein Profil: Level, Abzeichen, Top-Befehle und Platz.').addUserOption((option) =>
    option
      .setName('user')
      .setDescription('The member. Default: you.')
      .setDescriptionLocalizations({ de: 'Das Mitglied. Standard: du.' })
      .setRequired(false),
  ),
  base('about', 'What Uplift is, in three short pages.', 'Was Uplift ist, in drei kurzen Seiten.'),
  base('changelog', 'What changed in the bot, newest first.', 'Was sich am Bot geändert hat, das Neueste zuerst.').addBooleanOption(
    (option) =>
      // v1.17.0: staff post the card of this version at once.
      option
        .setName('post')
        .setDescription('Posts the card of this version now. Staff only.')
        .setDescriptionLocalizations({ de: 'Postet die Karte dieser Version jetzt. Nur Team.' })
        .setRequired(false),
  ),
  base('roadmap', 'What comes next. Vote for the one you want.', 'Was als Nächstes kommt. Stimme ab.'),
  base('suggest', 'Posts your suggestion with a vote card and a thread.', 'Postet deinen Vorschlag mit Abstimmung und Thread.').addStringOption((option) =>
    option
      .setName('text')
      .setDescription('Your suggestion, in one or two sentences.')
      .setDescriptionLocalizations({ de: 'Dein Vorschlag, in einem oder zwei Sätzen.' })
      .setRequired(true)
      .setMaxLength(400),
  ),
  base('report', 'Sends a private report to the staff.', 'Schickt eine private Meldung an das Team.').addStringOption((option) =>
    option
      .setName('text')
      .setDescription('What happened.')
      .setDescriptionLocalizations({ de: 'Was passiert ist.' })
      .setRequired(true)
      .setMaxLength(900),
  ),
  base('badges', 'What each badge means and how to get it.', 'Was jedes Abzeichen bedeutet und wie du es bekommst.'),
  base(
    'support-stats',
    'Open tickets, closed today, average. Staff.',
    'Offen, heute geschlossen, Durchschnitt. Team.',
    PermissionFlagsBits.ManageMessages,
  ),
  // -------------------------------------------------------- v1.6.0 server life
  base('roles', 'Pick your roles. Pick again to take one off.', 'Wähle deine Rollen. Nochmal wählen nimmt sie weg.'),
  base('apply', 'Applies for the team.', 'Bewirb dich fürs Team.'),
  base('event', 'Creates a real event and announces it.', 'Erstellt ein echtes Event und kündigt es an.')
    .addStringOption((option) =>
      option
        .setName('title')
        .setDescription('What happens.')
        .setDescriptionLocalizations({ de: 'Was passiert.' })
        .setRequired(true)
        .setMaxLength(100),
    )
    .addStringOption((option) =>
      option
        .setName('start')
        .setDescription('2026-12-20 18:00 (UTC)')
        .setDescriptionLocalizations({ de: '2026-12-20 18:00 (UTC)' })
        .setRequired(true)
        .setMaxLength(40),
    )
    .addStringOption((option) =>
      option
        .setName('place')
        .setDescription('A room, a place or a link.')
        .setDescriptionLocalizations({ de: 'Ein Ort oder ein Link.' })
        .setRequired(true)
        .setMaxLength(100),
    )
    .addStringOption((option) =>
      option
        .setName('description')
        .setDescription('Two lines about it. Optional.')
        .setDescriptionLocalizations({ de: 'Zwei Zeilen dazu. Optional.' })
        .setRequired(false)
        .setMaxLength(600),
    ),
  base('events', 'The next five events, with how many said yes.', 'Die nächsten fünf Events, mit den Zusagen.'),
  base(
    'giveaway',
    'Starts, ends or rerolls a giveaway. Staff only.',
    'Startet, beendet oder zieht ein Giveaway neu. Nur Team.',
    PermissionFlagsBits.ManageMessages,
  )
    .addSubcommand((sub) =>
      sub
        .setName('start')
        .setDescription('Starts a giveaway in this channel.')
        .setDescriptionLocalizations({ de: 'Startet ein Giveaway in diesem Channel.' })
        .addStringOption((option) =>
          option
            .setName('prize')
            .setDescription('What the winner gets.')
            .setDescriptionLocalizations({ de: 'Was der Gewinner bekommt.' })
            .setRequired(true)
            .setMaxLength(80),
        )
        .addIntegerOption((option) =>
          option
            .setName('minutes')
            .setDescription('How long it runs. Default 60.')
            .setDescriptionLocalizations({ de: 'Wie lange es läuft. Standard 60.' })
            .setRequired(false)
            .setMinValue(1)
            .setMaxValue(10080),
        ),
    )
    .addSubcommand((sub) =>
      sub
        .setName('end')
        .setDescription('Ends it now and picks the winner.')
        .setDescriptionLocalizations({ de: 'Beendet es jetzt und zieht den Gewinner.' })
        .addStringOption((option) =>
          option
            .setName('id')
            .setDescription('The number on the card. Default: the newest.')
            .setDescriptionLocalizations({ de: 'Die Nummer auf der Karte. Standard: die neueste.' })
            .setRequired(false),
        ),
    )
    .addSubcommand((sub) =>
      sub
        .setName('reroll')
        .setDescription('Picks a new winner. Staff only.')
        .setDescriptionLocalizations({ de: 'Zieht einen neuen Gewinner. Nur Team.' })
        .addStringOption((option) =>
          option
            .setName('id')
            .setDescription('The number on the card. Default: the newest.')
            .setDescriptionLocalizations({ de: 'Die Nummer auf der Karte. Standard: die neueste.' })
            .setRequired(false),
        ),
    ),
  // Piece 42: one option shows the past tickets of one member, with the files.
  base(
    'ticket-stats',
    'Tickets and files. Staff.',
    'Tickets und Dateien. Team.',
    PermissionFlagsBits.ManageMessages,
  ).addUserOption((option) =>
    option
      .setName('member')
      .setDescription('One member: the past tickets and the transcript files.')
      .setDescriptionLocalizations({ de: 'Ein Mitglied: alte Tickets und die Transkript-Dateien.' })
      .setRequired(false),
  ),
  // ------------------------------------------------ v1.28.0 what the team taught
  base(
    'answers',
    'Saved answers from the team. Staff only.',
    'Gespeicherte Antworten vom Team. Nur Team.',
    PermissionFlagsBits.ManageMessages,
  )
    .addIntegerOption((option) =>
      option
        .setName('page')
        .setDescription('The page number. Default: 1.')
        .setDescriptionLocalizations({ de: 'Die Seitenzahl. Standard: 1.' })
        .setRequired(false)
        .setMinValue(1),
    )
    // Piece 43: save one answer, or send one into this ticket.
    .addStringOption((option) =>
      option
        .setName('add')
        .setDescription('A new saved answer: the question.')
        .setDescriptionLocalizations({ de: 'Eine neue Antwort: die Frage.' })
        .setRequired(false)
        .setMaxLength(300),
    )
    .addStringOption((option) =>
      option
        .setName('answer')
        .setDescription('The answer for add.')
        .setDescriptionLocalizations({ de: 'Die Antwort zu add.' })
        .setRequired(false)
        .setMaxLength(900),
    )
    .addIntegerOption((option) =>
      option
        .setName('send')
        .setDescription('The number in the list: posts it in this ticket.')
        .setDescriptionLocalizations({ de: 'Die Nummer aus der Liste: sendet sie in diesem Ticket.' })
        .setRequired(false)
        .setMinValue(1)
        .setMaxValue(99),
    ),
  base(
    'recap',
    'The week in numbers. Staff only.',
    'Die Woche in Zahlen. Nur Team.',
    PermissionFlagsBits.ManageMessages,
  ),

  // ------------------------------------------------------- v1.7.0 the assistant
  // v1.23.0: one picture is allowed, so the question can be left out.
  base('ask', 'Asks the assistant, in private.', 'Fragt den Assistenten, privat.')
    .addStringOption((option) =>
      option
        .setName('question')
        .setDescription('Your question about Uplift or your site.')
        .setDescriptionLocalizations({ de: 'Deine Frage zu Uplift oder deiner Seite.' })
        .setRequired(false)
        .setMaxLength(500),
    )
    .addAttachmentOption((option) =>
      option
        .setName('picture')
        .setDescription('One picture: png, jpg or webp, 8 MB at most. Optional.')
        .setDescriptionLocalizations({ de: 'Ein Bild: png, jpg oder webp, höchstens 8 MB. Optional.' })
        .setRequired(false),
    ),
  // v1.26.0: the same knowledge file, quoted, with no model and no network.
  base('answer', 'Finds the closest knowledge pages. No AI.', 'Findet die nächsten Wissensseiten. Ohne KI.').addStringOption((option) =>
    option
      .setName('words')
      .setDescription('A few words: price, wall, demo, AI chat, ticket.')
      .setDescriptionLocalizations({ de: 'Ein paar Worte: Preis, Wand, Demo, KI-Chat, Ticket.' })
      .setRequired(true)
      .setMaxLength(200),
  ),
  // Piece 42: /kb searches the design library, the site and the command list.
  // Piece 43: one closed ticket as a file, found by its number.
  base('transcript', 'A closed ticket, as a file.', 'Ein Ticket als Datei.', PermissionFlagsBits.ManageMessages).addIntegerOption(
    (option) =>
      option
        .setName('number')
        .setDescription('The ticket number. Leave it out for the newest ten.')
        .setDescriptionLocalizations({ de: 'Die Ticket-Nummer. Ohne Nummer: die letzten zehn.' })
        .setRequired(false)
        .setMinValue(1),
  ),
  base('kb', 'Searches the site, design and commands.', 'Sucht in Website, Design und Befehlen.').addStringOption(
    (option) =>
      option
        .setName('words')
        .setDescription('A few words: gold, price, ticket, colours.')
        .setDescriptionLocalizations({ de: 'Ein paar Worte: Gold, Preis, Ticket, Farben.' })
        .setRequired(true)
        .setMaxLength(200),
  ),
  // v1.27.0: the front door, and a new read of the site for staff.
  base(
    'start',
    'The front door: a check, the best, the wall, tickets.',
    'Die Tür: prüfen, das Beste, die Wand, Tickets.',
  ),
  base(
    'knowledge',
    'Reads the site again and shows each source. Staff.',
    'Liest die Website neu, zeigt jede Quelle. Nur Team.',
    PermissionFlagsBits.ManageMessages,
  ),
  base(
    'unanswered',
    'The last answers that did not help. Staff only.',
    'Die letzten Antworten, die nicht halfen. Nur Team.',
    PermissionFlagsBits.ManageMessages,
  ),
  base(
    'assistant-stats',
    'Questions, answers, handovers today. Staff.',
    'Fragen, Antworten, Übergaben heute. Team.',
    PermissionFlagsBits.ManageMessages,
  ),
  // --------------------------------------------------------- v1.8.0 the server
  base('feedback', 'Sends private feedback with stars.', 'Schickt privates Feedback mit Sternen.'),
  base('docs', 'Docs, the site and the demo links in one card.', 'Doku, Website und Demo-Links in einer Karte.'),
  base(
    'note',
    'Saves a staff note on a member. Staff only.',
    'Speichert eine Team-Notiz zu einem Mitglied. Nur Team.',
    PermissionFlagsBits.ManageMessages,
  )
    .addUserOption((option) =>
      option
        .setName('member')
        .setDescription('The member the note is about.')
        .setDescriptionLocalizations({ de: 'Das Mitglied, um das es geht.' })
        .setRequired(true),
    )
    .addStringOption((option) =>
      option
        .setName('text')
        .setDescription('One or two lines. Staff sees this in /userinfo.')
        .setDescriptionLocalizations({ de: 'Ein oder zwei Zeilen. Das Team sieht sie in /userinfo.' })
        .setRequired(true)
        .setMaxLength(500),
    ),
  base(
    'permissions',
    'Who can use which command. Staff only.',
    'Wer welchen Befehl nutzen darf. Nur Team.',
    PermissionFlagsBits.ManageMessages,
  ),
  base(
    'server-reset',
    'Rebuilds the Uplift setup. Owner only.',
    'Baut das Uplift-Setup neu. Nur Owner.',
    PermissionFlagsBits.Administrator,
    'owner',
  ),
  base(
    'server-reset-cancel',
    'Cancels a server reset. Owner only.',
    'Bricht einen Server-Reset ab. Nur Owner.',
    PermissionFlagsBits.Administrator,
    'owner',
  ),
  // ------------------------------------------------------- v1.9.0 live numbers
  base('visits', 'Visitors per day for the last seven days.', 'Besucher pro Tag für die letzten sieben Tage.'),
  base('wall', 'Sites others upgraded, before and after.', 'Seiten anderer, vorher und nachher.')
    .addSubcommand((sub) =>
      sub
        .setName('show')
        .setDescription('The wall, three sites per page.')
        .setDescriptionLocalizations({ de: 'Die Wand, drei Seiten pro Seite.' }),
    )
    .addSubcommand((sub) =>
      sub
        .setName('top')
        .setDescription('The ten best upgrades by gain.')
        .setDescriptionLocalizations({ de: 'Die zehn besten Upgrades.' }),
    )
    .addSubcommand((sub) =>
      sub
        .setName('random')
        .setDescription('One random site from the wall.')
        .setDescriptionLocalizations({ de: 'Eine zufällige Seite von der Wand.' }),
    )
    .addSubcommand((sub) =>
      sub
        .setName('visits')
        .setDescription('The most visited sites after the upgrade.')
        .setDescriptionLocalizations({ de: 'Die meistbesuchten Seiten nach dem Upgrade.' }),
    ),
  base(
    'subscribe',
    'DMs you when a new site is upgraded.',
    'Schickt dir eine DM bei neuem Upgrade.',
  ),
  base(
    'digest',
    'The weekly summary. Staff only.',
    'Die Wochen-Zusammenfassung. Nur Team.',
    PermissionFlagsBits.ManageMessages,
  )
    .addBooleanOption((option) =>
      // v1.16.0: one option posts the daily card in #stats at once.
      option
        .setName('post')
        .setDescription('Post the daily card in #stats now.')
        .setDescriptionLocalizations({ de: 'Die Tageskarte jetzt in #stats posten.' })
        .setRequired(false),
    )
    .addBooleanOption((option) =>
      // v1.21.0: one option posts the weekly report in #staff-notes at once.
      option
        .setName('weekly')
        .setDescription('Post the weekly report in #staff-notes now.')
        .setDescriptionLocalizations({ de: 'Den Wochenbericht jetzt in #staff-notes posten.' })
        .setRequired(false),
    ),
  base('goal', 'Progress to the next hundred site checks.', 'Fortschritt bis zu den nächsten hundert Checks.'),
  base(
    'milestone',
    'Announces the numbers. Staff only.',
    'Kündigt die Zahlen an. Nur Team.',
    PermissionFlagsBits.ManageMessages,
  ),
  base(
    'site-of-the-week',
    'Pins the best upgrade of the week. Staff only.',
    'Pinnt das beste Upgrade der Woche. Nur Team.',
    PermissionFlagsBits.ManageMessages,
  ).addStringOption((option) =>
    option
      .setName('host')
      .setDescription('The host on the wall. Leave empty for the best of the week.')
      .setDescriptionLocalizations({ de: 'Der Host von der Wand. Leer lassen für das Beste der Woche.' })
      .setRequired(false)
      .setMaxLength(200),
  ),
  base('hall-of-fame', 'The best upgrade of the last seven days.', 'Das beste Upgrade der letzten sieben Tage.'),
  base('guess', 'Guess the after score. Three rounds.', 'Rate den Punktestand. Drei Runden.'),
  base('streak', 'Days in a row you checked a site.', 'Tage in Folge, an denen du eine Seite geprüft hast.').addUserOption(
    (option) =>
      option
        .setName('member')
        .setDescription('The member. Default: you.')
        .setDescriptionLocalizations({ de: 'Das Mitglied. Standard: du.' })
        .setRequired(false),
  ),
  base('style-vote', 'Votes which of the 11 styles is best.', 'Stimmt ab, welcher der 11 Stile der beste ist.'),
  base('random', 'Opens a random demo site.', 'Öffnet eine zufällige Demo-Seite.'),
  base('my-stats', 'Your checks, your streak and your badges.', 'Deine Checks, deine Serie und deine Abzeichen.').addUserOption(
    (option) =>
      option
        .setName('member')
        .setDescription('The member. Default: you.')
        .setDescriptionLocalizations({ de: 'Das Mitglied. Standard: du.' })
        .setRequired(false),
  ),
  // --------------------------------------------------- v1.11.0 the member account
  base(
    'link',
    'Links Discord to your account.',
    'Verbindet Discord mit deinem Konto, mit einem sechsstelligen Code.',
  ),
  base('my-sites', 'Your sites, with views, version and live state.', 'Deine Seiten, mit Aufrufen, Version und Status.'),
  base('my-builds', 'Your recent builds, with the score and the style.', 'Deine neuesten Builds, mit Punktzahl und Stil.'),
  base('unlink', 'Removes the link to your account.', 'Entfernt die Verbindung zu deinem Konto.'),
  base(
    'mydata',
    'Shows and deletes your stored data.',
    'Zeigt und löscht deine gespeicherten Daten.',
  ),
  base(
    'health',
    'Version, uptime and every key.',
    'Version, Laufzeit und jeder Schlüssel.',
    PermissionFlagsBits.ManageMessages,
    'staff',
  ).addBooleanOption((option) =>
    option
      .setName('check')
      .setDescription('What I cannot do, in private. For staff.')
      .setDescriptionLocalizations({ de: 'Was ich nicht kann, privat. Für das Team.' })
      .setRequired(false),
  ),
];

const logicalPayloads = new Map(logicalBuilders.map((builder) => [builder.name, builder.toJSON()]));
const clone = (value) => JSON.parse(JSON.stringify(value));

// v1.33.2: the long command list folded into three groups. Subcommands do not
// count toward Discord's 100 global commands, and one level is the limit.
function subcommandPayload(from, subName = from) {
  const logical = logicalPayloads.get(from);
  if (!logical) throw new Error(`No command definition for /${from}.`);
  if (logical.options?.some((option) => option.type === 1)) {
    const nested = logical.options.find((option) => option.type === 1 && option.name === subName);
    if (!nested) throw new Error(`/${from} has no subcommand ${subName}.`);
    return clone(nested);
  }
  return {
    type: 1,
    name: subName,
    description: logical.description,
    description_localizations: clone(logical.description_localizations ?? {}),
    options: clone(logical.options ?? []),
  };
}

const GROUP_DEFS = [
  {
    name: 'admin',
    description: 'Server settings, announcements and owner tools.',
    descriptionDe: 'Server-Einstellungen, Ankündigungen und Inhaber-Werkzeuge.',
    permissions: PermissionFlagsBits.ManageGuild,
    level: 'admin',
    members: [
      { from: 'age-gate', name: 'age-gate' },
      { from: 'announce', name: 'announce' },
      { from: 'server-reset', name: 'server-reset' },
      { from: 'server-reset-cancel', name: 'server-reset-cancel' },
    ],
  },
  {
    name: 'room',
    description: 'The wall, hall of fame, goal and upgrade alerts.',
    descriptionDe: 'Die Wand, Ruhmeshalle, Ziel und Upgrade-Hinweise.',
    permissions: null,
    level: 'everyone',
    members: [
      { from: 'wall', name: 'show' },
      { from: 'wall', name: 'top' },
      { from: 'wall', name: 'random' },
      { from: 'wall', name: 'visits' },
      { from: 'hall-of-fame', name: 'hall-of-fame' },
      { from: 'subscribe', name: 'subscribe' },
      { from: 'goal', name: 'goal' },
    ],
  },
  {
    name: 'account',
    description: 'Your account, profile, progress and reminders.',
    descriptionDe: 'Dein Konto, Profil, Fortschritt und Erinnerungen.',
    permissions: null,
    level: 'everyone',
    members: [
      { from: 'link', name: 'link' },
      { from: 'unlink', name: 'unlink' },
      { from: 'my-sites', name: 'my-sites' },
      { from: 'my-builds', name: 'my-builds' },
      { from: 'mydata', name: 'mydata' },
      { from: 'profile', name: 'profile' },
      { from: 'rank', name: 'rank' },
      { from: 'leaderboard', name: 'leaderboard' },
      { from: 'my-stats', name: 'my-stats' },
      { from: 'badges', name: 'badges' },
      { from: 'streak', name: 'streak' },
      { from: 'guess', name: 'guess' },
      { from: 'style-vote', name: 'style-vote' },
      { from: 'remind', name: 'remind' },
      { from: 'feedback', name: 'feedback' },
      { from: 'referral', name: 'referral' },
    ],
  },
];

// logical command -> the [group, subcommand] paths that run it
export const FOLDED_COMMANDS = new Map();
// top-level group -> Map(subcommand name -> logical command name)
export const SUBCOMMAND_ROUTES = new Map();

const groupPayloads = GROUP_DEFS.map((def) => {
  const routes = new Map();
  const options = def.members.map((member) => {
    if (!FOLDED_COMMANDS.has(member.from)) FOLDED_COMMANDS.set(member.from, []);
    FOLDED_COMMANDS.get(member.from).push({ group: def.name, subcommand: member.name });
    routes.set(member.name, member.from);
    return subcommandPayload(member.from, member.name);
  });
  SUBCOMMAND_ROUTES.set(def.name, routes);
  ALL_ACCESS.set(def.name, { name: def.name, level: def.level, permissions: def.permissions });
  return {
    name: def.name,
    description: def.description,
    description_localizations: { de: def.descriptionDe },
    default_member_permissions: def.permissions === null ? null : String(def.permissions),
    dm_permission: false,
    type: 1,
    options,
  };
});
export const GROUPS = groupPayloads;
const GROUP_BY_NAME = new Map(groupPayloads.map((payload) => [payload.name, payload]));
const FIRST_MEMBER = new Map(GROUP_DEFS.map((def) => [def.name, def.members[0].from]));

// The real registered list: ungrouped commands keep their place; a group stands
// where its first folded command stood.
export const payloads = new Map();
for (const name of logicalPayloads.keys()) {
  if (!FOLDED_COMMANDS.has(name)) {
    payloads.set(name, logicalPayloads.get(name));
    continue;
  }
  for (const def of GROUP_DEFS) {
    if (FIRST_MEMBER.get(def.name) === name && !payloads.has(def.name)) {
      payloads.set(def.name, GROUP_BY_NAME.get(def.name));
    }
  }
}

// One access entry per registered top-level command.
export const ACCESS = new Map();
for (const name of payloads.keys()) {
  ACCESS.set(name, ALL_ACCESS.get(name) ?? { name, level: 'everyone', permissions: null });
}

export { logicalPayloads };

export function accessOf(name) {
  return ACCESS.get(name) ?? ALL_ACCESS.get(name) ?? { name, level: 'everyone', permissions: null };
}

// The startup check: every command says who may use it, and none works in a DM.
export function auditPermissions() {
  const missing = [];
  const dm = [];
  const mismatched = [];
  for (const [name, payload] of payloads) {
    const access = ACCESS.get(name);
    if (!access) {
      missing.push(name);
      continue;
    }
    if (payload.dm_permission !== false) dm.push(name);
    const hasField = payload.default_member_permissions !== undefined && payload.default_member_permissions !== null;
    const wantField = access.permissions !== null && access.permissions !== undefined;
    if (hasField !== wantField) mismatched.push(name);
  }
  return { total: payloads.size, missing, dm, mismatched, ok: missing.length === 0 && dm.length === 0 && mismatched.length === 0 };
}

export function describe(name, lang = 'en') {
  const payload = payloads.get(name);
  if (!payload) return '';
  return payload.description_localizations?.[lang] ?? payload.description ?? '';
}

// Piece 41: there is no hidden alias any more. /support is the one door, and
// /help is not a command at all. The list stays, so an older check still runs.
export const HIDDEN_ALIASES = [];

// The groups behind /help. The order is the order in the menu.
// v1.12.0: /support is the main door. /help stays registered as a hidden alias,
// so an old message or a habit still works, but no list shows it.
export const SECTIONS = [
  {
    key: 'start',
    commands: [
      'start',
      'support',
      'ask',
      'answer',
      'kb',
      'account',
      'ping',
      'status',
      'status-public',
      'stats',
      'visits',
      'rules',
      'language',
      'site',
      'invite',
      'docs',
      'about',
      'help',
    ],
  },
  {
    key: 'studio',
    commands: [
      'score',
      'audit',
      'compare',
      'build',
      'upgrade',
      'theme',
      'colors',
      'demos',
      'price',
      'brief',
      'plan',
      'links',
      'faq',
      'changelog',
      'roadmap',
    ],
  },
  {
    key: 'community',
    commands: [
      'poll',
      'serverinfo',
      'userinfo',
      'idea',
      'ideas',
      'suggest',
      'report',
      'ticket',
      'close',
      'room',
      'random',
      'digest',
      'welcome-preview',
      'roles',
      'apply',
      'event',
      'events',
      'giveaway',
    ],
  },
  {
    key: 'staff',
    commands: [
      'admin',
      'kick',
      'ban',
      'timeout',
      'warn',
      'clean',
      'slowmode',
      'lock',
      'unlock',
      'setup-check',
      'support-stats',
      'ticket-stats',
      'transcript',
      'unanswered',
      'assistant-stats',
      'knowledge',
      'answers',
      'recap',
      'milestone',
      'site-of-the-week',
      'note',
      'permissions',
      'health',
    ],
  },
];

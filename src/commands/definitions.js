// All slash command definitions, in English with German localization.
// The dry test validates these payloads without touching Discord.

import { SlashCommandBuilder, PermissionFlagsBits } from 'discord.js';

export const POLL_MAX_OPTIONS = 10;
export const VERSION = '1.5.0';

function base(name, description, descriptionDe, permissions = null) {
  const builder = new SlashCommandBuilder()
    .setName(name)
    .setDescription(description)
    .setDescriptionLocalizations({ de: descriptionDe });
  if (permissions !== null) builder.setDefaultMemberPermissions(permissions);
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

export const builders = [
  // ------------------------------------------------------------ start here
  base('help', 'Shows what I can do, group by group.', 'Zeigt, was ich kann — Gruppe für Gruppe.'),
  base('ping', 'Checks that I am awake.', 'Prüft, ob ich wach bin.'),
  base('status', 'Uptime, latency and what I am doing.', 'Laufzeit, Latenz und was ich tue.'),
  base('rules', 'Shows the rules.', 'Zeigt die Regeln.'),
  base(
    'language',
    'Sets the bot language here. Admins only.',
    'Setzt die Bots-Sprache hier. Nur Admins.',
    PermissionFlagsBits.ManageGuild,
  ).addStringOption((option) =>
    option
      .setName('language')
      .setDescription('English or German. Leave empty to check.')
      .setDescriptionLocalizations({ de: 'Englisch oder Deutsch. Leer lassen zum Prüfen.' })
      .setRequired(false)
      .addChoices({ name: 'English (en)', value: 'en' }, { name: 'Deutsch (de)', value: 'de' }),
  ),
  base('site', 'Shows the Uplift site.', 'Zeigt die Uplift-Website.'),
  base('invite', 'Gives you my invite link.', 'Gibt dir meinen Invite-Link.'),

  // --------------------------------------------------------- uplift studio
  urlOption(
    base('score', 'Scores a website out of 100 with a fix list.', 'Bewertet eine Website mit 100 Punkten und einer Fix-Liste.'),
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
  base('theme', 'Shows the four Uplift designs.', 'Zeigt die vier Uplift-Designs.'),
  base('colors', 'Shows the Uplift colour palette.', 'Zeigt die Uplift-Farbpalette.'),
  base('demos', 'The three demo shops.', 'Die drei Demo-Läden.'),
  base('price', 'Free to look, 29 EUR to keep.', 'Kostenlos ansehen, 29 EUR behalten.'),
  base('links', 'All Uplift links as buttons.', 'Alle Uplift-Links als Buttons.'),
  base('faq', 'Six short questions and answers.', 'Sechs kurze Fragen und Antworten.'),

  // ------------------------------------------------------------ community
  (() => {
    const poll = base('poll', 'Starts a poll with reactions.', 'Startet eine Umfrage mit Reaktionen.');
    poll.addStringOption((option) =>
      option
        .setName('question')
        .setDescription('The question.')
        .setDescriptionLocalizations({ de: 'Die Frage.' })
        .setRequired(true)
        .setMaxLength(200),
    );
    for (let index = 1; index <= POLL_MAX_OPTIONS; index += 1) {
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
      .setDescriptionLocalizations({ de: 'Deine Idee, in ein oder zwei Sätzen.' })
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
  base('remind', 'Reminds you in a DM.', 'Erinnert dich per DM.')
    .addIntegerOption((option) =>
      option
        .setName('minutes')
        .setDescription('In how many minutes.')
        .setDescriptionLocalizations({ de: 'In wie vielen Minuten.' })
        .setRequired(true)
        .setMinValue(1)
        .setMaxValue(10080),
    )
    .addStringOption((option) =>
      option
        .setName('text')
        .setDescription('What to remind you about.')
        .setDescriptionLocalizations({ de: 'Woran ich dich erinnern soll.' })
        .setRequired(true)
        .setMaxLength(300),
    ),
  base('ticket', 'Opens a private ticket channel.', 'Öffnet einen privaten Ticket-Channel.'),
  base('close', 'Closes your ticket channel.', 'Schließt deinen Ticket-Channel.'),
  base('stats', 'Shows numbers about this server.', 'Zeigt Zahlen zu diesem Server.'),
  base('welcome-preview', 'Shows what a new member sees.', 'Zeigt, was ein neues Mitglied sieht.'),

  // ----------------------------------------------------------- moderation
  base(
    'announce',
    'Posts an announcement in #announcements. Admins only.',
    'Postet eine Ankündigung in #announcements. Nur Admins.',
    PermissionFlagsBits.ManageGuild,
  )
    .addStringOption((option) =>
      option
        .setName('text')
        .setDescription('The announcement text.')
        .setDescriptionLocalizations({ de: 'Der Text der Ankündigung.' })
        .setRequired(true)
        .setMaxLength(3800),
    )
    .addStringOption((option) =>
      option
        .setName('title')
        .setDescription('A title. Optional.')
        .setDescriptionLocalizations({ de: 'Ein Titel. Optional.' })
        .setRequired(false)
        .setMaxLength(250),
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
  base('clear', 'Deletes recent messages. Mods only.', 'Löscht neue Nachrichten. Nur Mods.', PermissionFlagsBits.ManageMessages).addIntegerOption(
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
  ),
  // ------------------------------------------------------------- v1.5.0 panels
  base('support', 'The big help panel: categories, questions and a human.', 'Das große Hilfe-Panel: Kategorien, Fragen und ein Mensch.'),
  base('profile', 'Your profile: level, badges, top commands and rank.', 'Dein Profil: Level, Abzeichen, Top-Befehle und Platz.').addUserOption((option) =>
    option
      .setName('user')
      .setDescription('The member. Default: you.')
      .setDescriptionLocalizations({ de: 'Das Mitglied. Standard: du.' })
      .setRequired(false),
  ),
  base('about', 'What Uplift is, in three short pages.', 'Was Uplift ist, in drei kurzen Seiten.'),
  base('changelog', 'What changed in the bot, newest first.', 'Was sich am Bot geändert hat, das Neueste zuerst.'),
  base('roadmap', 'What comes next. Vote for the one you want.', 'Was als Nächstes kommt. Stimme ab.'),
  base('suggest', 'Posts your suggestion with a vote card and a thread.', 'Postet deinen Vorschlag mit Abstimmung und Thread.').addStringOption((option) =>
    option
      .setName('text')
      .setDescription('Your suggestion, in one or two sentences.')
      .setDescriptionLocalizations({ de: 'Dein Vorschlag, in ein oder zwei Sätzen.' })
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
    'Open tickets, closed today and the average time. Staff only.',
    'Offene Tickets, heute geschlossen und die Durchschnittszeit. Nur Team.',
    PermissionFlagsBits.ManageMessages,
  ),
];

export const payloads = new Map(builders.map((builder) => [builder.name, builder.toJSON()]));

export function describe(name, lang = 'en') {
  const payload = payloads.get(name);
  if (!payload) return '';
  return payload.description_localizations?.[lang] ?? payload.description ?? '';
}

// The groups behind /help. The order is the order in the menu.
export const SECTIONS = [
  { key: 'start', commands: ['support', 'profile', 'help', 'ping', 'status', 'rules', 'language', 'site', 'invite', 'about', 'badges'] },
  { key: 'studio', commands: ['score', 'audit', 'compare', 'theme', 'colors', 'demos', 'price', 'links', 'faq', 'changelog', 'roadmap'] },
  {
    key: 'community',
    commands: ['poll', 'serverinfo', 'userinfo', 'idea', 'ideas', 'suggest', 'report', 'rank', 'leaderboard', 'remind', 'ticket', 'close', 'stats', 'welcome-preview'],
  },
  {
    key: 'staff',
    commands: ['announce', 'kick', 'ban', 'timeout', 'warn', 'clear', 'slowmode', 'lock', 'unlock', 'setup-check', 'support-stats'],
  },
];

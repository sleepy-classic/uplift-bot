// English texts, part 25 (v1.24.0): the notes where a command hides something.
export default {
  help: {
    commands: {
      ask: { note: 'Ten questions per member per hour. One picture, 8 MB at most, png, jpg or webp.' },
      score: { note: 'In #show-your-site a link gets one score per 24 hours. A link in a DM has its own limit.' },
      build: { note: 'One build uses one job of your account.' },
      upgrade: { note: 'Asks once before a job is spent.' },
      ticket: { note: 'One ticket at a time. Close it with /close.' },
      close: { note: 'Asks for a reason. The conversation goes to #mod-log.' },
      announce: { note: 'The roadmap option posts only when the "Being built now" list changed.' },
      changelog: { note: 'The card posts by itself on the first start of a new version.' },
      digest: { note: 'The team card. The daily card also goes out in #stats at 08:00 Berlin, without a command.' },
      permissions: { note: 'Staff only. Members never see the permission words.' },
      'server-reset': { note: 'Needs the word RESET, and runs once per ten minutes.' },
    },
  },
  release: {
    items: {
      v1240: {
        l1: 'Every one of the 81 commands has a line, an example and the permission word, in English and in German.',
        l2: '`/help` keeps the category picker and shows an "Example" line under every command, plus a short note where a command hides something.',
        l3: 'A member never sees the permission word. Staff see who may use each command.',
        l4: 'A new test fails when a command has no line, no example, no permission line, or when English and German disagree.',
        l5: '`README.md` and `DEPLOY.md` now describe the 81 commands, the rooms, the keys, the daily and weekly cards and the patch route.',
        l6: 'The command count stays 81.',
      },
    },
  },
};

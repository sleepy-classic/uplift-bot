// English texts, part 17 (v1.18.0): what the bot cannot do, said plainly.
export default {
  preflight: {
    title: 'What I cannot do',
    intro: 'This start found {count} things I cannot do. Each line says what waits.',
    ready: 'All {keys} keys and {rooms} channels are ready.',
    sectionMissing: 'What waits',
    sectionKeys: 'Keys',
    sectionRooms: 'Rooms',
    noToken: 'No `DISCORD_TOKEN`: I cannot log in at all.',
    noStats: 'No `UPLIFT_STATS_KEY`: `/stats` and `/vitals` show one quiet line.',
    noBotKey: 'No `UPL_BOT_KEY`: `/link`, `/my-sites` and `/my-builds` say linking is not set up.',
    noAssistant: 'No `GEMINI_API_KEY`: `/ask` answers from the written notes only.',
    noStatsRoom: 'I cannot post in `#stats`: the live panel stays off until I can.',
    noChangelogRoom: 'I cannot post in `#changelog`: the new-version card waits until I can.',
    items: {
      v1180: {
        l1: 'On start the bot looks at the four keys and the two rooms it needs.',
        l2: 'Each missing thing becomes one short line that says what stops working.',
        l3: 'The lines go once, in one small card in `#staff-notes`, and only when something is missing. A clean start posts nothing.',
        l4: 'A key value never appears in the card, only its name.',
        l5: 'Staff ask for the same card at any time with `/health check`, in private. With nothing missing it says all is ready.',
        l6: 'The command count stays 81.',
      },
    },
  },
};

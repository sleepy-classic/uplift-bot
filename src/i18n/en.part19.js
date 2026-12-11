// English texts, part 19 (v1.20.0): a link in #show-your-site is checked here.
export default {
  room: {
    title: 'Check from the room',
    intro: 'You posted {host}. I had a look.',
    opened: 'I check the link here, in private.',
    fieldScore: 'Score',
    fieldFixes: 'What to fix',
    fieldChecks: 'Checks',
    fieldWhen: 'When',
    upgrade: 'Upgrade it on the site',
    audit: 'Full audit',
    remove: 'Remove',
    again: 'I checked this link in the last 24 hours. It scored {score}/100. I can check it again in {hours} hours.',
    fail: 'I could not read this page. {reason}',
    failReason: 'The page said: {reason}',
    noReason: 'The page did not answer.',
    onlyOwner: 'Only the member who posted the link, or staff, can remove this thread.',
    removed: 'The thread is gone.',
    stats: 'Checks from the room this week',
    items: {
      v1200: {
        l1: 'A member drops a link in `#show-your-site` and the bot checks it by itself, in a private thread under the message.',
        l2: 'The card shows the score out of 100, the failing checks with one short fix line each, and two buttons: "Upgrade it on the site" and "Full audit".',
        l3: 'One check per link per 24 hours. A repeat answers with the last score and when the check can run again.',
        l4: 'A message with no link, a link that is not http, a bot or a staff member: no thread, no answer. A failed check gets one honest line, never a score that was not measured.',
        l5: 'A "Remove" button deletes the thread. Only the member who posted the link or staff can press it.',
        l6: 'The stats card and `/stats` count the checks from the room this week. The command count stays 81.',
      },
    },
  },
};

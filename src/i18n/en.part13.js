// English texts, part 13 (v1.14.0): the shared flow. A choice first, then a
// short line, a Cancel on every step and a confirm that names the thing.
export default {
  flow: {
    step: 'Step {step} of {steps}',
    cancel: 'Cancel',
    back: 'Back',
    pick: 'Pick one',
    hint: 'What to do',
    problem: 'That did not work',
    done: 'Closed',
    cancelled: 'Nothing changed. Run the command again when you are ready.',
    expired: 'This flow is old. Run the command again.',
    confirmTitle: 'Confirm',
    wrongName: 'That is not the name. Type {thing} exactly.',
    many: '{count} entries. Pick one.',
    picked: 'Picked',
    pickedIntro: 'Here it is. The button opens it.',
    pickedLine: '`{value}`',
    link: {
      title: 'What do you want to do?',
      intro: 'Pick one action. Then the code, in one short form.',
      hint: 'The code comes from your Uplift account page. It is six digits and works once.',
      withCode: 'Link with a code',
      withCodeHint: 'The six digits from your account page',
      sites: 'My sites',
      sitesHint: 'Your published sites',
      codeHint: 'Six digits from your account page.',
      badCode: 'The code must be six digits. Run /link again and paste it as it is.',
    },
    unlink: {
      title: 'Unlink your account',
      intro: 'This removes the link to **{account}**.',
      what: 'What goes away',
      whatLine: 'The link between this Discord account and **{account}**. Your sites stay on the site.',
      hint: 'Type **{account}** in the form to confirm. Nothing happens if the name is wrong.',
      type: 'Type {account}',
      confirm: 'Unlink',
    },
    sites: {
      title: 'Which site?',
      hint: 'Pick one site. The next card opens it with its link.',
      picked: 'Your site',
    },
    builds: {
      title: 'Which build?',
      hint: 'Pick one build. The next card shows the score and the style.',
      picked: 'Your build',
    },
  },
  release: {
    items: {
      v1140: {
        l1: 'One shared flow for the commands that need input: a choice first, then one short line.',
        l2: '/link asks what you want to do, then takes the six-digit code in one form.',
        l3: '/unlink needs the account name typed in, so nothing goes away by accident.',
        l4: '/my-sites and /my-builds show a pick list as soon as you have more than five.',
        l5: 'Every step says where it is, has a Cancel, and a problem is one clear line.',
        l6: 'Five or fewer sites or builds keep the card they always had.',
      },
    },
  },
};

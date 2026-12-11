// English texts, part 16 (v1.17.0): the bot announces itself when it changes.
export default {
  release: {
    seeAll: 'See all versions',
    postedNow: 'The card for v{version} is in #changelog.',
    notPosted: 'The card did not go out. I will try again on the next start.',
    items: {
      v1170: {
        l1: 'On the first start after an update the bot posts one gold card in #changelog by itself.',
        l2: 'The card holds the section of that version, the version in the title and a link to every version.',
        l3: 'The version is stored only after the card went out, so a failed post is tried again on the next start.',
        l4: 'A first boot with no stored version saves the version quietly and posts nothing.',
        l5: 'One version is never posted twice.',
        l6: 'Staff can post the card at once with `/changelog post`. The command count stays 81.',
      },
    },
  },
};

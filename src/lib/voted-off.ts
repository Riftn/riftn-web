import i18n from '@/i18n';

export type VotedOffLevel = 'first' | 'second' | 'third';

export interface VotedOffPending {
  tokenId: number;
  nth: number;
  level: VotedOffLevel;
  at: string;
}

/** The warning for the 1st, 2nd and 3rd-or-later post voted off Home. */
export function votedOffMessage(level: VotedOffLevel): string {
  switch (level) {
    case 'second':
      return i18n.t(
        'votedOff.second',
        'This is the second time your post has been voted off the home feed. Users can auto-dislike your posts using their assistant and you might struggle getting back on the home feed',
      );
    case 'third':
      return i18n.t(
        'votedOff.third',
        "Not looking great out there but don't worry, as long as your content is legal and doesn't harm anyone or the integrity of the platform you can still use the app and reach your followers. Posts you mint onto the blockchain are also censorship resistant and can never be removed!",
      );
    default:
      return i18n.t(
        'votedOff.first',
        "Your post is no longer showing on the home feed, the community don't like your content. Riftn operates decentralized moderation where every like and dislike counts. For tips on making better content, speak with your assistant!",
      );
  }
}

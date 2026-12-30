/**
 * Words on the painted overlay.
 *
 * The painter is not a React tree, so it cannot call useTranslation. It takes
 * a translate function instead — the hook hands it the app's, in the
 * creator's language, which is the language their overlay speaks on every
 * other surface too. Without one it uses i18next directly once that is up,
 * and the English below before it is (and in tests).
 */
import i18n from 'i18next';

export type Translate = (key: string, options?: Record<string, unknown>) => string;

/** English for every key the painter reads, `_one` / `_other` for the counted ones. */
const ENGLISH: Record<string, string> = {
  'liveOverlay.eyebrow.follow': 'New follower',
  'liveOverlay.eyebrow.subscribe': 'New subscriber',
  'liveOverlay.eyebrow.subscribedTo': 'Subscribed · {{plan}}',
  'liveOverlay.eyebrow.gifted_one': 'Gifted a sub',
  'liveOverlay.eyebrow.gifted_other': 'Gifted {{count}} subs',
  'liveOverlay.eyebrow.share': 'Shared the stream',
  'liveOverlay.eyebrow.join': 'Just joined',
  'liveOverlay.giftedSubs_one': '{{name}} gifted a sub!',
  'liveOverlay.giftedSubs_other': '{{name}} gifted {{count}} subs!',
  'liveOverlay.someone': 'Someone',
  'liveOverlay.newFollower': 'New follower: {{name}}',
  'liveOverlay.newSubscriber': 'New subscriber: {{name}}',
  'liveOverlay.subscribedTo': '{{name}} subscribed to {{plan}}',
  'liveOverlay.shared': '{{name}} shared the stream',
  'liveOverlay.joined': '{{name}} joined',
  'liveOverlay.goalReached': 'Goal reached!',
  'liveOverlay.followersUnit': 'followers',
  'liveOverlay.topSupporters': 'Top supporters',
  'liveOverlay.tipped': '{{name}} sent a gift',
  'liveOverlay.wheelLanded': '{{name}} spun: {{result}}',
  'liveOverlay.subathon': 'Subathon',
  'liveOverlay.subathonOver': "Time's up",
  'liveOverlay.pointsTitle': 'Most loyal viewers',
  'liveOverlay.points_one': '{{formatted}} point',
  'liveOverlay.points_other': '{{formatted}} points',
  'liveOverlay.level': 'Level {{level}}',
  'liveOverlay.streak_one': '{{count}}-week streak',
  'liveOverlay.streak_other': '{{count}}-week streak',
  'liveOverlay.tipJar': 'Gift jar',
  'liveOverlay.poll.closed': 'Voting closed',
  'liveOverlay.poll.votes_one': '{{count}} vote',
  'liveOverlay.poll.votes_other': '{{count}} votes',
  'liveOverlay.poll.howToVote_one': 'Type {{command}} and a number in chat to vote · {{count}} vote',
  'liveOverlay.poll.howToVote_other': 'Type {{command}} and a number in chat to vote · {{count}} votes',
  'liveOverlay.fx.streamEffects': 'Stream effects',
  'liveOverlay.fx.gift': 'Gift',
  'liveOverlay.fx.andMore_one': '{{name}} and {{n}} more',
  'liveOverlay.fx.andMore_other': '{{name}} and {{n}} more',
  'liveOverlay.fx.viewer': 'A viewer',
  'liveOverlay.fx.firstSpot': 'The first spot is open',
  'liveOverlay.fx.waiting': 'Waiting for the first one',
  'liveOverlay.fx.hype': 'Hype train',
  'liveOverlay.fx.votes_one': '{{n}} vote',
  'liveOverlay.fx.votes_other': '{{n}} votes',
  'liveOverlay.fx.closed': 'Closed',
  'liveOverlay.fx.did.tip': 'sent {{amount}} {{tokens}}',
  'liveOverlay.fx.did.follow': 'followed',
  'liveOverlay.fx.did.share': 'shared the stream',
  'liveOverlay.fx.did.subscribe': 'subscribed',
  'liveOverlay.fx.did.giftSub_one': 'gifted {{n}} sub',
  'liveOverlay.fx.did.giftSub_other': 'gifted {{n}} subs',
  'liveOverlay.fx.goal.tips': 'Gift goal',
  'liveOverlay.fx.goal.followers': 'Follower goal',
  'liveOverlay.fx.tier.subscriber': 'Subscriber is here',
  'liveOverlay.fx.tier.supporter': 'Supporter is back',
  'liveOverlay.fx.tier.vip': 'VIP is here',
  'liveOverlay.fx.tier.level': 'Loyal viewer is here',
  'liveOverlay.fx.game.vote': 'Vote now',
  'liveOverlay.fx.game.hitsLeft_one': '{{n}} hit left',
  'liveOverlay.fx.game.hitsLeft_other': '{{n}} hits left',
  'liveOverlay.fx.game.bossDown': 'Boss defeated',
  'liveOverlay.fx.game.bossAway': 'The boss got away',
  'liveOverlay.fx.game.locked': 'Predictions locked',
  'liveOverlay.fx.game.right_one': '{{n}} called it',
  'liveOverlay.fx.game.right_other': '{{n}} called it',
  'liveOverlay.fx.game.dropping': 'Dropping',
  'liveOverlay.fx.game.noVotes': 'No votes this time',
  'liveOverlay.fx.game.draw': "It's a draw",
  'liveOverlay.fx.game.wins': '{{name}} wins',
  'liveOverlay.fx.game.king': 'King of the Stream',
  'liveOverlay.fx.game.behind_one': '{{name}} is {{n}} point behind',
  'liveOverlay.fx.game.behind_other': '{{name}} is {{n}} points behind',
  'liveOverlay.fx.scene.starting': 'Starting soon',
  'liveOverlay.fx.scene.anyMoment': 'Any moment now',
  'liveOverlay.fx.scene.here': 'Already here',
  'liveOverlay.fx.scene.chat': 'Chat',
  'liveOverlay.fx.scene.sayHi': 'Say hi in the chat',
  'liveOverlay.fx.scene.gameplay': 'Playing now',
  'liveOverlay.fx.scene.interview': 'In conversation',
  'liveOverlay.fx.scene.intermission': 'Intermission',
  'liveOverlay.fx.scene.soon': 'Soon',
  'liveOverlay.fx.scene.brb': 'Be right back',
  'liveOverlay.fx.scene.away': 'Away for {{time}}',
  'liveOverlay.fx.scene.ending': 'Thanks for watching',
  'liveOverlay.fx.scene.liveFor': 'Live for {{time}}',
  'liveOverlay.fx.scene.thanks': 'Thank you',
  'liveHype.train.level': 'Hype Train · Level {{level}}',
  'liveHype.train.endedLevel': 'Hype Train finished level {{level}}!',
  'liveHype.train.ended': 'Hype Train ended',
  'liveHype.train.thanks_one': 'Thanks to {{count}} supporter',
  'liveHype.train.thanks_other': 'Thanks to {{count}} supporters',
};

function interpolate(template: string, options: Record<string, unknown> | undefined): string {
  return template.replace(/\{\{(\w+)\}\}/g, (_, name: string) => String(options?.[name] ?? ''));
}

/** English straight from the table above; `defaultValue` for anything not in it (gift tier names). */
export const englishTranslate: Translate = (key, options) => {
  const count = options?.count;
  const counted = typeof count === 'number' ? ENGLISH[`${key}_${count === 1 ? 'one' : 'other'}`] : undefined;
  const template = counted ?? ENGLISH[key] ?? (typeof options?.defaultValue === 'string' ? options.defaultValue : key);
  return interpolate(template, options);
};

/** The app's i18next once it is initialised, English until then. */
export const defaultTranslate: Translate = (key, options) =>
  i18n.isInitialized ? String(i18n.t(key, options as never)) : englishTranslate(key, options);

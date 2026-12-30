import i18n from 'i18next';
import { timesText } from '@/lib/earnings-insights';

/** 500000 reads 500,000, and a small coin amount keeps its decimals. Text that is not a plain number stays as it came. */
function groupedAmount(amount: number | string): string {
  const value = Number(amount);
  return Number.isFinite(value) ? value.toLocaleString(undefined, { maximumFractionDigits: 8 }) : String(amount);
}

// Older language packs include a party popper. Remove it from the template
// before inserting a title or tier, which may contain the same character.
export function notificationCelebration(
  t: (key: string, options?: any) => string,
  key: string,
  values: { title?: string; tier?: string; defaultValue?: string } = {},
): string {
  const template = t(key, { skipInterpolation: true, defaultValue: values.defaultValue });
  return template.replace(/^🎉\s*|\s*🎉$/gu, '')
    .replace(/{{\s*(title|tier)\s*}}/g, (_, field: 'title' | 'tier') => values[field] ?? '');
}

// The numbered English milestone comes preformatted, bypassing the locale
// template. Only remove its known prefix, never emoji in arbitrary previews.
export function notificationDisplayText(type: string, content: string): string {
  return type === 'video_milestone'
    ? content.replace(/^🎉\s+(?=Your post reached (?:\d|a new milestone))/, '')
    : content;
}

type NotificationContent = {
  type: string;
  actorUsername?: string;
  actorAddress?: string;
  actor?: { displayName?: string; username?: string };
  content?: string;
  commentPreview?: string;
  reaction?: string;
  amount?: number;
  currency?: string;
  aggregatedCount?: number;
  latestActorNames?: string[];
  /**
   * Badge lending rows carry the loan itself here: which tier was lent, which
   * end of it the reader was on, and why it ended. The tier has to come off the
   * row rather than off the account — the sentence has to keep saying what was
   * lent long after the loan ended and the balance moved on.
   */
  metadata?: {
    tier?: string;
    previousTier?: string;
    role?: 'grantor' | 'grantee';
    reason?: string;
    [key: string]: unknown;
  };
};

const fractionTradeTypes = new Set([
  'fraction_sold', 'fraction_purchased', 'fraction_offer', 'fraction_offer_accepted',
  'fraction_offer_rejected', 'fraction_delivered', 'fraction_settled',
]);

export function fractionSaleContent(
  item: Pick<NotificationContent, 'type' | 'content'>,
  t: (key: string, options?: any) => string,
): string | null {
  if (!fractionTradeTypes.has(item.type) || !item.content) return null;
  // Older sales have no fixed wording. Offer and fulfillment rows can also contain balances.
  const sale = item.type === 'fraction_sold' || item.type === 'fraction_purchased';
  const pattern = sale
    ? /(\b)(\d+(?:[.,]\d+)*)\s+\$?DHB\b/g
    : /(\b(?:paid|pay|for|offer of|offered|at)\s+)(\d+(?:[.,]\d+)*)\s+\$?DHB\b/gi;
  const text = item.content.replace(pattern, (_, prefix, amount) =>
    prefix + t('notifications.tokenAmount', { amount: groupedAmount(amount) }),
  );
  return text === item.content ? null : text;
}

/** A spike or dip in earnings or views, for somebody who asked to be told. Null (the server's English) when a field is missing. */
function earningsAlertContent(item: NotificationContent, t: (key: string, options?: any) => string): string | null {
  const { swing, metric, pct, date } = item.metadata ?? {};
  if (typeof pct !== 'number' || typeof date !== 'string') return null;
  const earned = metric === 'earned';
  if (swing === 'down') {
    const below = { pct: Math.abs(pct) };
    return earned
      ? t('earningsInsights.pushDownEarned', { defaultValue: 'Your earnings are {{pct}}% below your usual over the last 3 days', ...below })
      : t('earningsInsights.pushDownViews', { defaultValue: 'Your views are {{pct}}% below your usual over the last 3 days', ...below });
  }
  const up = { times: timesText(pct), day: new Date(`${date}T12:00:00Z`).toLocaleDateString(i18n.language || 'en', { weekday: 'long', day: 'numeric', month: 'short', timeZone: 'UTC' }) };
  return earned
    ? t('earningsInsights.pushUpEarned', { defaultValue: 'You earned {{times}} your usual day on {{day}}', ...up })
    : t('earningsInsights.pushUpViews', { defaultValue: 'Your posts got {{times}} your usual views on {{day}}', ...up });
}

/** Translate event wording at render time; leave names and custom messages intact. */
export function localizedNotificationContent(
  item: NotificationContent,
  t: (key: string, options?: any) => string,
): string | null {
  const sale = fractionSaleContent(item, t);
  if (sale) return sale;
  if (item.type === 'system' && item.metadata?.kind === 'team_invite') {
    // Older invitations only included the sender's handle in the English copy.
    const sender = typeof item.metadata.ownerUsername === 'string'
      ? item.metadata.ownerUsername : item.content?.match(/^@([^\s]+) invited you /)?.[1];
    const title = t('teamAccess.title', { defaultValue: 'Team' });
    const invites = t('teamAccess.invitesHeading', { defaultValue: 'Invites for you' });
    return sender ? `${title} · ${invites} · @${sender}` : `${title} · ${invites}`;
  }

  if (item.type === 'system' && item.metadata?.kind === 'earnings_alert') return earningsAlertContent(item, t);

  // Climbing a rung has no actor — nobody did it to the reader — so it is
  // answered above the guard below, which exists to hand anything without a
  // name back to the server's own English sentence.
  if (item.type === 'badge_tier_up') {
    return notificationCelebration(t, 'notifications.badgeTierUp', {
      tier: item.metadata?.tier || t('notifications.badgeGenericTier'),
    });
  }
  // Losing the last rung is a different sentence, not the same one with an
  // empty tier in it — so the row carries no tier at all in that case, and
  // the absence is what picks the wording.
  if (item.type === 'badge_tier_down') {
    return item.metadata?.tier
      ? t('notifications.badgeTierDown', { tier: item.metadata.tier })
      : t('notifications.badgeTierLost');
  }
  const name = item.actor?.displayName || item.actorUsername || item.actor?.username || item.latestActorNames?.[0] || item.actorAddress
    // Somebody who tips without their name.
    || (item.type === 'tip' ? t('liveOverlay.someone', { defaultValue: 'Someone' }) : '');
  if (!name) return null;
  const count = item.aggregatedCount ?? 1;
  const multipleActors = count > 1 && (item.type === 'following' || new Set(item.latestActorNames).size > 1);
  const actor = multipleActors
    ? `${name}, ${t('notifications.nOthers', { count: count - 1 })}`
    : name;
  if (count > 1 && !multipleActors && item.type === 'like') {
    return t('notifications.likedPosts', { name, count });
  }
  if (item.type === 'story_comment') {
    // The comment itself rides along, the way the push shows it.
    const sentence = t(item.metadata?.reply ? 'notifications.custom.storyCommentReply' : 'notifications.custom.storyComment', { name: actor });
    const said = item.commentPreview?.trim();
    return said ? `${sentence}: “${said}”` : sentence;
  }
  if (item.type === 'comment_like' && item.commentPreview) {
    return t('notifications.likedCommentPreview', { name: actor, preview: item.commentPreview });
  }
  if (item.type === 'following' && item.content?.toLowerCase().includes('requested')) {
    return t('reactionInfo.followRequest', { name: actor });
  }
  const keys: Record<string, string> = {
    like: 'reactionInfo.reactedPost',
    comment: 'notifications.commentedPost',
    comment_reply: 'notifications.repliedComment',
    comment_like: 'notifications.likedComment',
    following: 'notifications.startedFollowing',
    subscription: 'notifications.subscribedPlan',
    ppv_purchase: 'notifications.purchasedContent',
    livestream_start: 'notifications.startedStreaming',
    creator_post: 'notifications.creatorPosted',
    repost: 'reactionInfo.repostedPost',
    quote: 'reactionInfo.quotedPost',
    mention: 'reactionInfo.mentionedYou',
    follow_request: 'reactionInfo.followRequest',
    follow_request_accepted: 'reactionInfo.followAccepted',
    signal_flare: 'reactionInfo.signalFlare',
    coauthor_invite: 'notifications.coAuthorInvite',
    coauthor_accepted: 'notifications.coAuthorAccepted',
    story_like: 'notifications.custom.storyLiked',
    story_mention: 'notifications.custom.storyMention',
  };
  // Badge lending. Four sentences from three types, because one of them — a
  // loan ending — is the same event read from opposite ends, and a loan that
  // lapsed on a sell-down was nobody's decision to explain.
  if (item.type.startsWith('badge_deleg')) {
    const tier = item.metadata?.tier || t('notifications.badgeGenericTier');
    if (item.type === 'badge_delegated') return t('notifications.badgeLent', { name: actor, tier });
    if (item.type === 'badge_delegation_changed') {
      return t('notifications.badgeLoanRetiered', { name: actor, tier });
    }
    const lapsed = item.metadata?.reason === 'slots' || item.metadata?.reason === 'unbadged';
    if (item.metadata?.role === 'grantor') {
      return lapsed
        ? t('notifications.badgeLoanDropped', { name: actor, tier })
        : t('notifications.badgeHandedBack', { name: actor, tier });
    }
    return lapsed
      ? t('notifications.badgeLoanLapsed', { name: actor, tier })
      : t('notifications.badgeTakenBack', { name: actor, tier });
  }
  if (item.type === 'tip') {
    const currency = item.currency && item.currency.toUpperCase() !== 'DHB' ? item.currency : null;
    const amount = item.amount
      ? ` ${currency ? `${groupedAmount(item.amount)} ${currency}` : t('notifications.tokenAmount', { amount: groupedAmount(item.amount) })}`
      : '';
    return t('notifications.tippedYou', { name: actor }) + amount;
  }
  const key = keys[item.type];
  return key ? t(key, { name: actor }) : null;
}

/**
 * The posts a "reacted to N of your posts" row covers. One person's likes over
 * a day arrive as a single row whose metadata lists the posts; any other row
 * covers just its own post.
 */
export function likedPostTokenIds(item: { tokenId?: number | string | null; metadata?: { likedPosts?: unknown } | null }): number[] {
  const listed = item.metadata?.likedPosts;
  if (Array.isArray(listed) && listed.length) {
    return listed.map((p: any) => Number(p?.tokenId)).filter((id) => Number.isFinite(id));
  }
  const own = item.tokenId == null ? NaN : Number(item.tokenId);
  return Number.isFinite(own) ? [own] : [];
}

/** How many posts a row stands for: the grouped count for a person's likes, else one. */
export function likedPostCount(item: { aggregatedCount?: number; metadata?: { likedPosts?: unknown } | null }): number {
  const listed = item.metadata?.likedPosts;
  return Array.isArray(listed) && listed.length ? Math.max(item.aggregatedCount ?? listed.length, listed.length) : 1;
}

/** Different posts behind several rows of one person: two comments on one post are one post. */
export function groupedPostCount(rows: (Parameters<typeof likedPostTokenIds>[0] & Parameters<typeof likedPostCount>[0])[]): number {
  const posts = new Set(rows.flatMap(likedPostTokenIds));
  const pastTheList = rows.reduce((sum, row) => sum + Math.max(0, likedPostCount(row) - Math.max(1, likedPostTokenIds(row).length)), 0);
  // A row that names no post can't be matched to another one, so it counts for itself.
  const unnamed = rows.filter((row) => !likedPostTokenIds(row).length).length;
  return posts.size + pastTheList + unnamed;
}

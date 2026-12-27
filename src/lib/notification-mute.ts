import type { NotificationKey } from '@/lib/api/dehub/push';

/**
 * Which Settings switch a notification row belongs to. Mirrors the server's
 * checkTypePreference (riftn-backend notification.service). Account alerts,
 * announcements and messages are left out on purpose: they can't be muted
 * from a row.
 */
const TYPE_KEY: Record<string, NotificationKey> = {
  like: 'likes',
  repost: 'likes',
  quote: 'likes',
  story_like: 'likes',
  comment: 'comments',
  comment_like: 'comments',
  story_comment: 'comments',
  comment_reply: 'commentReplies',
  creator_comment_reply: 'commentReplies',
  mention: 'mentions',
  story_mention: 'mentions',
  coauthor_invite: 'mentions',
  coauthor_accepted: 'mentions',
  following: 'newFollowers',
  follow_request: 'newFollowers',
  follow_request_accepted: 'newFollowers',
  tip: 'tips',
  subscription: 'subscriptions',
  ppv_purchase: 'ppvPurchases',
  video_milestone: 'milestones',
  livestream_start: 'livestreamStart',
  signal_flare: 'livestreamStart',
  creator_post: 'livestreamStart',
};

export function notificationMuteKey(type: string | undefined | null): NotificationKey | null {
  return (type && TYPE_KEY[type]) || null;
}

export interface NotificationMutedAccount {
  address: string;
  username: string | null;
  displayName: string | null;
  avatarImageUrl: string | null;
}

export const mutedAccountsKey = (wallet?: string | null) => ['notification-muted-accounts', wallet?.toLowerCase() ?? null];

export async function listNotificationMutedAccounts(): Promise<NotificationMutedAccount[]> {
  const { apiCall } = await import('@/lib/api/dehub/core');
  const res = await apiCall<{ items: NotificationMutedAccount[] }>('/api/notification/muted-accounts', { requiresAuth: true });
  return res?.items ?? [];
}

export async function setNotificationMutedAccount(address: string, muted: boolean): Promise<boolean> {
  const { apiCall } = await import('@/lib/api/dehub/core');
  const res = await apiCall<{ muted: boolean }>(`/api/notification/muted-accounts/${address.toLowerCase()}`, {
    method: 'PATCH', requiresAuth: true, body: { muted },
  });
  return !!res?.muted;
}

/** Turn one type fully off (in-app and push) or fully back on. */
export async function setNotificationTypeEnabled(key: NotificationKey, enabled: boolean) {
  const { updateProfile } = await import('@/lib/api/dehub/users');
  return updateProfile({
    notificationPreferences: JSON.stringify({ inApp: { [key]: enabled }, push: { [key]: enabled } }),
  });
}

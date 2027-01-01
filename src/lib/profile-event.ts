import type { NavigateFunction } from 'react-router-dom';
import type { ImagePost, TextPost } from '@/types/feed.types';
import { isSubscriberGated } from './content-gate';
import { findDehubLinks } from './dehub-links';

/** Only an unambiguous event can take the place of the profile viewer. */
export function openProfileEvent(post: ImagePost | TextPost, navigate: NavigateFunction): boolean {
  if (post.isQuotePost || post.layout === 'comic' || (post.type === 'post' && post.articleBody) ||
      post.contentRating === 'mature' || post.spoilerText ||
      (post.visibility && post.visibility !== 'public')) return false;

  if (isSubscriberGated(post.subscriberPlans, !!post.isOwner)) return false;
  if (!post.isOwner && !post.isUnlocked && (post.isLocked ||
      (post.type === 'image' && (post.isPPV || post.isW2E)))) return false;

  const body = post.type === 'image' ? post.description || post.caption : post.content;
  const links = findDehubLinks([post.title === body ? undefined : post.title, body].filter(Boolean).join('\n'));
  const link = links[0];
  if (links.length !== 1 || link.kind !== 'event' || post.hiddenLinkPreviews?.includes(link.raw)) return false;
  const number = Number(link.eventNumber);
  if (!Number.isSafeInteger(number) || number <= 0) return false;

  navigate(`/app/events/${link.eventNumber}`, { state: { fromProfile: true } });
  return true;
}

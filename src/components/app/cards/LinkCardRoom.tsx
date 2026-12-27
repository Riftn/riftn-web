import type { DehubLinkKind, DehubLinkMatch } from '@/lib/dehub-links';
import { cn } from '@/lib/utils';

/** As tall as each card is while it asks for its own answer. */
const HEIGHT: Partial<Record<DehubLinkKind, string>> = {
  post: 'h-40',
  profile: 'h-16',
  community: 'h-16',
  communityInvite: 'h-16',
  store: 'h-16',
  listing: 'h-24',
  event: 'h-40',
  stage: 'h-36',
  bounty: 'h-20',
  app: 'h-[72px]',
  proposal: 'h-32',
  skill: 'h-28',
  featureRequest: 'h-[132px]',
  page: 'h-[62px]',
};

/**
 * A link card's place from the first moment its line is drawn. The card comes
 * in steps (its code, then what it is about); without this each step pushed
 * down everything under it, in a chat several cards at once.
 *
 * Films keep none, on purpose (FilmLinkEmbed), and a game's score card is a
 * wide picture whose height is not known here.
 */
export function LinkCardRoom({ link, compact = false }: { link: DehubLinkMatch; compact?: boolean }) {
  // A post linked by its name is looked up first, in a row of its own.
  const post = link.kind === 'post' && !!link.tokenId;
  const height = link.kind === 'post' && !post ? 'h-24' : HEIGHT[link.kind];
  if (!height || link.pagePath?.startsWith('/arcade')) return null;
  return (
    <div
      aria-hidden="true"
      data-link-card-room
      className={cn('theme-skeleton animate-pulse', post ? 'rounded-2xl' : 'mt-2 rounded-xl', post && compact ? 'w-[280px] max-w-full' : 'w-full', height)}
    />
  );
}

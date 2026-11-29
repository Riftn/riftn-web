import type { CSSProperties, MouseEvent, ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowUpRight, Eye, Heart, UserRound } from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { formatCount } from '@/lib/format-count';
import type { PostMomentDetails, PostMomentKind } from './post-moment';

/** Widest share of the Moment a card takes. */
export const SHARED_MOMENT_CARD_FRACTION = 0.78;
/** Tallest share of the Moment a card takes, header and footer included. */
export const SHARED_MOMENT_CARD_MAX_HEIGHT = 0.8;
/** Room kept for the card's header (photo + name) and footer (2 lines + counts). */
export const SHARED_MOMENT_CARD_CHROME = 128;

/** Media keeps its own shape, between a tall phone video and a wide photo. */
export function clampMomentRatio(ratio: number | undefined | null, kind?: PostMomentKind): number {
  const fallback = kind === 'video' ? 9 / 16 : 1;
  if (!ratio || !Number.isFinite(ratio) || ratio <= 0) return fallback;
  return Math.min(1.91, Math.max(9 / 16, ratio));
}

/** The card's width on a stage of this size; matches the CSS in stories.css. */
export function sharedCardWidth(stageW: number, stageH: number, ratio: number): number {
  const widest = stageW * SHARED_MOMENT_CARD_FRACTION;
  return Math.max(Math.min(widest, 220), Math.min(widest, (stageH * SHARED_MOMENT_CARD_MAX_HEIGHT - SHARED_MOMENT_CARD_CHROME) * ratio));
}

/**
 * A post quoted in a Moment: creator on top, the media at its real shape,
 * two lines of the post's words and its counts underneath. Text posts show
 * their words in place of media. `fill` makes the post cover the Moment with
 * a small creator chip instead.
 */
export function SharedMomentCard({ children, details, fallback, kind = 'photo', ratio, fill, pending, onActivate, activateLabel, style }: {
  children?: ReactNode;
  details?: PostMomentDetails | null;
  fallback?: PostMomentDetails;
  kind?: PostMomentKind;
  ratio?: number;
  fill?: boolean;
  pending?: boolean;
  /** Keyboard / screen reader activation. Taps are handled by the host. */
  onActivate?: (event: MouseEvent<HTMLButtonElement>) => void;
  activateLabel?: string;
  style?: CSSProperties;
}) {
  const { t } = useTranslation();
  const name = details?.authorName || fallback?.authorName;
  const handle = details?.authorHandle || fallback?.authorHandle;
  const avatar = details?.avatarUrl || fallback?.avatarUrl;
  const isText = kind === 'text';
  const words = [details?.title, details?.description].filter(Boolean).join(isText ? '\n\n' : ' · ');
  const showStats = !!details && ((details.views ?? 0) > 0 || (details.likes ?? 0) > 0);
  const head = (
    <span data-sm-head>
      <Avatar className="size-8 shrink-0" data-sm-avatar>
        {avatar && <AvatarImage src={avatar} alt="" className="object-cover" />}
        <AvatarFallback className="bg-white/15 text-xs text-white">
          {name ? name.slice(0, 1).toUpperCase() : <UserRound className="size-4" />}
        </AvatarFallback>
      </Avatar>
      <span data-sm-who>
        <span data-sm-name dir="auto">{name || t('stories.fromAPost', { defaultValue: 'From a post' })}</span>
        {handle && handle !== name && <span data-sm-handle dir="ltr">@{handle}</span>}
      </span>
      <ArrowUpRight data-sm-arrow aria-hidden className="size-4 shrink-0" />
    </span>
  );
  return (
    <div
      data-sm-card
      data-kind={kind}
      data-fill={fill ? '' : undefined}
      style={{ '--sm-ratio': clampMomentRatio(ratio, kind), ...style } as CSSProperties}
    >
      {head}
      {!isText && <div data-sm-media>{children}</div>}
      {isText ? (
        <div data-sm-body dir="auto">
          {words || (pending ? <span data-sm-skeleton /> : t('stories.postDetailsUnavailable', { defaultValue: 'Post details unavailable' }))}
        </div>
      ) : words ? (
        <p data-sm-text dir="auto">{words}</p>
      ) : pending ? (
        <p data-sm-text><span data-sm-skeleton /></p>
      ) : null}
      {showStats && (
        <span data-sm-stats>
          {(details!.views ?? 0) > 0 && <span><Eye aria-hidden className="size-3.5" />{formatCount(details!.views ?? 0)}</span>}
          {(details!.likes ?? 0) > 0 && <span><Heart aria-hidden className="size-3.5" />{formatCount(details!.likes ?? 0)}</span>}
        </span>
      )}
      {isText && children}
      {onActivate && (
        <button type="button" data-sm-open onClick={onActivate}
          aria-label={activateLabel ?? t('stories.openPostBy', { defaultValue: 'Open post by {{name}}', name: name || '' })} />
      )}
    </div>
  );
}

/**
 * Post Like Icon
 * ==============
 * The like glyph on a post, Short or comment readout (grid badges, stat tiles,
 * mini players): a heart by default, the thumbs-up for anyone who switched the
 * heart off in Settings. Same choice the action bar's tap button follows.
 */

import type { ComponentProps } from 'react';
import { HeartIcon } from './HeartIcon';
import ThumbsUp from '@/components/ui/cut-icons/like';
import { usePostHeart } from '@/lib/post-heart';

type PostLikeIconProps = ComponentProps<typeof ThumbsUp> & { liked?: boolean };

export function PostLikeIcon({ liked = false, ...props }: PostLikeIconProps) {
  const heart = usePostHeart();
  return heart ? <HeartIcon liked={liked} className={props.className} /> : <ThumbsUp {...props} />;
}

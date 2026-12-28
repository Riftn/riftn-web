/**
 * Post Like Icon
 * ==============
 * The like glyph on a post, Short or comment readout (grid badges, stat tiles,
 * mini players): always the heart, the same glyph the action bar's tap button wears.
 */

import type { ComponentProps } from 'react';
import { HeartIcon } from './HeartIcon';
import ThumbsUp from '@/components/ui/cut-icons/like';

type PostLikeIconProps = ComponentProps<typeof ThumbsUp> & { liked?: boolean };

export function PostLikeIcon({ liked = false, className }: PostLikeIconProps) {
  return <HeartIcon liked={liked} className={className} />;
}

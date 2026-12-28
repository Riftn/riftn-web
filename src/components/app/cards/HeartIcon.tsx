/**
 * Heart Icon
 * ==========
 * The heart on a post, Short or comment. Not liked: a round outline in the
 * text colour. Liked: flat #ff2d55 with a hairline light edge inside and a
 * soft red glow behind (lighter on light themes; index.css .riftn-heart).
 * Liking grows the fill in from 60% over 280ms while the outline fades;
 * unliking shrinks it to 85% and fades it in 180ms. Only a change animates,
 * so a liked post scrolling into view just shows the heart.
 */

import { useEffect, useRef, useState } from 'react';
import { cn } from '@/lib/utils';

export const HEART_PATH =
  'M12 20.6c-.3 0-.6-.1-.8-.3C7.4 17 3 13.4 3 8.9 3 6.1 5.1 4 7.8 4c1.7 0 3.2.9 4.2 2.3C13 4.9 14.5 4 16.2 4 18.9 4 21 6.1 21 8.9c0 4.5-4.4 8.1-8.2 11.4-.2.2-.5.3-.8.3Z';

interface HeartIconProps {
  liked?: boolean;
  className?: string;
}

export function HeartIcon({ liked = false, className }: HeartIconProps) {
  const was = useRef(liked);
  const [grow, setGrow] = useState(false);
  useEffect(() => {
    if (liked && !was.current) setGrow(true);
    if (!liked) setGrow(false);
    was.current = liked;
  }, [liked]);

  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      className={cn('riftn-heart', className)}
      data-liked={liked ? '' : undefined}
      data-grow={grow ? '' : undefined}
    >
      <path className="riftn-heart__line" d={HEART_PATH} fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinejoin="round" />
      <g className="riftn-heart__fill">
        <path d={HEART_PATH} fill="#ff2d55" stroke="none" />
        <path d={HEART_PATH} fill="none" stroke="#ffffff" strokeOpacity={0.22} strokeWidth={0.5} transform="translate(12 12.3) scale(0.92) translate(-12 -12.3)" />
      </g>
    </svg>
  );
}

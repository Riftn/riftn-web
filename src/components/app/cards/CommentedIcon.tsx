/**
 * The comment button once the viewer has commented: the bubble fills in like a
 * liked thumb, and its three lines (cut through the fill) draw in left to
 * right, then a glint runs across them. Plays the first time a post's button
 * lights up this session and on each fresh comment; otherwise it sits still.
 */
import { useId, useState } from 'react';
import { cn } from '@/lib/utils';
import './commented-icon.css';

const BUBBLE = 'M5 6H21Q27 6 27 12V26L20 21H11Q5 21 5 15Z';
const LINE_X = 10.5;
const LINE_H = 1.9;
const LINES = [
  { y: 9.6, w: 11 },
  { y: 12.75, w: 7.9 },
  { y: 15.9, w: 11 },
];
const GLINT_W = 2.4;

// Posts whose bubble already played this session: scrolling back shows it
// still, so a feed of commented posts never keeps animating.
const played = new Set<string>();

export function CommentedIcon({ className, playKey, postId }: { className?: string; playKey: number; postId: string }) {
  const maskId = `commented-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const [play] = useState(() => {
    const first = !played.has(postId);
    played.add(postId);
    return first || playKey > 0;
  });
  const animate = play || playKey > 0;
  return (
    <svg
      // A new key restarts the CSS animation on each fresh comment.
      key={playKey}
      viewBox="0 0 32 32"
      className={cn('commented-icon', className)}
      data-play={animate ? '' : undefined}
      aria-hidden="true"
    >
      <defs>
        <mask id={maskId} x="0" y="0" width="32" height="32" maskUnits="userSpaceOnUse">
          <rect x="0" y="0" width="32" height="32" fill="#fff" />
          {LINES.map((l, i) => (
            <rect key={`l${i}`} data-line={i} x={LINE_X} y={l.y} width={l.w} height={LINE_H} rx={LINE_H / 2} fill="#000" />
          ))}
          {LINES.map((l, i) => (
            <rect
              key={`g${i}`}
              data-glint={i}
              x={LINE_X - GLINT_W}
              y={l.y}
              width={GLINT_W}
              height={LINE_H}
              fill="#fff"
              style={{ ['--glint-run' as string]: `${l.w + GLINT_W}px` }}
            />
          ))}
        </mask>
      </defs>
      <path d={BUBBLE} fill="currentColor" stroke="currentColor" strokeWidth={2.4} strokeLinejoin="round" mask={`url(#${maskId})`} />
    </svg>
  );
}

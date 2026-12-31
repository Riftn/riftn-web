import { useCallback, useEffect } from 'react';
import { InlineEmoji } from '@/components/app/emoji/EmojiText';
import { animatedChatEmojiSrc, prefersReducedMotion, withEmojiClip } from '@/lib/chat-reaction-motion';
import { useClipPlayer } from './ReactionArrival';

/** A private message that is one emoji: big, no bubble. The common ones move once when they show, and again when pointed at. */
export function SoloEmoji({ emoji }: { emoji: string }) {
  const { play, stage, start, drawn } = useClipPlayer();
  const move = useCallback(() => {
    const src = animatedChatEmojiSrc(emoji);
    if (!src || prefersReducedMotion()) return;
    withEmojiClip(src, (clip) => { if (clip) start(clip, false); }, (clip) => start(clip, false));
  }, [emoji, start]);
  useEffect(() => { move(); }, [move]);

  return (
    <span data-solo-emoji className="relative inline-flex h-16 min-w-16 select-none items-center justify-center text-[48px] leading-none" onPointerEnter={move}>
      <span className="dehub-reaction-still inline-flex items-center" data-covered={stage === 'on' ? 'fade' : undefined}>
        <InlineEmoji value={emoji} />
      </span>
      {play && (
        <img
          key={play.id}
          src={play.url}
          alt=""
          aria-hidden="true"
          draggable={false}
          onLoad={() => drawn(play.id)}
          data-show={stage === 'on' ? 'fade' : stage === 'melt' ? 'out' : undefined}
          className="dehub-reaction-clip"
          style={{ width: '1.2em', height: '1.2em' }}
        />
      )}
    </span>
  );
}

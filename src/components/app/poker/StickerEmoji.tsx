import { animatedChatEmojiSrc } from '@/lib/chat-reaction-motion';
import type { PokerSticker } from '@/lib/api/dehub/poker';
import { STICKER_EMOJI } from './words';

/** The moving emoji of a sticker. */
export function StickerEmoji({ id, size }: { id: string; size: number }) {
  const emoji = STICKER_EMOJI[id as PokerSticker], src = emoji && animatedChatEmojiSrc(emoji);
  return src ? <img src={src} alt="" width={size} height={size} className="shrink-0" style={{ width: size, height: size }} /> : null;
}

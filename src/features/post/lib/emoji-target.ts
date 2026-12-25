/**
 * Which composer field the emoji button writes into. Pressing the button
 * takes focus, so the field the reader was last in is remembered here: the
 * title input or the post text. One composer is open at a time.
 */
export const emojiTarget: { current: 'title' | 'body' } = { current: 'body' };
/** Where the caret last sat in the title. */
export const titleCaret: { current: number } = { current: 0 };

/** The title with the emoji put in at the remembered caret, kept within max. */
export function titleWithEmoji(title: string, emoji: string, max = 140): { text: string; caret: number } | null {
  if (title.length + emoji.length > max) return null;
  const at = Math.min(Math.max(0, titleCaret.current), title.length);
  return { text: title.slice(0, at) + emoji + title.slice(at), caret: at + emoji.length };
}

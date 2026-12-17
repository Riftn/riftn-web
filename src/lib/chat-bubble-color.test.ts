import { describe, expect, it } from 'vitest';
import { CHAT_BUBBLE_COLORS, CHAT_BUBBLE_HEX, bubbleInk, chatBubbleVars, getChatBubbleColor, setChatBubbleColor } from './chat-bubble-color';

describe('chat bubble colours', () => {
  it('offers six colours, each with white text that reads', () => {
    expect(CHAT_BUBBLE_COLORS).toHaveLength(6);
    for (const color of CHAT_BUBBLE_COLORS) expect(bubbleInk(CHAT_BUBBLE_HEX[color])).toBe('#ffffff');
    expect(bubbleInk('#fde68a')).toBe('#0b0b0c');
  });

  it('keeps the choice per chat on this device', () => {
    setChatBubbleColor('chat-a', 'teal');
    expect(getChatBubbleColor('chat-a')).toBe('teal');
    expect(getChatBubbleColor('chat-b')).toBeNull();
    expect(chatBubbleVars('teal')).toMatchObject({ '--chat-bubble-me': '#0f766e', '--chat-bubble-me-ink': '#ffffff' });
    setChatBubbleColor('chat-a', null);
    expect(getChatBubbleColor('chat-a')).toBeNull();
    expect(chatBubbleVars(null)).toBeUndefined();
  });
});

import { describe, expect, it } from 'vitest';
import { ALL_CHATS_BUBBLE, CHAT_BUBBLE_BASE, CHAT_BUBBLE_LIGHT, CHAT_BUBBLE_HEX, bubbleInk, chatBubbleVars, getChatBubbleColor, getOwnChatBubbleColor, setChatBubbleColor } from './chat-bubble-color';

describe('chat bubble colours', () => {
  it('offers six colours, each with white text that reads', () => {
    expect(CHAT_BUBBLE_BASE).toHaveLength(6);
    for (const color of CHAT_BUBBLE_BASE) expect(bubbleInk(CHAT_BUBBLE_HEX[color])).toBe('#ffffff');
    expect(bubbleInk('#fde68a')).toBe('#0b0b0c');
  });

  it('offers a pale shade of each, with dark text that reads', () => {
    expect(CHAT_BUBBLE_LIGHT).toEqual(CHAT_BUBBLE_BASE.map((color) => `${color}-light`));
    for (const color of CHAT_BUBBLE_LIGHT) expect(bubbleInk(CHAT_BUBBLE_HEX[color])).toBe('#0b0b0c');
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

  it('falls back to the all-chats colour, and a chat colour still wins', () => {
    setChatBubbleColor(ALL_CHATS_BUBBLE, 'pink');
    expect(getChatBubbleColor('chat-c')).toBe('pink');
    expect(getOwnChatBubbleColor('chat-c')).toBeNull();
    setChatBubbleColor('chat-c', 'blue');
    expect(getChatBubbleColor('chat-c')).toBe('blue');
    setChatBubbleColor('chat-c', null);
    setChatBubbleColor(ALL_CHATS_BUBBLE, null);
    expect(getChatBubbleColor('chat-c')).toBeNull();
  });
});

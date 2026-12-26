import { afterEach, describe, expect, it } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { CHAT_BUBBLE_BASE } from './chat-bubble-color';
import { autoChatColour, getChatColourMode, parseChatColour, personChatColour, personColourProps, setChatColourMode, setMyChatColour, useMyChatColourPick } from './chat-people-colours';

const A = '0x1111111111111111111111111111111111111111';

afterEach(() => { delete document.documentElement.dataset.colourful; });

describe('colours in Public Chat', () => {
  it('starts on Bubbles in Colourful and Off elsewhere, until you pick', () => {
    expect(getChatColourMode()).toBe('off');
    document.documentElement.dataset.colourful = '';
    expect(getChatColourMode()).toBe('bubbles');
    setChatColourMode('names');
    expect(getChatColourMode()).toBe('names');
    expect(document.documentElement.dataset.chatColours).toBe('names');
  });

  it('gives an address the same colour every time, however it is typed, and spreads people out', () => {
    // The app checks these same three, so both show one colour for a person.
    expect([A, '0xabcdefabcdefabcdefabcdefabcdefabcdefabcd', '0x52908400098527886e0f7030069857d2e4169ee7'].map(autoChatColour)).toEqual(['teal', 'blue', 'teal']);
    expect(autoChatColour(A.toUpperCase())).toBe(autoChatColour(A));
    const seen = new Map<string, number>();
    for (let i = 0; i < 6000; i += 1) {
      const c = autoChatColour(`0x${(i * 7919).toString(16).padStart(40, '0')}`);
      seen.set(c, (seen.get(c) ?? 0) + 1);
    }
    for (const base of CHAT_BUBBLE_BASE) expect(seen.get(base)).toBeGreaterThan(700);
  });

  it('shows a saved pick, and drops anything that is not a colour', () => {
    expect(parseChatColour('teal-light')).toBe('teal-light');
    expect(parseChatColour('#fff')).toBeNull();
    expect(personChatColour(A, 'pink')).toBe('pink');
    expect(personChatColour(A, 'nope')).toBe(autoChatColour(A));
    expect(personColourProps('teal-light')).toEqual({ 'data-who-pale': '', style: { '--who': '#5eead4', '--who-strong': '#0f766e', '--who-pale': '#5eead4' } });
    expect(personColourProps('teal')).not.toHaveProperty('data-who-pale');
  });

  it('repaints your own older lines the moment you pick, and nobody else', () => {
    const { result } = renderHook(() => useMyChatColourPick());
    expect(personChatColour(A, 'pink', { pick: result.current })).toBe('pink');
    act(() => setMyChatColour('blue'));
    expect(personChatColour(A, 'pink', { pick: result.current })).toBe('blue');
    expect(personChatColour(A, 'pink')).toBe('pink');
    act(() => setMyChatColour(null));
    expect(personChatColour(A, 'pink', { pick: result.current })).toBe(autoChatColour(A));
  });
});

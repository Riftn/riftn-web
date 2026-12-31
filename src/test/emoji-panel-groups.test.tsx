import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const entry = (i: number, group: string) => ({ i, char: String.fromCodePoint(0x1f600 + i), group, v: 1 });
const entries = [...Array.from({ length: 20 }, (_, i) => entry(i, 'smileys')), ...Array.from({ length: 30 }, (_, i) => entry(100 + i, 'flags'))];
vi.mock('@/lib/emoji', async (original) => ({
  ...(await original<object>()),
  loadEmojiData: async () => ({ entries, groups: ['smileys', 'flags'], byChar: new Map(entries.map((e) => [e.char, e])) }),
  detectEmojiSupport: async () => ({ maxV: 1000, flags: true }),
  loadKeywords: async () => ({ local: null, en: null }),
}));
vi.mock('@/components/app/emoji/EmojiText', () => ({ useCustomEmojis: () => [], EmojiImage: () => null }));
vi.mock('@/hooks/use-kids-mode', () => ({ useKidsModeLock: () => false }));

import { EmojiPanel } from '@/components/app/emoji/EmojiPanel';

let near: (() => void)[] = [];
beforeEach(() => {
  near = [];
  vi.stubGlobal('IntersectionObserver', class {
    constructor(run: IntersectionObserverCallback) {
      near.push(() => run([{ isIntersecting: true } as IntersectionObserverEntry], this as unknown as IntersectionObserver));
    }
    observe() {}
    disconnect() {}
  });
});
afterEach(() => vi.unstubAllGlobals());

it('makes the first groups at once and a later one when the scroll comes near it', async () => {
  const pick = vi.fn();
  render(<EmojiPanel onSelect={pick} autoFocus={false} />);
  fireEvent.click(await screen.findByRole('button', { name: entries[0].char }));
  expect(pick).toHaveBeenCalledWith(entries[0].char, { keepOpen: false });

  const flag = entries[20].char;
  expect(screen.queryByRole('button', { name: flag })).toBeNull();
  // Its room is kept, so nothing below or the scroll bar moves when it fills in: 4 rows of 38 px.
  expect(document.querySelector('[data-emoji-section-heading] + div[style*="150px"]')).not.toBeNull();
  act(() => near.forEach((run) => run()));
  expect(screen.getByRole('button', { name: flag })).toBeInTheDocument();
});

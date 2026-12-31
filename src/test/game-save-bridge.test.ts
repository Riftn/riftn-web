import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useGameSaves } from '@/lib/game-save-bridge';

const game = { postMessage: vi.fn() } as unknown as Window;
const frame = { current: { contentWindow: game } as HTMLIFrameElement };
const say = (data: unknown, from: Window = game) =>
  act(() => { window.dispatchEvent(new MessageEvent('message', { data, source: from })); });
const KEY = 'riftn.arcade-save.tide-crown';

describe('arcade save bridge', () => {
  beforeEach(() => { localStorage.clear(); vi.mocked(game.postMessage).mockClear(); });

  it('keeps a match and hands the same text back', () => {
    renderHook(() => useGameSaves('tide-crown-game', 'tide-crown', frame));
    say({ source: 'tide-crown-game', type: 'save', data: '{"t":3}' });
    expect(localStorage.getItem(KEY)).toBe('{"t":3}');
    say({ source: 'tide-crown-game', type: 'load' });
    expect(game.postMessage).toHaveBeenCalledWith({ source: 'arcade-save', data: '{"t":3}' }, '*');
  });

  it('ignores other windows, other names, non-text and oversized saves', () => {
    renderHook(() => useGameSaves('tide-crown-game', 'tide-crown', frame));
    say({ source: 'tide-crown-game', type: 'save', data: 'x' }, window);
    say({ source: 'other-game', type: 'save', data: 'x' });
    say({ source: 'tide-crown-game', type: 'save', data: { a: 1 } });
    say({ source: 'tide-crown-game', type: 'save', data: 'x'.repeat(200_001) });
    expect(localStorage.length).toBe(0);
  });

  it('stays silent for games that do not ask for it', () => {
    renderHook(() => useGameSaves(undefined, 'faultline', frame));
    say({ source: 'faultline-game', type: 'load' });
    expect(game.postMessage).not.toHaveBeenCalled();
  });
});

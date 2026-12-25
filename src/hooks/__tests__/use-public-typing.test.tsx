import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { emitLiveChatTyping, onLiveChatTyping } from '@/lib/api/dehub/socket';
import { usePublicTyping } from '../use-public-typing';

vi.mock('@/lib/api/dehub/socket', () => ({ emitLiveChatTyping: vi.fn(), onLiveChatTyping: vi.fn() }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: {} }));

describe('public chat typing', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.mocked(onLiveChatTyping).mockImplementation(() => () => {});
  });
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
    vi.useRealTimers();
  });

  it('lists who is typing, never me, and drops someone who goes quiet', () => {
    const { result } = renderHook(() => usePublicTyping('global', '0xME'));
    const receive = vi.mocked(onLiveChatTyping).mock.calls[0][1];
    act(() => {
      receive({ address: '0xme', name: 'Me', typing: true });
      receive({ address: '0xa', name: 'Araf', typing: true });
      receive({ address: '0xb', name: 'Mo', typing: true });
    });
    expect(result.current.typingNames).toEqual(['Araf', 'Mo']);
    act(() => receive({ address: '0xa', name: 'Araf', typing: false }));
    expect(result.current.typingNames).toEqual(['Mo']);
    act(() => vi.advanceTimersByTime(6000));
    expect(result.current.typingNames).toEqual([]);
  });

  it('tells the room at most every two seconds and stops on send or idle', () => {
    const { result } = renderHook(() => usePublicTyping('global', '0xme'));
    act(() => { result.current.onTypingActivity(true); result.current.onTypingActivity(true); });
    expect(emitLiveChatTyping).toHaveBeenCalledTimes(1);
    act(() => result.current.onTypingActivity(false));
    expect(emitLiveChatTyping).toHaveBeenLastCalledWith('global', false);
    act(() => result.current.onTypingActivity(true));
    act(() => vi.advanceTimersByTime(5000));
    expect(emitLiveChatTyping).toHaveBeenLastCalledWith('global', false);
  });

  it('stays quiet for someone who is not signed in', () => {
    const { result } = renderHook(() => usePublicTyping('global', null));
    act(() => result.current.onTypingActivity(true));
    expect(emitLiveChatTyping).not.toHaveBeenCalled();
  });
});

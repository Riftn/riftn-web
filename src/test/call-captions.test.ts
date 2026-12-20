import { describe, expect, it, vi } from 'vitest';
import { setPrivateCaptionTopic, setShowCaptions, stageCaptionChannel, useShowCaptions } from '@/lib/stage-captions';
import { createElement } from 'react';
import { act, fireEvent, render, renderHook, screen } from '@testing-library/react';
import { StageCaptionsButton, StageCaptionsOverlay } from '@/components/app/spaces/StageCaptions';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
vi.mock('@/components/app/DhbAmount', () => ({ DhbCoin: () => null, DhbAmount: () => null }));
vi.mock('@/components/ui/button', () => ({ Button: 'button' }));
vi.mock('@/components/ui/alert-dialog', async () => {
  const dialog = await import('@radix-ui/react-alert-dialog');
  return { ...dialog, AlertDialogHeader: 'div', AlertDialogFooter: 'div' };
});
vi.mock('@/components/ui/dropdown-menu', () => import('@radix-ui/react-dropdown-menu'));
vi.mock('@/hooks/use-stage-dubbing', () => ({ useStageDubbing: () => ({}) }));
vi.mock('@/hooks/use-stage-captions', () => ({
  useStageCaptionFeed: (_room: string, enabled: boolean) => enabled
    ? [{ id: '1', name: 'Sam', text: 'Hello', final: true, translations: { es: 'Hola' } }]
    : [],
}));

describe('call subtitles', () => {
  it('ride a private channel once the server has named it, and stages keep theirs', () => {
    const room = 'dm-call-11111111-2222-3333-4444-555555555555';
    expect(stageCaptionChannel(room)).toBe(`stage-captions:${room}`);
    setPrivateCaptionTopic(room, 'abc123');
    expect(stageCaptionChannel(room)).toBe('call-captions:abc123');
    expect(stageCaptionChannel('stage-1')).toBe('stage-captions:stage-1');
  });

  it('start off in calls and stay independent of the stage switch', () => {
    window.localStorage.clear();
    const call = renderHook(() => useShowCaptions('call'));
    const stage = renderHook(() => useShowCaptions('stage'));
    expect(call.result.current).toBe(false);
    expect(stage.result.current).toBe(true);
    act(() => setShowCaptions(true, 'call'));
    expect(call.result.current).toBe(true);
    expect(stage.result.current).toBe(true);
    act(() => setShowCaptions(false, 'stage'));
    expect(call.result.current).toBe(true);
    expect(stage.result.current).toBe(false);
  });

  it.each([
    ['Español', 'Hola'],
    ['stages.asSpoken', 'Hello'],
  ])('shows call subtitles after selecting %s with subtitles off', (choice, expected) => {
    setShowCaptions(false, 'call');
    setShowCaptions(false, 'stage');
    const props = { scope: 'call' as const, spaceId: 'dm-call-test' };
    const stage = renderHook(() => useShowCaptions('stage'));
    render(createElement(StageCaptionsButton, { ...props, isSpeaker: true }));
    render(createElement(StageCaptionsOverlay, props));
    expect(screen.queryByText(expected)).toBeNull();
    fireEvent.keyDown(screen.getByRole('button'), { key: 'Enter' });
    fireEvent.click(screen.getByText(choice));
    expect(screen.getByText(expected)).toBeInTheDocument();
    expect(stage.result.current).toBe(false);
    fireEvent.keyDown(screen.getByRole('button'), { key: 'Enter' });
    fireEvent.click(screen.getByText('stages.showSubtitles'));
    expect(screen.queryByText(expected)).toBeNull();
  });
});

import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ActivityControls } from './ActivityControls';
import type { ActivityPlay } from './activity-play';

const h = vi.hoisted(() => ({
  signedIn: true, login: vi.fn(), nft: vi.fn(), sheet: vi.fn(), send: vi.fn(), comment: vi.fn(), react: vi.fn(), rsvp: vi.fn(), room: vi.fn(),
  stage: { currentSpace: null as null | { id: string }, myRole: null as null | string, hasRaisedHand: false, joinSpace: vi.fn(), raiseHand: vi.fn(), lowerHand: vi.fn() },
}));
vi.mock('react-i18next', () => ({ initReactI18next: { type: '3rdParty', init: () => {} }, useTranslation: () => ({ t: (_k: string, o: Record<string, string>) => String(o?.defaultValue ?? _k).replace(/\{\{(\w+)\}\}/g, (_m, k) => String(o[k])) }) }));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ isAuthenticated: h.signedIn, openLoginModal: h.login, walletAddress: '0xme', user: { username: 'me' } }) }));
vi.mock('@/contexts/StageContext', () => ({ useStage: () => h.stage }));
vi.mock('@/hooks/use-livechat', () => ({ useLiveChatMessages: (room: string) => { h.room(room); return { send: h.send }; } }));
vi.mock('@/hooks/use-events', () => ({ useEventRsvp: () => ({ data: null }), useToggleRsvp: () => ({ mutate: h.rsvp, isPending: false }) }));
vi.mock('@/hooks/use-stage-reminders', () => ({ useStageReminder: () => ({ hasReminder: false, toggleReminder: vi.fn(), isToggling: false }) }));
vi.mock('@/hooks/use-notify-when-live', () => ({ useNotifyWhenLive: () => vi.fn() }));
vi.mock('@/lib/api/dehub/comments', () => ({ postComment: h.comment }));
vi.mock('@/lib/api/dehub/social', () => ({ voteOnPost: vi.fn(async () => ({})), reactToPost: h.react, getPostReactions: async () => ({ myReaction: null }) }));
vi.mock('@/lib/market/market-data', async (real) => ({ ...(await real<object>()), fetchNft: h.nft }));
vi.mock('@/components/app/events/EventDetailDrawer', () => ({ EventDetailDrawer: ({ event }: { event: { id: string } }) => <p>event sheet {event.id}</p> }));
vi.mock('@/components/app/nft-market/NftSheet', () => ({ NftSheet: ({ target }: { target: unknown }) => { h.sheet(target); return null; } }));
vi.mock('@/components/app/modals/TipModalLazy', () => ({ TipModalLazy: () => null }));

const run = vi.fn();
const onFocus = vi.fn();
const author = { address: '0xa', username: 'mira', displayName: 'Mira', avatarImageUrl: null };
function draw(play: Partial<ActivityPlay>, own = false) {
  const ui = (
    <QueryClientProvider client={new QueryClient()}>
      <ActivityControls play={{ kind: 'post', hideIds: [], main: { label: 'Go', icon: 'go', run }, ...play } as ActivityPlay}
        author={author} face={null} own={own} following={false} onFocus={onFocus} />
    </QueryClientProvider>
  );
  const view = render(ui);
  return { ...view, again: () => view.rerender(ui) };
}
const live: Partial<ActivityPlay> = { kind: 'stream', live: { streamId: '6b2a692a735fe7767824e663', urls: ['x'], tokenId: 7 }, heart: '7' };

describe('the foot of an activity page', () => {
  beforeEach(() => { vi.clearAllMocks(); h.signedIn = true; Object.assign(h.stage, { currentSpace: null, myRole: null, hasRaisedHand: false }); });

  it('joins the live chat only once the field is used, and says it there', async () => {
    h.send.mockResolvedValue(undefined);
    draw(live);
    const field = screen.getByLabelText('Say something to Mira');
    expect(h.room).not.toHaveBeenCalled();
    fireEvent.focus(field);
    expect(h.room).toHaveBeenCalledWith('stream:7');
    expect(onFocus).toHaveBeenLastCalledWith('typing');
    fireEvent.change(field, { target: { value: ' hello ' } });
    fireEvent.keyDown(field, { key: 'Enter' });
    await waitFor(() => expect(field).toHaveValue(''));
    expect(h.send).toHaveBeenCalledWith('hello');
  });

  it('never talks in the public chat when the live has no post number yet', () => {
    draw({ kind: 'stream', live: { streamId: '6b2a692a735fe7767824e663', urls: ['x'] } });
    expect(screen.queryByLabelText('Say something to Mira')).toBeNull();
    expect(screen.getByText('Go')).toBeTruthy();
  });

  it('keeps the words when a comment does not go up', async () => {
    h.comment.mockRejectedValue(new Error('no'));
    draw({ show: { type: 'post' }, heart: '9' });
    const field = screen.getByLabelText('Add a comment');
    fireEvent.change(field, { target: { value: 'nice' } });
    fireEvent.click(screen.getByLabelText('Send'));
    await waitFor(() => expect(h.comment).toHaveBeenCalledWith('9', 'nice'));
    expect(field).toHaveValue('nice');
  });

  it('asks a signed-out reader to sign in', () => {
    h.signedIn = false;
    draw(live);
    fireEvent.click(screen.getByLabelText('Say something to Mira'));
    expect(h.login).toHaveBeenCalled();
  });

  it('joins the stage, then puts the hand up', async () => {
    h.stage.joinSpace.mockResolvedValue(true);
    const view = draw({ kind: 'stage', show: { type: 'stage', spaceId: 's1' } });
    fireEvent.click(screen.getByText('Ask to speak'));
    expect(h.stage.joinSpace).toHaveBeenCalledWith('s1');
    expect(h.stage.raiseHand).not.toHaveBeenCalled();
    Object.assign(h.stage, { currentSpace: { id: 's1' }, myRole: 'listener' });
    view.unmount();
    draw({ kind: 'stage', show: { type: 'stage', spaceId: 's1' } });
    fireEvent.click(screen.getByText('Ask to speak'));
    await waitFor(() => expect(h.stage.raiseHand).toHaveBeenCalledTimes(1));
  });

  it('joins a stage without leaving the story, then the key opens it', () => {
    h.stage.joinSpace.mockResolvedValue(true);
    const stage = { kind: 'stage' as const, show: { type: 'stage' as const, spaceId: 's1' } };
    const view = draw(stage);
    fireEvent.click(screen.getByRole('button', { name: 'Join' }));
    expect(h.stage.joinSpace).toHaveBeenCalledWith('s1');
    expect(run).not.toHaveBeenCalled();
    view.unmount();
    h.stage.currentSpace = { id: 's1' };
    h.stage.myRole = 'listener';
    draw(stage);
    fireEvent.click(screen.getByRole('button', { name: 'Open' }));
    expect(run).toHaveBeenCalledTimes(1);
  });

  it('shows an entry fee and opens the event over the story', async () => {
    draw({ kind: 'event', show: { type: 'event', eventId: 'e', event: { id: 'e', gate_fee: 250 } as never } });
    expect(screen.getByText(/250/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Open' }));
    expect(await screen.findByText('event sheet e')).toBeTruthy();
    expect(run).not.toHaveBeenCalled();
  });

  it('opens the full page from the same white key on every kind', () => {
    const kinds: [Partial<ActivityPlay>, string][] = [
      [live, 'Join'], [{ kind: 'replay', show: { type: 'replay', url: 'x' }, heart: '9' }, 'Watch'],
      [{ kind: 'mint', show: { type: 'mint', postId: '1', price: '0.02 ETH' } }, 'Collect'], [{ kind: 'event', toggle: { type: 'rsvp', eventId: 'e' } }, 'Open'],
      [{ show: { type: 'post' }, heart: '9' }, 'Open'], [{ kind: 'scheduledStage', toggle: { type: 'stageReminder', spaceId: 's1' } }, 'Open'],
      [{ kind: 'scheduledLive', toggle: { type: 'notifyLive', creator: '0xa' } }, 'Open'],
    ];
    kinds.forEach(([play, word], i) => {
      const view = draw(play);
      fireEvent.click(screen.getByRole('button', { name: word }));
      expect(run).toHaveBeenCalledTimes(i + 1);
      view.unmount();
    });
  });

  it('shows the price of a mint, or the way to its post when it has none', () => {
    const view = draw({ kind: 'mint', show: { type: 'mint', postId: '1', price: '0.02 ETH' } });
    expect(screen.getByText('0.02 ETH')).toBeTruthy();
    view.unmount();
    const post = vi.fn();
    draw({ kind: 'mint', show: { type: 'mint', postId: '1' }, second: { label: 'Go to post', icon: 'go', run: post } });
    fireEvent.click(screen.getByText('Go to post'));
    expect(post).toHaveBeenCalled();
  });

  const nftMint = { kind: 'mint' as const, title: 'Froge', show: { type: 'mint' as const, postId: '7', nft: { chainId: 56, contract: '0xc', tokenId: '7', standard: 'erc1155' as const } } };
  const ask = { price: '20000000000000000', currencyDecimals: 18, currencySymbol: 'BNB', status: 'active', endTime: 4e9, startTime: 0, components: {} };

  it('collects a mint that is for sale right in the story, with its price showing', async () => {
    h.nft.mockResolvedValue({ listings: [ask], offers: [] });
    draw(nftMint);
    expect(await screen.findByText('0.02 BNB')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Collect' }));
    await waitFor(() => expect(h.sheet).toHaveBeenLastCalledWith(expect.objectContaining({ tokenId: '7', start: 'offerUnlisted' })));
    expect(run).not.toHaveBeenCalled();
  });

  it('offers on a mint that is not for sale', async () => {
    h.nft.mockResolvedValue({ listings: [], offers: [] });
    draw(nftMint);
    fireEvent.click(screen.getByRole('button', { name: 'Make an offer' }));
    await waitFor(() => expect(h.sheet).toHaveBeenLastCalledWith(expect.objectContaining({ tokenId: '7', start: 'offerUnlisted' })));
    expect(run).not.toHaveBeenCalled();
  });

  it('ticks Going when it is tapped, and takes it back on a second tap', () => {
    draw({ kind: 'event', toggle: { type: 'rsvp', eventId: 'e' } });
    const going = screen.getByRole('button', { name: 'Going' });
    expect(going.querySelector('[data-confirm-tick]')).toBeNull();
    fireEvent.click(going);
    expect(going).toHaveAttribute('aria-pressed', 'true');
    expect(going.querySelector('[data-cheer]')).not.toBeNull();
    fireEvent.click(going);
    expect(going).toHaveAttribute('aria-pressed', 'false');
    expect(h.rsvp).toHaveBeenLastCalledWith({ eventId: 'e', status: 'remove', open: true }, expect.anything());
  });

  it('answers an event with Going, Maybe or Can’t', () => {
    draw({ kind: 'event', toggle: { type: 'rsvp', eventId: 'e' } });
    fireEvent.click(screen.getByText('Maybe'));
    expect(h.rsvp).toHaveBeenCalledWith({ eventId: 'e', status: 'interested', open: true }, expect.anything());
    fireEvent.click(screen.getByText("Can't"));
    expect(h.rsvp).toHaveBeenLastCalledWith({ eventId: 'e', status: 'remove', open: true }, expect.anything());
  });

  it('takes reactions, a reply and a gift on a replay, with no timeline', async () => {
    h.comment.mockResolvedValue({});
    const replay: Partial<ActivityPlay> = { kind: 'replay', show: { type: 'replay', url: 'x' }, heart: '9' };
    const view = draw(replay);
    expect(screen.queryByRole('slider')).toBeNull();
    h.react.mockResolvedValue({ currentReaction: 'hot' });
    fireEvent.click(screen.getByLabelText('Hot'));
    await waitFor(() => expect(h.react).toHaveBeenCalledWith({ tokenId: 9, reaction: 'hot' }));
    expect(screen.getByLabelText('Hot')).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(screen.getByLabelText('Send a gift'));
    expect(onFocus).toHaveBeenLastCalledWith('sheet');
    const field = screen.getByLabelText('Add a comment');
    fireEvent.change(field, { target: { value: 'nice' } });
    fireEvent.click(screen.getByLabelText('Send'));
    await waitFor(() => expect(h.comment).toHaveBeenCalledWith('9', 'nice'));
    view.unmount();
    draw(replay, true);
    expect(screen.queryByLabelText('Send a gift')).toBeNull();
  });

  it('takes the next seat, unless the lobby is full', () => {
    const seat = vi.fn();
    const show = { type: 'lobby' as const, game: 'G', players: 3, max: 8, cover: '', seat };
    const view = draw({ kind: 'lobby', show });
    fireEvent.click(screen.getByRole('button', { name: 'Join' }));
    expect(seat).toHaveBeenCalled();
    view.unmount();
    draw({ kind: 'lobby', show: { ...show, players: 8 } });
    expect(screen.getByText('Lobby full')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Join' })).toBeDisabled();
  });

  it('offers a wide Walk in button without lobby seats even in a busy square', () => {
    const seat = vi.fn();
    draw({
      kind: 'square',
      main: { label: 'Walk in', icon: 'go', run },
      show: { type: 'lobby', game: 'G', players: 1240, max: Infinity, cover: '', faces: ['/a.png', '/b.png'], seat },
    });
    expect(document.querySelector('[data-seat]')).toBeNull();
    const enter = screen.getByRole('button', { name: 'Walk in' });
    expect(enter.hasAttribute('data-wide')).toBe(true);
    fireEvent.click(enter);
    expect(seat).toHaveBeenCalledTimes(1);
  });
});

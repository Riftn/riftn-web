import { act, fireEvent, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { ProfileHoverCard } from './ProfileHoverCard';

vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ walletAddress: null, openLoginModal: vi.fn() }) }));
vi.mock('@/hooks/use-follow', () => ({ useFollow: () => ({ isFollowing: undefined, toggleFollow: vi.fn() }) }));
vi.mock('@/lib/api/dehub/users', () => ({ getAccountInfo: vi.fn(async () => ({ address: '0x1', username: 'mal' })) }));
vi.mock('@/components/app/BadgeIcon', () => ({ BadgeIcon: () => null }));
vi.mock('@/components/app/NewMemberChip', () => ({ NewMemberChip: () => null }));

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

const card = () => document.querySelector('[data-profile-hover-card]');
const wait = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
const show = () => {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>
        <ProfileHoverCard creatorId="0x1" creatorUsername="mal"><button type="button">face</button></ProfileHoverCard>
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return screen.getByText('face');
};
const hover = (el: HTMLElement) => fireEvent.pointerEnter(el, { pointerType: 'mouse' });

it('opens on hover and is gone the moment the avatar is clicked', async () => {
  const face = show();
  hover(face);
  await wait(500);
  expect(card()).not.toBeNull();
  fireEvent.click(face);
  expect(card()).toBeNull();
});

it('does not open after a click that came before the hover delay, until the pointer returns', async () => {
  const face = show();
  hover(face);
  await wait(100);
  fireEvent.click(face);
  await wait(1000);
  expect(card()).toBeNull();
  fireEvent.pointerLeave(face, { pointerType: 'mouse' });
  await wait(500);
  hover(face);
  await wait(500);
  expect(card()).not.toBeNull();
});

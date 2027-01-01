import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { ArcadeGameGoLive } from '@/components/app/arcade/ArcadeGoLive';
import { getArcadeGame } from '@/config/arcade-games';

const auth = vi.hoisted(() => ({ walletAddress: '', openLoginModal: vi.fn() }));
const warm = vi.hoisted(() => vi.fn());
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => auth }));
vi.mock('@/components/app/LoginModal', () => ({ warmLoginSheet: warm }));
vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
vi.mock('@/components/app/modals/GoLiveModal', () => ({
  GoLiveModal: ({ isOpen, onClose, initialSource }: { isOpen: boolean; onClose: () => void; initialSource: string }) =>
    isOpen ? <button onClick={onClose}>{initialSource}</button> : null,
}));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  auth.walletAddress = '';
});

it('warms sign-in on intent and preserves the guest return path on tap', () => {
  render(<ArcadeGameGoLive game={getArcadeGame('gods-eye')!} />);
  const button = screen.getByRole('button');
  expect(warm).not.toHaveBeenCalled();
  fireEvent.pointerDown(button);
  expect(warm).toHaveBeenCalledOnce();
  expect(auth.openLoginModal).not.toHaveBeenCalled();
  fireEvent.click(button);
  expect(auth.openLoginModal).toHaveBeenCalledWith({ path: '/arcade/gods-eye' });
  expect(screen.queryByText('screen')).toBeNull();
});

it('opens and closes the screen sharing sheet for a signed-in player', async () => {
  auth.walletAddress = 'player';
  render(<ArcadeGameGoLive game={getArcadeGame('gods-eye')!} />);
  fireEvent.click(screen.getByRole('button'));
  fireEvent.click(await screen.findByRole('button', { name: 'screen' }));
  expect(screen.getByRole('button', { name: 'arcade.goLive.button' })).toBeEnabled();
  expect(auth.openLoginModal).not.toHaveBeenCalled();
});

it('stays off the health and pause corners in Riftoff', () => {
  render(<ArcadeGameGoLive game={getArcadeGame('claude-of-duty')!} />);
  const button = screen.getByRole('button');
  const corner = button.parentElement;
  expect(corner).toHaveClass('top-1/3', 'left-3');
  expect(corner).not.toHaveClass('top-3');
  expect(corner).not.toHaveClass('right-3');
});

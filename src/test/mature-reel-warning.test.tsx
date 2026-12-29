import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { PostSwipeSlide } from '@/components/app/cards/PostSwipeSlide';
import { toReelShort } from '@/lib/profile-reel';

const state = vi.hoisted(() => ({ kids: false, navigate: vi.fn() }));
vi.mock('@/hooks/use-mature-content', () => ({ useMatureContent: () => ({ showMatureContent: false }) }));
vi.mock('@/hooks/use-kids-mode', () => ({ useKidsModeLock: () => state.kids }));
vi.mock('react-router-dom', async (load) => ({ ...await load<typeof import('react-router-dom')>(), useNavigate: () => state.navigate }));
vi.mock('react-i18next', async (load) => ({ ...await load<typeof import('react-i18next')>(), useTranslation: () => ({ t: (_key: string, fallback: string) => fallback }) }));
afterEach(() => { cleanup(); state.kids = false; state.navigate.mockClear(); });

function show(mature: boolean, paid: boolean, onReveal?: () => void) {
  const row = { tokenId: 42, postType: 'short', contentRating: mature ? 'mature' : 'safe', streamInfo: { isPayPerView: paid } };
  return render(<PostSwipeSlide short={toReelShort(row, 0)!} isActive onReveal={onReveal} />);
}

it('reveals an eligible video in place only after activation', () => {
  const reveal = vi.fn();
  const { container } = show(true, false, reveal);
  expect(container.querySelector('img, video')).toBeNull();
  expect(reveal).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Show post' }));
  expect(reveal).toHaveBeenCalledOnce();
  expect(state.navigate).not.toHaveBeenCalled();
});

it('opens a paid mature video in place, never on the post page', () => {
  const reveal = vi.fn();
  const { container } = show(true, true, reveal);
  expect(screen.getByText('Mature content')).toBeTruthy();
  expect(container.querySelector('img, video')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Show post' }));
  expect(reveal).toHaveBeenCalledOnce();
  expect(state.navigate).not.toHaveBeenCalled();
});

it('offers nothing on a mature post its author hid', () => {
  render(<PostSwipeSlide short={toReelShort({ tokenId: 42, postType: 'short', contentRating: 'mature', isHidden: true }, 0)!} isActive onReveal={vi.fn()} />);
  expect(screen.queryByRole('button')).toBeNull();
});

it('omits the mature-post action in Kids Mode', () => {
  state.kids = true;
  show(true, false, vi.fn());
  expect(screen.getByText('Mature content')).toBeTruthy();
  expect(screen.queryByRole('button')).toBeNull();
});

it('puts the unlock sheet on a paid post itself', async () => {
  const { container } = show(false, true);
  await vi.waitFor(() => expect(container.querySelector('[data-gate-overlay]')).toBeTruthy());
  expect(state.navigate).not.toHaveBeenCalled();
});

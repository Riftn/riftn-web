import { renderHook } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { useRewardNames } from './useRewardNames';

const poll = vi.hoisted(() => vi.fn());
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
vi.mock('@/components/app/cards/usePollTranslation', () => ({ usePollTranslation: poll }));

it('uses our words for starter rewards and one translation for the names the creator typed', () => {
  poll.mockReturnValue({ question: '', option: (index: number) => ['Benimle shot at', 'Dans et'][index] });
  const rewards = ['Pick the next song', 'Take a Shot with Me', 'Dance', 'Take a Shot with Me'].map(title => ({ title }));
  const { result } = renderHook(() => useRewardNames(rewards));
  expect(rewards.map(r => result.current(r.title))).toEqual(['livePoints.starter.song', 'Benimle shot at', 'Dans et', 'Benimle shot at']);
  expect(poll).toHaveBeenLastCalledWith(undefined, [{ index: 0, text: 'Take a Shot with Me' }, { index: 1, text: 'Dance' }], true);
});

it('keeps the names as written until a translation arrives', () => {
  poll.mockReturnValue(null);
  const { result } = renderHook(() => useRewardNames([{ title: 'Dance' }]));
  expect(result.current('Dance')).toBe('Dance');
});

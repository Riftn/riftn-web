import { act, renderHook } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { useUserLanguage } from './use-user-language';

const { load, change, save } = vi.hoisted(() => ({
  load: vi.fn(), change: vi.fn(), save: vi.fn(),
}));
vi.mock('@/i18n', () => ({ default: { changeLanguage: change }, loadLanguage: load }));
vi.mock('@/i18n/copy', () => ({ translateCopy: vi.fn() }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: vi.fn() }) }));
vi.mock('@/contexts/UserPreferencesContext', () => ({ useUserPreferences: () => ({ setPref: save }) }));

it('shows the choice immediately and ignores an older pack arriving late', async () => {
  let finish!: (ok: boolean) => void;
  load.mockReturnValueOnce(new Promise<boolean>(resolve => { finish = resolve; })).mockResolvedValueOnce(true);
  const { result } = renderHook(() => useUserLanguage());
  let pending!: Promise<void>;
  act(() => { pending = result.current.setPreferredLanguage('fr'); });
  expect(result.current.language).toBe('fr');
  await act(async () => { await result.current.setPreferredLanguage('nl'); });
  await act(async () => { finish(true); await pending; });
  expect(result.current.language).toBe('nl');
  expect(change).toHaveBeenCalledTimes(1);
  expect(change).toHaveBeenCalledWith('nl');
  expect(save).toHaveBeenCalledTimes(1);
  expect(save).toHaveBeenCalledWith('language', 'nl');
});

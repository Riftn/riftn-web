import { afterEach, expect, it, vi } from 'vitest';
import { chooseMotion, wantsMotion } from '@/components/app/arcade/arcade-view';

const device = (mouse: boolean) => vi.spyOn(window, 'matchMedia').mockImplementation((query) => ({ matches: mouse, media: query }) as MediaQueryList);
afterEach(() => { vi.restoreAllMocks(); localStorage.clear(); });

it('moves on a computer and rests on a phone, until somebody says otherwise', () => {
  device(true);
  expect(wantsMotion()).toBe(true);
  chooseMotion(false);
  expect(wantsMotion()).toBe(false);
  localStorage.clear();
  device(false);
  expect(wantsMotion()).toBe(false);
  chooseMotion(true);
  expect(wantsMotion()).toBe(true);
});

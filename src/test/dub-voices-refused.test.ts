import { afterEach, expect, it, vi } from 'vitest';
import { loadVoices, safeVoices } from '@/hooks/dub-preference';

afterEach(() => vi.unstubAllGlobals());

it('treats a browser that refuses its voice list as one without voices', async () => {
  // Brave on iPhone swaps in its own getVoices, and that one throws.
  const getVoices = () => { throw new TypeError('Object.getPrototypeOf(voice)'); };
  vi.stubGlobal('speechSynthesis', { getVoices, addEventListener: vi.fn(), removeEventListener: vi.fn() });
  expect(safeVoices()).toEqual([]);
  await expect(loadVoices(10)).resolves.toEqual([]);
});

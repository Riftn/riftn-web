import { act, renderHook } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';

const invoke = vi.hoisted(() => vi.fn());
vi.mock('@/integrations/supabase/client', () => ({ supabase: { functions: { invoke } } }));

import { useImageTranslation } from './use-image-translation';

const pic = (n: number) => `https://images.invalid/post/${n}.jpg`;
const words = (url: string) => ({ data: { extractedText: url.slice(-5, -4), translatedText: `${url.slice(-5, -4)}-tr`, sourceLang: 'en', hasText: true }, error: null });

beforeEach(() => { invoke.mockReset(); sessionStorage.clear(); });

it('reads every picture of a post, in order, and one failure leaves the others alone', async () => {
  invoke.mockImplementation(async (_name: string, { body }: { body: { imageUrl: string } }) =>
    body.imageUrl === pic(2) ? { data: null, error: new Error('nope') } : words(body.imageUrl));
  const { result } = renderHook(() => useImageTranslation());
  await act(async () => { await result.current.translateImages([1, 2, 3, 4, 5].map(pic)); });
  expect(result.current.pages.map((p) => p.result?.translatedText ?? 'failed')).toEqual(['1-tr', 'failed', '3-tr', '4-tr', '5-tr']);
  expect(result.current.pages[1].error).toBeTruthy();
  expect(result.current.pages.some((p) => p.loading)).toBe(false);
});

it('closing the sheet stops the pictures not read yet', async () => {
  const waiting: (() => void)[] = [];
  invoke.mockImplementation((_name: string, { body }: { body: { imageUrl: string } }) => new Promise((done) => waiting.push(() => done(words(body.imageUrl)))));
  const { result } = renderHook(() => useImageTranslation());
  await act(async () => { void result.current.translateImages([1, 2, 3, 4, 5].map(pic)); });
  expect(waiting).toHaveLength(3);
  act(() => result.current.clearResult());
  await act(async () => { waiting.forEach((go) => go()); });
  expect(invoke).toHaveBeenCalledTimes(3);
  expect(result.current.pages).toEqual([]);
});

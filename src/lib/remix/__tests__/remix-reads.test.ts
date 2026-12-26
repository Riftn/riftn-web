import { expect, it, vi } from 'vitest';

const countsIn = vi.fn();
vi.mock('@/integrations/supabase/client', () => ({
  supabase: { from: () => ({ select: () => ({ in: (_: string, ids: number[]) => countsIn(ids) }) }) },
}));

import { loadRemixCounts } from '../remix-reads';

it('asks once for a card whose chips ask one after the other', async () => {
  let answer!: (value: unknown) => void;
  countsIn.mockImplementationOnce(() => new Promise((resolve) => { answer = resolve; }));
  const first = loadRemixCounts(7);
  await vi.waitFor(() => expect(countsIn).toHaveBeenCalledWith([7]));
  const second = loadRemixCounts('7');
  answer({ data: [{ source_token_id: 7, duets: 1, stitches: 2, reactions: 3 }], error: null });
  expect(await first).toEqual({ duets: 1, stitches: 2, reactions: 3 });
  expect(await second).toEqual(await first);
  expect(countsIn).toHaveBeenCalledTimes(1);
  // Later on it may have changed.
  countsIn.mockResolvedValueOnce({ data: [], error: null });
  expect(await loadRemixCounts(7)).toBeNull();
  expect(countsIn).toHaveBeenCalledTimes(2);
});

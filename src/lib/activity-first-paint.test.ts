import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { expectedRowLook, GIVE_UP_MS, LATE_MS, rememberRowLook, savedActivityRow, saveActivityRow, useSteadyLook, useSteadyRow, type ActivityRow } from './activity-first-paint';

const row = (...names: string[]): ActivityRow => ({
  live: [], rooms: [], tv: null, storiesEnabled: true,
  extras: names.map(id => ({ kind: 'mint', id, wallet: id, name: id, at: '2026-12-24T10:00:00Z', open: () => {} })),
});
const names = (shown: ActivityRow | null) => shown?.extras.map(one => one.id) ?? null;
type Props = { now: ActivityRow; ready: boolean; owner?: string; saved?: ActivityRow | null };
const start = (initialProps: Props) =>
  renderHook(({ now, ready, owner = 'a|0', saved = null }: Props) => names(useSteadyRow(now, ready, owner, saved)), { initialProps });

beforeEach(() => { localStorage.clear(); vi.useFakeTimers(); });
afterEach(() => vi.useRealTimers());

it('shows nothing until every list is in, then follows them', () => {
  const view = start({ now: row(), ready: false });
  view.rerender({ now: row('one'), ready: false });
  expect(view.result.current).toBeNull();
  view.rerender({ now: row('one', 'two'), ready: true });
  expect(view.result.current).toEqual(['one', 'two']);
  view.rerender({ now: row('three'), ready: false });
  expect(view.result.current).toEqual(['three']);
});

it('holds the row from last time until the new one is whole', () => {
  const saved = row('old');
  const view = start({ now: row(), ready: false, saved });
  expect(view.result.current).toEqual(['old']);
  act(() => vi.advanceTimersByTime(LATE_MS + 10));
  view.rerender({ now: row('one'), ready: false, saved });
  expect(view.result.current).toEqual(['old']);
  view.rerender({ now: row('one', 'two'), ready: true, saved });
  expect(view.result.current).toEqual(['one', 'two']);
});

it('never opens a row with only live TV in it while the rest is on its way', () => {
  const tv = { id: 'tv', name: 'TV', streamUrl: 'x', watching: null };
  const view = start({ now: { ...row(), tv }, ready: false });
  act(() => vi.advanceTimersByTime(LATE_MS + 10));
  expect(view.result.current).toBeNull();
  view.rerender({ now: { ...row('one'), tv }, ready: true });
  expect(view.result.current).toEqual(['one']);
});

it('does not let one slow list hold the row back, and adds the late ones together', () => {
  const view = start({ now: row('one'), ready: false });
  act(() => vi.advanceTimersByTime(LATE_MS + 10));
  expect(view.result.current).toEqual(['one']);
  view.rerender({ now: row('one', 'two'), ready: false });
  expect(view.result.current).toEqual(['one']);
  act(() => vi.advanceTimersByTime(GIVE_UP_MS));
  expect(view.result.current).toEqual(['one', 'two']);
});

it('keeps the row up through a sign-in, without a day that was someone else\'s', () => {
  const now = { ...row('one'), data: { shelf: [{ own: true }, { own: false }], liveHosts: [] } as unknown as ActivityRow['data'] };
  const view = renderHook(({ owner, ready }) => useSteadyRow(now, ready, owner, null), { initialProps: { owner: 'a|0', ready: true } });
  view.rerender({ owner: 'b|0', ready: false });
  expect(names(view.result.current)).toEqual(['one']);
  expect(view.result.current?.data?.shelf).toEqual([{ own: false }]);
});

it('keeps a row for its own account only, and not for long', () => {
  saveActivityRow('a|0', row('one'), 1000);
  expect(names(savedActivityRow('a|0', 2000))).toEqual(['one']);
  expect(savedActivityRow('b|0', 2000)).toBeNull();
  expect(savedActivityRow('a|0', 1000 + 31 * 60_000)).toBeNull();
  localStorage.setItem('riftn.activityRow', '{"owner":"a|0","at":1000,"row":{}}');
  expect(savedActivityRow('a|0', 2000)).toBeNull();
});

it('draws as many empty seats as the last row had', () => {
  expect(expectedRowLook(false)).toEqual({ faces: true, count: 7, create: false, own: false });
  expect(expectedRowLook(true)).toEqual({ faces: false, count: 4, create: false, own: false });
  rememberRowLook({ faces: true, count: 11, create: true, own: false });
  expect(expectedRowLook(true)).toEqual({ faces: true, count: 11, create: true, own: false });
  rememberRowLook({ faces: true, count: 11, create: false, own: true });
  expect(expectedRowLook(true)).toEqual({ faces: true, count: 11, create: false, own: true });
});

it('keeps faces or pills while someone looks, and counts again out of sight', () => {
  const { result, rerender } = renderHook(({ place }) => useSteadyLook(place), { initialProps: { place: 'a' } });
  expect(result.current(true)).toBe(true);
  expect(result.current(false)).toBe(true);
  const sight = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
  act(() => { document.dispatchEvent(new Event('visibilitychange')); });
  sight.mockRestore();
  expect(result.current(false)).toBe(false);
  rerender({ place: 'b' });
  expect(result.current(true)).toBe(true);
});

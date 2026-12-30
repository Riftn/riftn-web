import { act, renderHook } from '@testing-library/react';
import { expect, it } from 'vitest';
import type { DeHubNotification } from '@/lib/api/dehub';
import { useDrawnRows, useNotificationRows } from '@/pages/app/NotificationsPage';

type Actors = Parameters<typeof useNotificationRows>[1];
const row = (id: number, actor: string, type = 'following') => ({
  id: String(id), type, actorAddress: `0x${actor}`, actorUsername: actor, createdAt: new Date(1e12 - id * 1000).toISOString(),
}) as unknown as DeHubNotification;
const person = (name: string, avatarUrl = `${name}.jpg`) => ({ address: `0x${name}`, username: name, displayName: name, avatarUrl });
const people = (...list: ReturnType<typeof person>[]): Actors =>
  new Map(list.flatMap(info => [[info.address, info], [`username:${info.username}`, info]] as const));

const first = [row(1, 'ana'), row(2, 'bo'), row(3, 'cy', 'like')];
const show = () => renderHook(({ rows, actors }) => useNotificationRows(rows, actors), {
  initialProps: { rows: first, actors: people(person('ana'), person('bo')) },
});

it('leaves the rows on screen alone when the next page lands', () => {
  const { result, rerender } = show();
  const before = result.current;
  rerender({ rows: [...first, row(4, 'dee'), row(5, 'ana')], actors: people(person('ana'), person('bo'), person('dee')) });
  expect(result.current).toHaveLength(5);
  before.forEach((was, i) => expect(result.current[i]).toBe(was));
});

it('draws a row again when one of its people arrives, and only that row', () => {
  const { result, rerender } = show();
  const before = result.current;
  rerender({ rows: first, actors: people(person('ana', 'new.jpg'), person('bo')) });
  expect(result.current[0]).not.toBe(before[0]);
  expect(result.current[0].actors.get('0xana')?.avatarUrl).toBe('new.jpg');
  expect(result.current[0].bundle).toBe(before[0].bundle);
  expect(result.current[1]).toBe(before[1]);
  expect(result.current[2]).toBe(before[2]);
});

it('draws a row again when it is read, or when it gathers more likes', () => {
  const { result, rerender } = show();
  const before = result.current;
  const actors = people(person('ana'), person('bo'));
  rerender({ rows: [{ ...first[0], read: true }, first[1], first[2], row(6, 'cy', 'like')], actors });
  expect(result.current).toHaveLength(3);
  expect(result.current[0].bundle.primary.read).toBe(true);
  expect(result.current[1].bundle).toBe(before[1].bundle);
  expect(result.current[2].bundle.allIds).toEqual(['3', '6']);
});

it('gives a grouped row everyone it names', () => {
  const grouped = { ...row(1, 'ana'), aggregatedCount: 3, latestActorNames: ['ana', '@Bo'] } as DeHubNotification;
  const { result } = renderHook(() => useNotificationRows([grouped], people(person('ana'), person('bo'), person('cy'))));
  expect([...result.current[0].actors.keys()].sort()).toEqual(['0xana', '0xbo', 'username:ana', 'username:bo']);
});

it('draws one screen of a long list, then more each time the end comes near', () => {
  const { result, rerender } = renderHook(({ tab, loaded }) => useDrawnRows(tab, loaded), { initialProps: { tab: 'all', loaded: 165 } });
  const seen = [result.current.drawnRows];
  while (result.current.moreToDraw) {
    act(() => result.current.drawMore());
    seen.push(result.current.drawnRows);
  }
  expect(seen).toEqual([12, 24, 48, 96, 156, 216]);

  rerender({ tab: 'all', loaded: 300 });
  expect(result.current).toMatchObject({ drawnRows: 216, moreToDraw: true });
  rerender({ tab: 'likes', loaded: 40 });
  expect(result.current).toMatchObject({ drawnRows: 12, moreToDraw: true });
});

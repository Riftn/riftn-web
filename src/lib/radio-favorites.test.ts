import { beforeEach, expect, it, vi } from 'vitest';

const lookup = vi.hoisted(() => vi.fn());
vi.mock('@/lib/api/radio-browser', () => ({ getStationsByUuid: lookup }));
const disk = localStorage;
beforeEach(() => { vi.resetModules(); disk.clear(); lookup.mockReset(); });
const load = () => import('./radio-favorites');

const old = 'dehub.likedStations';
const current = 'dehub.radioFavorites';
const station = (stationuuid: string) => ({ stationuuid, url: 'https://example.invalid/radio' });

it('keeps unresolved ids and retries only those on a later visit', async () => {
  disk.setItem(old, JSON.stringify(['one', 'two']));
  lookup.mockResolvedValueOnce([station('one')]).mockResolvedValueOnce([station('two')]);
  const radio = await load();
  await radio.migrateLegacyLikedStations();
  expect(disk.getItem(old)).toBe(JSON.stringify(['two']));
  await radio.migrateLegacyLikedStations();
  expect(lookup).toHaveBeenLastCalledWith(['two']);
  expect(radio.readRadioFavorites().map(s => s.stationuuid)).toEqual(['one', 'two']);
  expect(disk.getItem(old)).toBeFalsy();
});

it('preserves the original ids when the destination write fails', async () => {
  disk.setItem(old, '["one"]');
  lookup.mockResolvedValueOnce([station('one')]);
  const radio = await load();
  const fail = vi.spyOn(Storage.prototype, 'setItem').mockImplementationOnce(() => { throw new Error('full'); });
  try { await radio.migrateLegacyLikedStations(); } finally { fail.mockRestore(); }
  expect(disk.getItem(old)).toBe('["one"]');
});

it('retains a station that cannot fit in a full list', async () => {
  disk.setItem(old, '["extra"]');
  disk.setItem(current, JSON.stringify(Array.from({ length: 50 }, (_, i) => station(String(i)))));
  lookup.mockResolvedValueOnce([station('extra')]);
  const radio = await load();
  await radio.migrateLegacyLikedStations();
  expect(disk.getItem(old)).toBe('["extra"]');
  expect(radio.readRadioFavorites()).toHaveLength(50);
});

it('does not erase a newer legacy list received during lookup', async () => {
  disk.setItem(old, '["one"]');
  lookup.mockImplementationOnce(async () => {
    disk.setItem(old, '["one","later"]');
    return [station('one')];
  });
  const radio = await load();
  await radio.migrateLegacyLikedStations();
  expect(disk.getItem(old)).toBe('["later"]');
});

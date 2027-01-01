import { expect, it } from 'vitest';
import { API_ORIGIN } from '../api/api-origin';
import { nativeResolutions, qualityMaster } from '../native-video-quality';

it('retains the grant and uses the authorized master for a specific size and Data Saver', () => {
  const url = API_ORIGIN + '/api/nfts/video/8/stream/master.m3u8?grant=' + 'a'.repeat(64);
  expect(qualityMaster(url, 1440)).toBe(url + '&quality=1440');
  expect(qualityMaster(url, 'low')).toBe(url + '&quality=low');
  expect(qualityMaster(url, 0)).toBe(url);
  expect(qualityMaster('https://example.test/other.m3u8', 720)).toBeUndefined();
});

it('ignores dangling variants, duplicates and resolutions over 2160p', () => {
  const variant = (size: string) => '#EXT-X-STREAM-INF:RESOLUTION=' + size + '\nfile.m3u8\n';
  expect(nativeResolutions('#EXTM3U\n' + variant('2560x1440') + variant('1440x2560') +
    variant('4096x4096') + '#EXT-X-STREAM-INF:RESOLUTION=640x360')).toEqual([1440]);
});

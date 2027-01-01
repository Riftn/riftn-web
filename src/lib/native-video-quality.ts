import { API_ORIGIN } from './api/api-origin';

const publicMaster = /\/videos\/(\d+)\/hls\/([a-z0-9]+)\/master\.m3u8$/i;

export function qualityMaster(master: string, quality: number | 'low') {
  if (!quality) return master;
  const match = publicMaster.exec(master);
  if (match) {
    const base = API_ORIGIN + '/api/media/low/' + match[1] + '/' + match[2] + '/master.m3u8';
    return quality === 'low' ? base : base + '?quality=' + quality;
  }
  if (master.startsWith(API_ORIGIN + '/api/nfts/video/') && master.includes('/stream/master.m3u8?grant=')) {
    const url = new URL(master);
    url.searchParams.set('quality', String(quality));
    return url.href;
  }
}

export function nativeResolutions(text: string) {
  const found = new Set<number>();
  const lines = text.trim().split(/\r?\n/);
  if (lines[0] !== '#EXTM3U') return [];
  lines.forEach((line, i) => {
    if (!line.startsWith('#EXT-X-STREAM-INF:') || !lines[i + 1] || lines[i + 1].startsWith('#')) return;
    const match = /[:,]RESOLUTION=(\d+)x(\d+)/.exec(line);
    if (!match) return;
    const size = Math.min(+match[1], +match[2]);
    if (size > 0 && size <= 2160) found.add(size);
  });
  return [...found].sort((a, b) => b - a);
}

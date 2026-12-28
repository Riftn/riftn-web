/** 1080p is the ceiling the ingest is tuned for; larger captures are scaled down. */
const MAX_LONG_SIDE = 1920;
const DEFAULT_SIZE = { width: 1280, height: 720 };

/** Even dimensions, long side capped: H.264 needs the former, the ingest the latter. */
export function outputSize(width: number, height: number): { width: number; height: number } {
  if (!width || !height) return { ...DEFAULT_SIZE };
  const scale = Math.min(1, MAX_LONG_SIDE / Math.max(width, height));
  return {
    width: Math.max(2, Math.round((width * scale) / 2) * 2),
    height: Math.max(2, Math.round((height * scale) / 2) * 2),
  };
}

/** The part of a source that fills a box without stretching it. */
export function coverSource(sourceWidth: number, sourceHeight: number, width: number, height: number) {
  const scale = Math.max(width / sourceWidth, height / sourceHeight);
  const sw = width / scale;
  const sh = height / scale;
  return { sx: (sourceWidth - sw) / 2, sy: (sourceHeight - sh) / 2, sw, sh };
}

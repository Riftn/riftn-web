// hls.js has already exhausted its own retries when a fatal error arrives.
// Give every live source one chance before waiting. Space out later passes
// so a broadcast that isn't ready doesn't generate a tight request loop.
export function startupFailover(live: boolean, started: boolean, sources: number, failures: number) {
  if (!live || started || sources < 2) return null;
  const next = failures % sources;
  const round = Math.floor(failures / sources);
  return { next, delay: round === 0 ? 0 : Math.min(1000 * 2 ** (round - 1), 10000) };
}

/** A deliberate leading playback time. Leave dates, links and times in prose alone. */
export function commentTime(text: string) {
  const match = /^(?:(\d{1,2}):([0-5]\d)|(\d{1,3})):([0-5]\d)(?=\s|$)/.exec(text);
  if (!match) return null;
  const seconds = Number(match[1] ?? 0) * 3600 + Number(match[2] ?? match[3]) * 60 + Number(match[4]);
  return { label: match[0], seconds };
}

export function seekPostVideo(player: HTMLVideoElement, seconds: number) {
  if (!player.isConnected || !Number.isFinite(player.duration) || !Number.isFinite(seconds) || seconds < 0 || seconds >= player.duration) return;
  player.currentTime = seconds;
}

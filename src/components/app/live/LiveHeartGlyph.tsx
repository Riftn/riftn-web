/**
 * The heart that flies up a live: flat #ff2d55 with a soft glow behind it in
 * the theme's colour (--live-heart-glow, red where a theme sets none),
 * drawn the same at every size (the emoji heart differs per platform and goes
 * soft when scaled). The glow is a gradient layer, not a filter, so a moving
 * heart costs no repaint over a playing video.
 */
export const LIVE_HEART_COLOR = '#ff2d55';
export const LIVE_HEART_PATH =
  'M12 21.2c-.3 0-.6-.1-.8-.3C7.1 17.4 2.5 13.6 2.5 8.9 2.5 6 4.7 3.8 7.4 3.8c1.9 0 3.5 1 4.6 2.6 1.1-1.6 2.7-2.6 4.6-2.6 2.7 0 4.9 2.2 4.9 5.1 0 4.7-4.6 8.5-8.7 12-.2.2-.5.3-.8.3z';

export function LiveHeartGlyph({ size }: { size: number }) {
  return (
    <span data-live-heart className="relative block" style={{ width: size, height: size }}>
      <span aria-hidden="true" className="absolute rounded-full"
        style={{ inset: -size * 0.28, background: 'radial-gradient(circle, rgb(var(--live-heart-glow, 255 45 85) / 0.42) 0%, rgb(var(--live-heart-glow, 255 45 85) / 0.14) 45%, rgb(var(--live-heart-glow, 255 45 85) / 0) 70%)' }} />
      <svg viewBox="0 0 24 24" width={size} height={size} className="relative block" aria-hidden="true">
        <path d={LIVE_HEART_PATH} fill={LIVE_HEART_COLOR} />
      </svg>
    </span>
  );
}

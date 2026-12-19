import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const source = readFileSync(resolve(__dirname, '../components/app/cards/LiveStreamCard.tsx'), 'utf8');

describe('live post HLS startup', () => {
  it('only labels advancing live audio while no picture is present', () => {
    expect(source).toContain('immersive && liveNow && !streamEnded && isPlaying && !playbackStatusUp && !liveRatio');
    expect(source).toContain('video.readyState < 2 || video.currentTime <= start');
    expect(source).toContain('video.srcObject.getVideoTracks().length');
    expect(source).toContain('checkLiveAudio && soundOnly');
  });

  it('starts the live element muted and requests playback when media arrives', () => {
    const liveVideo = source.match(/<video\s+ref=\{setLiveVideoRef\}[\s\S]*?\/>/)?.[0];
    expect(liveVideo).toBeDefined();
    expect(liveVideo).toMatch(/\bautoPlay\b/);
    expect(liveVideo).toContain('muted={isMuted}');
    expect(source).toContain('const [isMuted, setIsMuted] = useState(true)');
  });

  it('keeps a visible manual start when autoplay is blocked', () => {
    // A tap anywhere on the card starts it, and a paused live shows Play.
    expect(source).toContain("onClick={(e) => { e.stopPropagation(); cardTaps.onClick(e); }}");
    expect(source).toContain('{pausedLook && pausedGlyph}');
    // Blocked autoplay clears buffering, so the Play mark is what shows.
    expect(source).toContain("void video.play().catch(() => setIsBuffering(false));");
  });

  it('never draws the Play mark over the loading spinner', () => {
    expect(source).toContain(': !isPlaying && !isBuffering && !error && !broadcastPaused && hasPlaybackUrl;');
    expect(source).not.toContain('setIsPlaying(!isPlaying)');
  });
});

describe('live player actions', () => {
  it('puts the title before wrapping actions only on active desktop live posts', () => {
    expect(source).toContain('const titleFirst = desktop && postPage && stream.isLive && !streamEnded && !!stream.title?.trim();');
    expect(source).toMatch(/data-live-details>\s*\{titleFirst && titleRow\}\s*<ActionBar\b[\s\S]*?\/>\s*\{!titleFirst && titleRow\}/);
    expect(source.match(/\bdata-live-title\b/g)).toHaveLength(1);
  });

  it('keeps the overlay action bar in fullscreen only', () => {
    expect(source.match(/\bdata-live-player-actions\b/g)).toHaveLength(1);
    expect(source).toMatch(/\{isFullscreen && \(\s*<div\s+data-no-navigate\s+data-live-player-actions/);
  });
});

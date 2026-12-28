import { describe, expect, it } from 'vitest';
import { GREEN_TOP_DB, MODE_LEVELS, MUSIC_CEILING, channelCeiling, keptInGreen, meterPosition, meterPositionOf } from './sound-modes';

describe('sound modes', () => {
  it('starts music lower than a game', () => {
    expect(MODE_LEVELS.music.game).toBeLessThan(MODE_LEVELS.gaming.game);
  });

  it('holds music inside the green part of the meter', () => {
    expect(meterPositionOf(MUSIC_CEILING)).toBeLessThan(meterPosition(GREEN_TOP_DB));
    expect(channelCeiling('music', 'game', MODE_LEVELS.music.game, false)).toBe(MUSIC_CEILING);
    expect(channelCeiling('music', 'game', 0.1, false)).toBe(MUSIC_CEILING);
  });

  it('gets louder once the slider passes the start', () => {
    const louder = channelCeiling('music', 'game', 1, false);
    expect(louder).toBeGreaterThan(MUSIC_CEILING);
    expect(channelCeiling('music', 'game', 2, false)).toBe(1);
    expect(keptInGreen('music', 'game', 1, false)).toBe(false);
  });

  it('leaves a talking mic, and the other modes, alone', () => {
    expect(channelCeiling('music', 'mic', 1, false)).toBeNull();
    expect(channelCeiling('music', 'mic', 1, true)).toBe(MUSIC_CEILING);
    expect(channelCeiling('gaming', 'game', 1, false)).toBeNull();
    expect(channelCeiling(null, 'game', 1, true)).toBeNull();
  });

  it('reads silence as an empty meter and full scale as a full one', () => {
    expect(meterPositionOf(0)).toBe(0);
    expect(meterPositionOf(1)).toBe(1);
  });
});

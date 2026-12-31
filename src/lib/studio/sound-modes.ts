/**
 * Sound modes for a live: Talking, Gaming or Music, one tap each.
 *
 * A mode sets where the sliders start. Music also keeps its channel in the
 * green part of the meter, however heavy the beat, for as long as the slider
 * is at or below where the mode put it. Dragging it higher lifts that limit
 * with it, so louder really is louder. The app has a twin of this file.
 */
export type SoundMode = 'talking' | 'gaming' | 'music';
export const SOUND_MODES: readonly SoundMode[] = ['talking', 'gaming', 'music'];

type Channel = 'mic' | 'game' | 'music' | 'clip';

export const MODE_LEVELS: Record<SoundMode, Record<Channel, number>> = {
  talking: { mic: 1, game: 0.25, music: 0.25, clip: 0.6 },
  gaming: { mic: 1, game: 1, music: 0.45, clip: 1 },
  music: { mic: 1, game: 0.45, music: 0.45, clip: 0.45 },
};

/** Meter scale, in dBFS: the green part ends at -9, the amber part at -3. */
const METER_FLOOR_DB = -48;
export const GREEN_TOP_DB = -9;
export const AMBER_TOP_DB = -3;
/** Where music is held: just under the top of the green. */
export const MUSIC_CEILING = Math.pow(10, -10 / 20);

export function isSoundMode(value: unknown): value is SoundMode {
  return SOUND_MODES.includes(value as SoundMode);
}

/** Position along the meter, 0 to 1, of a level in dBFS. */
export function meterPosition(db: number): number {
  return Math.min(1, Math.max(0, (db - METER_FLOOR_DB) / -METER_FLOOR_DB));
}

/** Position along the meter, 0 to 1, of a peak level (1 is full scale). */
export function meterPositionOf(level: number): number {
  return level > 0 ? meterPosition(20 * Math.log10(level)) : 0;
}

/** The mic only counts as music when it is set to keep music and bass. */
function carriesMusic(mode: SoundMode | null, channel: Channel, micMusic: boolean): boolean {
  return mode === 'music' && (channel !== 'mic' || micMusic);
}

/** The loudest peak a channel may send, or null for no limit of its own. */
export function channelCeiling(mode: SoundMode | null, channel: Channel, volume: number, micMusic: boolean): number | null {
  if (!carriesMusic(mode, channel, micMusic)) return null;
  const start = MODE_LEVELS.music[channel];
  if (volume <= start) return MUSIC_CEILING;
  return Math.min(1, (MUSIC_CEILING * volume) / start);
}

/** Whether the channel is being kept in the green right now. */
export function keptInGreen(mode: SoundMode | null, channel: Channel, volume: number, micMusic: boolean): boolean {
  return channelCeiling(mode, channel, volume, micMusic) === MUSIC_CEILING;
}

import { beforeEach, describe, expect, it } from 'vitest';
import { readRingtone, saveRingtone } from '@/lib/ringtone-choice';
import { drawRingtone, ringPart, ringtoneWav, ringVolume, RINGTONE_IDS } from '@/lib/ringtone-tones';

describe('ringtones', () => {
  beforeEach(() => localStorage.clear());

  it.each(RINGTONE_IDS)('%s is audible, never clips and loops without a click', id => {
    const samples = drawRingtone(id);
    const peak = samples.reduce((most, value) => Math.max(most, Math.abs(value)), 0);
    expect(peak).toBeGreaterThan(0.3);
    expect(peak).toBeLessThanOrEqual(0.801);
    expect(Math.abs(samples[0])).toBeLessThan(0.02);
    expect(Math.abs(samples[samples.length - 1])).toBeLessThan(0.02);
  });

  it('writes a playable WAV header', () => {
    const wav = ringtoneWav('pulse');
    expect(String.fromCharCode(...wav.slice(0, 4), ...wav.slice(8, 12))).toBe('RIFFWAVE');
    expect(new DataView(wav.buffer).getUint32(40, true)).toBe(wav.length - 44);
  });

  it('keeps the 20 seconds inside the sound', () => {
    expect(ringPart(52, 192)).toEqual({ start: 52, length: 20 });
    expect(ringPart(190, 192)).toEqual({ start: 172, length: 20 });
    expect(ringPart(5, 8)).toEqual({ start: 0, length: 8 });
  });

  it('fades in to full volume', () => {
    expect(ringVolume(false, 0)).toBe(1);
    expect(ringVolume(true, 0)).toBeGreaterThan(0);
    expect(ringVolume(true, 1)).toBeLessThan(ringVolume(true, 3));
    expect(ringVolume(true, 9)).toBe(1);
  });

  it('remembers the pick and survives broken storage', () => {
    expect(readRingtone().pick).toBe('riftn');
    expect(saveRingtone({ pick: 'aurora' })).toBe(true);
    expect(readRingtone()).toMatchObject({ pick: 'aurora' });
    localStorage.setItem('riftn.ringtone', '{"pick":"own"}');
    expect(readRingtone().pick).toBe('riftn');
    localStorage.setItem('riftn.ringtone', 'nope');
    expect(readRingtone().pick).toBe('riftn');
  });
});

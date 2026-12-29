import { statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { walkable } from './floor';
import { onAir, RADIO, radioReach, songs } from './radio';

const from = (away: number) => radioReach({ x: RADIO.x, z: RADIO.z + away, turn: 0 }).loud;
describe('the Christmas radio', () => {
  it('is silent from across the room and gets louder as you walk up', () => {
    expect(from(6.5)).toBe(0);
    for (const [far, near] of [[5.5, 4], [4, 2.5], [2.5, 1.4]]) expect(from(near)).toBeGreaterThan(from(far));
    expect(from(1.4)).toBeCloseTo(0.6);
  });
  it('can be heard from where you can stand by the desk, and not at the door', () => {
    expect(walkable(RADIO.x, RADIO.z + 1)).toBe(true);
    expect(from(1)).toBeGreaterThan(0.5);
    expect(radioReach({ x: 0, z: 7.8, turn: 0 }).loud).toBe(0);
  });
  it('plays every song in turn and then starts again', () => {
    let at = 0;
    songs.forEach(({ seconds }, index) => { expect(onAir((at + 1) * 1000)).toMatchObject({ index }); at += seconds; });
    expect(onAir((at + 1) * 1000).index).toBe(0);
  });
  it('has every song', () => {
    for (const { file } of songs) expect(statSync(`public/sounds/hq/christmas/${file}.mp3`).size).toBeGreaterThan(400000);
  });
});

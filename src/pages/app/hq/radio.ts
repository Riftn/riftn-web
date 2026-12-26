import { hearing, type Voice } from './desk-sounds';
import { desks } from './floor';

/** The songs, in the order they play. Where each one is from is in /sounds/hq/christmas/credits.txt, and who plays it is on the front of the radio. */
export const songs = [
  { file: 'jingle-bells', title: 'Jingle Bells', by: 'Kevin MacLeod', seconds: 137.9 },
  { file: 'hark-the-herald', title: 'Hark! The Herald Angels Sing', by: 'US Air Force Band', seconds: 114.2 },
  { file: 'deck-the-halls', title: 'Deck the Halls', by: 'Kevin MacLeod', seconds: 130 },
  { file: 'good-king-wenceslas', title: 'Good King Wenceslas', by: 'US Army Band', seconds: 71.2 },
  { file: 'we-wish-you', title: 'We Wish You a Merry Christmas', by: 'Kevin MacLeod', seconds: 130.7 },
  { file: 'three-ships', title: 'I Saw Three Ships', by: 'US Air Force Band', seconds: 187 },
  { file: 'up-on-the-housetop', title: 'Up on the Housetop', by: 'Kevin MacLeod', seconds: 66.1 },
  { file: 'o-tannenbaum', title: 'O Tannenbaum', by: 'US Army Band', seconds: 87.6 },
];
const lap = songs.reduce((sum, { seconds }) => sum + seconds, 0);

/** What is on, and how far in. It goes by the clock, so everyone in HQ hears the same moment, like any radio. */
export function onAir(now = Date.now()) {
  let into = (now / 1000) % lap, index = 0;
  while (index < songs.length - 1 && into >= songs[index].seconds) into -= songs[index++].seconds;
  return { index, into };
}

/** On the desk of the one who runs the place, between the cushion and the name plate. */
const { x, z } = desks[4];
export const RADIO = { x: x - 0.56, y: 0.904, z: z + 0.42 };

/** Nothing from across the room, a tune as you walk up, and properly there beside the desk. */
export function radioReach(from: { x: number; z: number; turn: number }): Voice {
  const away = Math.hypot(RADIO.x - from.x, RADIO.z - from.z), near = Math.min(1, Math.max(0, (6 - away) / 4.6));
  return { loud: 0.6 * near * near * (3 - 2 * near), side: hearing(from, RADIO).side };
}

/** The radio itself. A song is only fetched once somebody is close enough to hear it. */
export function wireless(speaker: BaseAudioContext, to: AudioNode) {
  const level = new GainNode(speaker, { gain: 0 }), place = new StereoPannerNode(speaker);
  // A small speaker in a wooden box: no deep bass and no sparkle.
  const box = new BiquadFilterNode(speaker, { type: 'highpass', frequency: 170 }), cloth = new BiquadFilterNode(speaker, { type: 'lowpass', frequency: 6500 });
  box.connect(cloth).connect(level).connect(place).connect(to);
  let playing: AudioBufferSourceNode | undefined, busy = false, over = false, retry = 0;
  const tune = async () => {
    busy = true;
    try {
      const { index } = onAir(), answer = await fetch('/sounds/hq/christmas/' + songs[index].file + '.mp3');
      if (!answer.ok) throw new Error('missing');
      const buffer = await speaker.decodeAudioData(await answer.arrayBuffer()), now = onAir();
      // It took so long that the next song is on already.
      if (over || now.index !== index || now.into >= buffer.duration) return;
      const source = playing = new AudioBufferSourceNode(speaker, { buffer });
      source.connect(box); source.onended = () => { source.disconnect(); if (playing === source) playing = undefined; };
      source.start(0, now.into, songs[index].seconds - now.into);
    } catch { retry = performance.now() + 15000; } finally { busy = false; }
  };
  return {
    /** `give` makes room for voices, parties and the siren. */
    from({ loud, side }: Voice, give: number) {
      level.gain.setTargetAtTime(loud * give, speaker.currentTime, 0.2); place.pan.setTargetAtTime(side, speaker.currentTime, 0.12);
      if (loud > 0 && !playing && !busy && performance.now() > retry) void tune();
    },
    stop() { over = true; level.gain.setTargetAtTime(0, speaker.currentTime, 0.06); playing?.stop(speaker.currentTime + 0.4); },
  };
}

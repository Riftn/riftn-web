import { FOUNTAIN } from './ground';

/** From here on nobody hears the fountain any more, in metres. */
export const EARSHOT = 15;
/** How loud the water is from a distance: full at the rim, gone long before the busker and the radio start. */
export const loud = (away: number) => { const near = Math.min(1, Math.max(0, 1 - (away - FOUNTAIN.room) / (EARSHOT - FOUNTAIN.room))); return near * near; };

/** The sound of falling water: a low part for the pool and a bright one for the drops, both cut out of one piece of noise. */
export function rushing(air: AudioContext, hiss: AudioBuffer, into: AudioNode) {
  const out = air.createGain(), side = air.createStereoPanner(); out.gain.value = 0; out.connect(side).connect(into); let on = false;
  const pour = (type: BiquadFilterType, tone: number, much: number, speed: number) => { const node = air.createBufferSource(), cut = air.createBiquadFilter(), gain = air.createGain(); node.buffer = hiss; node.loop = true; node.playbackRate.value = speed; cut.type = type; cut.frequency.value = tone; cut.Q.value = 0.5; gain.gain.value = much; node.connect(cut).connect(gain).connect(out); node.start(0, Math.random() * hiss.duration); };
  return {
    /** Where the ears are, and which way right is across the ground. */
    step({ x, z }: { x: number; z: number }, [rx, rz]: number[]) {
      const dx = FOUNTAIN.x - x, dz = FOUNTAIN.z - z, away = Math.hypot(dx, dz) || 0.01, now = air.currentTime;
      if (!on && away < EARSHOT) { on = true; pour('lowpass', 420, 0.5, 0.8); pour('bandpass', 1300, 0.22, 0.93); pour('highpass', 3800, 0.045, 1.07); }
      if (!on) return;
      out.gain.setTargetAtTime(loud(away) * 0.42, now, 0.25); side.pan.setTargetAtTime((dx * rx + dz * rz) / away / (Math.hypot(rx, rz) || 1) * 0.6 * Math.min(1, away / FOUNTAIN.room), now, 0.1);
    },
    /** A coin goes in, so many seconds from now and so far away: a small drop that jumps up. */
    plop(after: number, away: number) {
      const much = 0.16 * loud(Math.max(FOUNTAIN.room, away - 2)); if (!much) return;
      const at = air.currentTime + Math.max(0, after), drop = air.createOscillator(), gain = air.createGain();
      drop.frequency.setValueAtTime(480 + Math.random() * 160, at); drop.frequency.exponentialRampToValueAtTime(1500, at + 0.07); gain.gain.setValueAtTime(0, at); gain.gain.linearRampToValueAtTime(much, at + 0.008); gain.gain.exponentialRampToValueAtTime(0.0004, at + 0.16); drop.connect(gain).connect(into); drop.start(at); drop.stop(at + 0.2);
    },
  };
}

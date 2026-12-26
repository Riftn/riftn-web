/**
 * Sound: the delivered sound bank, played through Web Audio with a little life
 * in it — every hit a slightly different pitch, panned to where it happened on
 * screen, a synthesised low thump under the heavy ones, and the music ducked
 * and muffled when the game is paused.
 */

const BANK = {
  punch: ['punch_00', 'punch_01', 'punch_02', 'punch_03', 'punch_04'],
  whoosh: ['punch_in_the_wind', 'sword_wind_00', 'sword_wind_01'],
  sword: ['sword_collision_00', 'sword_collision_01', 'sword_collision_02', 'sword_collision_03', 'sword_collision_04'],
  blood: ['blood_00', 'blood_01', 'blood_02'],
  down: ['fall_sound', 'fall_sound2'],
  land: ['touched_the_ground'],
  jump: ['jump'],
  heal: ['life_item'],
  select: ['select', 'sound_of_option_00', 'sound_of_option_01'],
  ok: ['ok'],
  no: ['conflicts_in_the_option'],
  special: ['special_00_del', 'special_01_del'],
  slam: ['rocks_00', 'rocks_01', 'rocks_02', 'rocks_03', 'rocks_04'],
  roar: ['shark_mouth_00', 'shark_mouth_01', 'shark_mouth_02', 'shark_mouth_03', 'shark_mouth_04'],
  bite: ['biting_shark_00', 'biting_shark_01', 'biting_shark_02', 'biting_shark_03'],
  wave: ['shark_spit_00', 'shark_spit_01', 'shark_spit_02'],
  sharks: ['biting_shark_00', 'shark_spit_01'],
  grab: ['sound_of_option_02'],
  ice: ['ice_impact_00', 'ice_impact_01', 'ice_impact_02', 'ice_impact_03'],
};

export class Sound {
  constructor() {
    this.ctx = null;
    this.buffers = new Map();
    this.master = null;
    this.sfx = null;
    this.music = null;
    this.musicSrc = null;
    this.filter = null;
    this.muted = false;
    this.lastPlay = new Map();
    this.view = 854;
  }

  /** Browsers only allow sound after a gesture; called from the first key or tap. */
  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try {
      this.ctx = new AC();
    } catch {
      return;
    }
    const c = this.ctx;
    this.master = c.createGain();
    this.master.gain.value = 0.9;
    this.filter = c.createBiquadFilter();
    this.filter.type = 'lowpass';
    this.filter.frequency.value = 20000;
    const comp = c.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.ratio.value = 4;
    this.master.connect(this.filter).connect(comp).connect(c.destination);
    this.sfx = c.createGain();
    this.sfx.gain.value = 0.85;
    this.sfx.connect(this.master);
    this.music = c.createGain();
    this.music.gain.value = 0.32;
    this.music.connect(this.master);
    this.loadAll();
  }

  async loadAll() {
    const names = new Set(Object.values(BANK).flat());
    names.add('stagio_music');
    await Promise.all(
      [...names].map(async (n) => {
        try {
          const res = await fetch(`media/${n}.ogg`);
          const data = await res.arrayBuffer();
          const buf = await this.ctx.decodeAudioData(data);
          this.buffers.set(n, buf);
          if (n === 'stagio_music' && this.wantMusic) this.startMusic();
        } catch {
          /* a sound that will not decode (old Safari and Ogg) stays silent */
        }
      }),
    );
  }

  play(kind, { x = null, camX = 0, vol = 1, rate = 1 } = {}) {
    if (!this.ctx || this.muted) return;
    const list = BANK[kind];
    if (!list) return;
    // The same sound twice in one frame is one louder sound, not two.
    const now = this.ctx.currentTime;
    const last = this.lastPlay.get(kind) || 0;
    if (now - last < 0.025) return;
    this.lastPlay.set(kind, now);
    const name = list[Math.floor(Math.random() * list.length)];
    const buf = this.buffers.get(name);
    if (!buf) return;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = rate * (0.92 + Math.random() * 0.16);
    const g = this.ctx.createGain();
    g.gain.value = vol;
    let out = g;
    if (x != null && this.ctx.createStereoPanner) {
      const pan = this.ctx.createStereoPanner();
      pan.pan.value = Math.max(-0.8, Math.min(0.8, ((x - camX) / this.view - 0.5) * 1.4));
      g.connect(pan);
      out = pan;
    }
    out.connect(this.sfx);
    src.connect(g);
    src.start();
  }

  /** A short synthesised low punch under the heavy hits. */
  thump(power = 1) {
    if (!this.ctx || this.muted) return;
    const c = this.ctx;
    const t = c.currentTime;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(120 + 30 * power, t);
    o.frequency.exponentialRampToValueAtTime(38, t + 0.18);
    g.gain.setValueAtTime(0.55 * power, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
    o.connect(g).connect(this.sfx);
    o.start(t);
    o.stop(t + 0.25);
  }

  /** A rising sweep for the boss's entrance and the special. */
  riser(seconds = 1.2) {
    if (!this.ctx || this.muted) return;
    const c = this.ctx;
    const t = c.currentTime;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(70, t);
    o.frequency.exponentialRampToValueAtTime(520, t + seconds);
    const f = c.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(300, t);
    f.frequency.exponentialRampToValueAtTime(4000, t + seconds);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.12, t + seconds * 0.8);
    g.gain.exponentialRampToValueAtTime(0.0001, t + seconds);
    o.connect(f).connect(g).connect(this.sfx);
    o.start(t);
    o.stop(t + seconds + 0.05);
  }

  startMusic() {
    this.wantMusic = true;
    if (!this.ctx || this.musicSrc) return;
    const buf = this.buffers.get('stagio_music');
    if (!buf) return;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    src.connect(this.music);
    src.start();
    this.musicSrc = src;
  }

  /** Paused or a big moment: muffle everything and drop the music back. */
  duck(on) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.filter.frequency.setTargetAtTime(on ? 900 : 20000, t, 0.08);
    this.music.gain.setTargetAtTime(on ? 0.14 : 0.32, t, 0.15);
  }

  setMuted(m) {
    this.muted = m;
    if (this.master) this.master.gain.value = m ? 0 : 0.9;
  }
}

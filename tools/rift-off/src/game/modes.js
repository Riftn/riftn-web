/**
 * The solo modes. Each one is a set of rules the director (index.js) runs:
 *   tuning      how tough the units are
 *   spawn(d)    decides which machine wakes up next
 *   tick(d,dt)  runs the clock and the win or lose conditions
 *   hud(d)      what the top of the screen says
 * `d` is the director.
 */

const pick = (rng, table) => {
  let sum = 0;
  for (const [, w] of table) sum += w;
  let r = rng.float() * sum;
  for (const [name, w] of table) {
    r -= w;
    if (r <= 0) return name;
  }
  return table[0][0];
};

/** Who may come in at which wave. */
const waveTable = (n) => [
  ['vanguard', 10],
  ['irregular', n >= 2 ? 3 + n * 0.7 : 0],
  ['breacher', n >= 3 ? 1 + n * 0.35 : 0],
  ['marksman', n >= 4 ? 1 + n * 0.25 : 0],
];

export const UPGRADES = [
  { id: 'damage', name: 'Filed Tips', text: '+20% gun damage', icon: 'bolt', apply: (d) => (d.weapons.damageScale += 0.2) },
  { id: 'rate', name: 'Gun Oil', text: '+15% rate of fire', icon: 'fast', apply: (d) => (d.weapons.rateScale += 0.15) },
  { id: 'health', name: 'Scrap Vest', text: '+30 health, healed now', icon: 'heart', apply: (d) => { d.player.health.max += 30; d.player.health.value = d.player.health.max; } },
  { id: 'dash', name: 'Second Wind', text: '+1 dodge', icon: 'dash', max: 2, apply: (d) => (d.player.movement.maxDashes += 1) },
  { id: 'speed', name: 'Better Boots', text: '+10% move speed', icon: 'run', max: 3, apply: (d) => (d.player.movement.speedScale += 0.1) },
  { id: 'nade', name: 'Deep Pockets', text: '+1 bomb', icon: 'orb', max: 3, apply: (d) => { d.maxGrenades += 1; d.grenades = d.maxGrenades; } },
  { id: 'leech', name: 'Field Repairs', text: 'Kills heal 8 health', icon: 'leech', max: 3, apply: (d) => (d.leech += 8) },
  { id: 'crit', name: 'Weak Spots', text: '+50% damage to lens and battery', icon: 'eye', max: 3, apply: (d) => (d.headScale += 0.5) },
  { id: 'charge', name: 'Black Coffee', text: 'Adrenaline fills 40% faster', icon: 'wire', max: 3, apply: (d) => (d.chargeScale += 0.4) },
];

/** The machines that walk the city in The Hunt, and in what order they start. */
const PACK = ['vanguard', 'irregular', 'vanguard', 'marksman', 'vanguard', 'breacher', 'irregular', 'vanguard'];

export const MODES = {
  hunt: {
    id: 'hunt',
    name: 'The Hunt',
    tag: 'They do not know you are here',
    text: 'Machines walk the city and none of them has seen you. Stay low in the tall grass, use the crossbow, aim for the lens. Then the Old King comes to see what happened.',
    color: '#6f8f3c',
    moods: ['gold', 'mist', 'moon'],
    lives: 3,
    best: 'time',
    gun: 'rail',
    from: [-3.6, 30.2, 0],
    start(d) {
      d.stealth = true;
      d.clock = 0;
      d.kingLeft = -1;
      d.kingDone = false;
      for (const name of PACK.slice(0, Math.max(6, d.maxUnits))) d.spawnPatrol(name);
    },
    tuning: () => ({ health: 0.9, damage: 0.95, speed: 1, aim: 0.8, notice: 4.2 }),
    tick(d, dt) {
      d.clock += dt;
      if (d.alive || d.runTime < 1) return;
      if (d.kingDone) {
        if (!d.boss) d.finish(true);
        return;
      }
      if (d.kingLeft < 0) {
        d.kingLeft = 5;
        d.weapons.refill(1);
        d.ui.banner.show('The Old King', 'It heard the quiet. It is coming.', 3);
        d.sound('boss');
        return;
      }
      d.kingLeft -= dt;
      if (d.kingLeft > 0) return;
      d.kingDone = true;
      d.stealth = false;
      d.spawnUnit('warden');
    },
    spawn: () => null,
    cap: () => 0,
    gap: () => 9,
    hud: (d) => ({ label: d.kingLeft >= 0 ? 'The Old King' : 'Still walking', value: d.kingLeft >= 0 && !d.kingDone ? Math.ceil(d.kingLeft) : d.alive, unit: clockText(d.clock) }),
    result: (d, won) => ({ headline: won ? clockText(d.clock, true) : `${d.kills} down`, best: won ? -Math.round(d.clock * 10) / 10 : null }),
  },

  survival: {
    id: 'survival',
    name: 'Last Stand',
    tag: 'Endless waves',
    text: 'They wake up in the grass and come for you. Every wave is worse, every wave you patch yourself up better. The Old King walks in on wave 5.',
    color: '#c9683a',
    moods: ['gold', 'mist', 'dusk', 'moon'],
    lives: 3,
    best: 'wave',
    start(d) {
      d.wave = 0;
      d.breather = 3;
      d.queue = 0;
    },
    tuning: (d) => ({ health: 1 + d.wave * 0.07, damage: 0.8 + d.wave * 0.045, speed: 1 + Math.min(0.25, d.wave * 0.012), aim: 0.75 + Math.min(0.75, d.wave * 0.05) }),
    tick(d, dt) {
      if (d.breather > 0) {
        d.breather -= dt;
        if (d.breather <= 0) {
          d.wave++;
          const boss = d.wave % 5 === 0;
          d.queue = Math.round(5 + d.wave * 2.2) - (boss ? 4 : 0);
          d.bossDue = boss;
          d.applyTuning();
          d.surge();
          d.ui.banner.show(boss ? 'The Old King' : `Wave ${d.wave}`, boss ? 'Go for the red eye. Keep moving.' : `${d.queue} machines`, 2.6);
          d.sound(boss ? 'boss' : 'wave');
          d.setMoodForWave();
        }
        return;
      }
      if (d.bossDue && d.alive < 3) {
        d.bossDue = false;
        d.spawnUnit('warden');
      }
      if (d.queue <= 0 && d.alive === 0 && !d.bossDue) {
        d.addScore(200 + d.wave * 50, 'Wave clear');
        d.weapons.refill(0.5);
        d.breather = 5;
        d.offerUpgrades();
      }
    },
    spawn: (d) => (d.breather > 0 || d.queue <= 0 ? null : (d.queue--, pick(d.rng, waveTable(d.wave)))),
    cap: (d) => Math.min(d.maxUnits, 4 + Math.floor(d.wave * 0.7)),
    gap: (d) => Math.max(0.35, 1.3 - d.wave * 0.08),
    hud: (d) => ({ label: d.breather > 0 && d.wave ? 'Next wave' : `Wave ${Math.max(1, d.wave)}`, value: d.breather > 0 ? Math.ceil(d.breather) : d.queue + d.alive + (d.bossDue ? 1 : 0), unit: d.breather > 0 ? 'seconds' : 'left' }),
    result: (d) => ({ headline: `Wave ${d.wave}`, best: d.wave }),
  },

  strike: {
    id: 'strike',
    name: 'Scrap Run',
    tag: '3 minutes, most points',
    text: 'Three minutes. Bring down as many machines as you can, quickly one after another, to build the multiplier.',
    color: '#c79a3a',
    moods: ['gold', 'dusk'],
    lives: Infinity,
    best: 'score',
    start(d) {
      d.clock = 180;
    },
    tuning: () => ({ health: 0.8, damage: 0.8, speed: 1.08, aim: 0.8 }),
    tick(d, dt) {
      d.clock -= dt;
      if (d.clock <= 0) d.finish(true);
      else if (d.clock < 10 && Math.ceil(d.clock) !== d._tick) {
        d._tick = Math.ceil(d.clock);
        d.sound('tick');
      }
    },
    spawn: (d) => pick(d.rng, [['vanguard', 8], ['irregular', 7], ['breacher', d.clock < 120 ? 2 : 0], ['marksman', d.clock < 90 ? 2 : 0.5]]),
    cap: (d) => Math.min(d.maxUnits, d.clock > 120 ? 7 : 9),
    gap: () => 0.45,
    hud: (d) => ({ label: 'Time', value: clockText(d.clock), unit: `${d.kills} kills`, warn: d.clock < 15 }),
    result: (d) => ({ headline: `${d.score.toLocaleString('en-US')} points`, best: d.score }),
  },

  hold: {
    id: 'hold',
    name: 'Signal Fire',
    tag: 'Stand by the flare',
    text: 'Help only comes to a flare somebody keeps burning. Stay inside the stakes. The machines stamp it out when you leave. First to 100.',
    color: '#8c9a4a',
    moods: ['moon', 'mist'],
    lives: Infinity,
    best: 'margin',
    start(d) {
      d.zoneIndex = -1;
      d.zoneLeft = 0;
      d.mine = 0;
      d.theirs = 0;
    },
    tuning: (d) => ({ health: 0.95, damage: 0.85, speed: 1.05, aim: 0.8 + d.mine * 0.004 }),
    tick(d, dt) {
      d.zoneLeft -= dt;
      if (d.zoneLeft <= 0) d.nextZone(40);
      const inside = !d.player.dead && d.inZone(d.player.feetPosition);
      let enemies = 0;
      for (const a of d.ai.agents) if (a.alive && d.inZone(a.position)) enemies++;
      d.zoneState = inside ? (enemies ? 'fight' : 'mine') : enemies ? 'theirs' : 'free';
      if (inside) d.mine += dt * (enemies ? 0.45 : 1.25);
      if (enemies && !inside) d.theirs += dt * (0.7 + Math.min(4, enemies) * 0.12);
      if (d.mine >= 100) d.finish(true);
      else if (d.theirs >= 100) d.finish(false);
    },
    spawn: (d) => pick(d.rng, [['vanguard', 8], ['irregular', 6], ['breacher', 3], ['marksman', 1.5]]),
    cap: (d) => Math.min(d.maxUnits, 8),
    gap: () => 1,
    goal: (d) => d.zonePos,
    hud: (d) => ({ label: { mine: 'Burning', theirs: 'They are stamping it out', fight: 'Hold them off', free: 'Go to the smoke' }[d.zoneState] ?? 'Flare', duel: [d.mine, d.theirs], unit: `Moves in ${Math.max(0, Math.ceil(d.zoneLeft))}`, warn: d.zoneState === 'theirs' }),
    result: (d) => ({ headline: `${Math.floor(d.mine)} to ${Math.floor(d.theirs)}`, best: Math.round(d.mine - d.theirs) }),
  },

  gungame: {
    id: 'gungame',
    name: 'Every Gun',
    tag: 'Race through all five',
    text: 'Two kills and you get the next gun. Twelve steps, the last one by hand. Beat your time.',
    color: '#a8743f',
    moods: ['dusk', 'gold'],
    lives: Infinity,
    best: 'time',
    steps: ['rifle', 'smg', 'shotgun', 'pistol', 'rail', 'smg', 'rifle', 'shotgun', 'rail', 'pistol', 'smg', 'melee'],
    start(d) {
      d.step = 0;
      d.stepKills = 0;
      d.clock = 0;
      d.weapons.setLoadout([this.steps[0]]);
    },
    tuning: () => ({ health: 0.75, damage: 0.75, speed: 1.05, aim: 0.75 }),
    tick(d, dt) {
      d.clock += dt;
    },
    onKill(d, cause) {
      const want = this.steps[d.step];
      if (want === 'melee' && cause !== 'melee') return;
      if (++d.stepKills < (want === 'melee' ? 1 : 2)) return;
      d.stepKills = 0;
      d.step++;
      if (d.step >= this.steps.length) {
        d.finish(true);
        return;
      }
      const next = this.steps[d.step];
      const id = next === 'melee' ? 'pistol' : next;
      d.weapons.setLoadout([id]);
      const st = d.weapons.states.get(id);
      st.mag = next === 'melee' ? 0 : st.def.magSize;
      st.chambered = next !== 'melee';
      st.reserve = next === 'melee' ? 0 : st.def.reserve;
      d.weapons.viewmodel.boltHold = 0;
      d.weapons.viewmodel.play('draw');
      d.ui.banner.show(next === 'melee' ? 'Finish it by hand' : st.def.label, next === 'melee' ? 'One melee kill to win' : `${d.step + 1} of ${this.steps.length}`, 1.6);
      d.sound('level');
    },
    spawn: (d) => pick(d.rng, [['vanguard', 10], ['irregular', 6]]),
    cap: (d) => Math.min(d.maxUnits, 7),
    gap: () => 0.6,
    hud(d) {
      const s = this.steps[Math.min(d.step, this.steps.length - 1)];
      return { label: `Gun ${Math.min(d.step + 1, this.steps.length)} of ${this.steps.length}`, value: clockText(d.clock), unit: s === 'melee' ? 'melee kill' : 2 - d.stepKills === 1 ? '1 kill to go' : '2 kills to go', bar: (d.step + d.stepKills / 2) / this.steps.length };
    },
    result: (d, won) => ({ headline: won ? clockText(d.clock, true) : `Gun ${d.step + 1}`, best: won ? -Math.round(d.clock * 10) / 10 : null }),
  },

  oneshot: {
    id: 'oneshot',
    name: 'One Arrow',
    tag: 'One hit, both ways',
    text: 'Every hit kills, theirs too. Crossbow and pistol. Three lives. How far can you go?',
    color: '#a03a2c',
    gun: 'rail',
    moods: ['mist', 'dusk'],
    lives: 3,
    best: 'kills',
    start(d) {
      d.weapons.setLoadout(['rail', 'pistol']);
      d.weapons.damageScale = 20;
      d.fragile = true;
    },
    tuning: (d) => ({ health: 0.6, damage: 1, speed: 0.95 + Math.min(0.3, d.kills * 0.006), aim: 0.42 + Math.min(0.5, d.kills * 0.01) }),
    tick(d) {
      d.applyTuning();
    },
    spawn: (d) => pick(d.rng, [['vanguard', 9], ['irregular', d.kills > 6 ? 5 : 0], ['marksman', d.kills > 12 ? 2 : 0]]),
    cap: (d) => Math.min(d.maxUnits, 3 + Math.floor(d.kills / 8)),
    gap: () => 1.1,
    hud: (d) => ({ label: 'Kills', value: d.kills, unit: `${d.lives} ${d.lives === 1 ? 'life' : 'lives'}` }),
    result: (d) => ({ headline: `${d.kills} kills`, best: d.kills }),
  },
};

export const MODE_ORDER = ['hunt', 'survival', 'strike', 'hold', 'gungame', 'oneshot'];

export function clockText(s, tenths = false) {
  const t = Math.max(0, s);
  const m = Math.floor(t / 60);
  const r = t - m * 60;
  return `${m}:${tenths ? r.toFixed(1).padStart(4, '0') : String(Math.floor(r)).padStart(2, '0')}`;
}

import type { crowd } from './crowd';
import { out, settle, SOLID } from './ground';
import { near } from './newyear';
import type { Play } from './troupe';
import type { Corner } from './wire';

/**
 * Regulars: four people who stroll around the square, walk up to whoever is new
 * and have a word. They only exist on your own screen, so nothing about them is
 * sent, and each visitor is met by all of them.
 */
type People = Awaited<ReturnType<typeof crowd>>;
type Who = { body: number; from: [number, number]; quick: number; lines: string[] };
/** After the performers, and below the visitors who fill a quiet square. */
export const FOLK = 71010;
/** What they say. The recordings go by the same names, in public/square/acts. */
export const WORDS: Record<string, string> = {
  r1: 'Oi oi! \'Appy New Year, me old china!', r2: 'Cor, it\'s taters out \'ere. Go stand by the music, warm up your plates of meat.', r3: 'You seen that magician? \'Ad a butcher\'s at \'is \'at. Nothin\' in it! Then, bosh! Doves!', r4: 'Midnight, over the Town \'All. Fireworks! You don\'t wanna miss it, trust me.', r5: 'Alright, guv\'nor? Lovely night for it.',
  d1: '\'Ello darlin\'! \'Appy New Year to ya!', d2: 'Ooh, look at you, all dressed up! Give us a twirl!', d3: 'I told that statue a joke. Not a flicker. Miserable so-and-so.', d4: 'New year, new me! Well. Same me, new \'at.', d5: 'You on your own, love? Come and \'ave a dance by the music!', d6: 'That mime\'s been stuck be\'ind that wall all day. Someone wanna find \'er a door?',
  c1: 'Well, howdy! Happy New Year, friend!', c2: 'Y\'all call this cold? Okay. Yeah. This is real cold.', c3: 'Back home, everything\'s bigger. But that Town Hall? That\'ll do just fine.', c4: 'Stick around till midnight! I hear the whole sky\'s gonna light up!', c6: 'You have yourself a wonderful evening now, y\'hear?',
  a1: 'Hey! Happy New Year! Oh my gosh, I love your look!', a2: 'I came for the magic show, I\'m staying for the music. This place is everything!', a3: 'Is that guy a statue, or is he just ignoring me? I get that a lot.', a4: 'Ten, nine, eight... okay, I\'m just practicing. Happy New Year!', a5: 'If you wanna say something to everybody, grab a free corner. They\'re free! It\'s in the name!', a6: 'Okay, that mime is trapped and nobody is helping. This is so New York.',
  r6: 'That fella with the guitar? Proper pipes on \'im. Round the back, by the big tree.', r7: 'I chucked a penny in that fountain. Wished for me penny back.', r8: 'Me knees are gone, but I can still do the twist. Watch!', r9: 'My missus says I talk too much. I told \'er all about it. Took three hours.',
  d7: 'Them dancers! I\'d be up there meself if it weren\'t for me \'ip.', d8: 'I ain\'t lost, love. I\'m just enjoyin\' all the streets twice.', d9: 'That magician pulled a coin out me ear. I kept it.', d0: 'You\'ve got a lovely face, you \'ave. Does it \'urt?',
  c5: 'Name\'s Chuck. I wave at everybody. Saves time.', c7: 'I asked that statue for directions. Worst tour guide I ever had.', c8: 'Found me a fountain with horses in it. Now that is plumbin\'.', c9: 'I know one dance, friend, and here it comes!',
  a7: 'I\'ve walked around this square like nine times. It\'s my cardio.', a8: 'Did you see him float? He floated! No strings! I checked!', a9: 'Pro tip: clap next to the mime. Just trust me.', a0: 'I don\'t dance in public. Okay, fine, one song.',
};
/** What their hands and feet do with a line, where talking with the hands is not enough. By number, as in the bar: laugh, cheer, dance. */
const DEEDS: Record<string, number> = { r7: 4, r8: 6, d8: 4, d0: 4, d5: 6, c5: 1, c9: 6, a8: 3, a9: 2, a0: 6 };
/** The ones for the turn of the year, those that are only true before midnight, and those about the cold. */
const PARTY = new Set(['r1', 'd1', 'd4', 'c1', 'a1', 'a4']), BEFORE = new Set(['r4', 'c4', 'a4']), COLD = new Set(['r2', 'c2']);
const REGULARS: Who[] = [
  { body: 14, from: [6, 2], quick: 1.15, lines: ['r1', 'r3', 'r4', 'r5', 'r8', 'r2', 'r6', 'r9', 'r7'] },
  { body: 2, from: [-6, -8], quick: 1.05, lines: ['d1', 'd2', 'd3', 'd6', 'd5', 'd9', 'd4', 'd7', 'd0', 'd8'] },
  { body: 18, from: [15, -12], quick: 0.95, lines: ['c1', 'c3', 'c4', 'c9', 'c2', 'c7', 'c5', 'c8', 'c6'] },
  { body: 3, from: [-14, -16], quick: 1.25, lines: ['a1', 'a2', 'a4', 'a3', 'a8', 'a5', 'a0', 'a6', 'a9', 'a7'] },
];
/** How near they notice you, how near they come, how long they leave you be between two of them, and before the same one comes again. */
const SEES = 11, CLOSE = 1.7, PEACE = 14, AGAIN = 75;

/** Which lines are true at this moment, the greeting for the new year first. */
export const fitting = (lines: string[], now: number, winter: boolean) => {
  const party = near(now), before = party && new Date(now).getMonth() === 11 && new Date(now).getDate() === 31;
  return lines.filter(line => (party || !PARTY.has(line)) && (before || !BEFORE.has(line)) && (winter || !COLD.has(line)));
};
/** How long a line is up for whoever reads it, and is said. */
export const spoken = (line: string) => Math.max(3, 1.5 + WORDS[line].length * 0.078);

export function folk(people: People, corners: Corner[], winter: boolean, dice = Math.random) {
  let time = 0, peace = 5, guest: One | null = null, last: { x: number; z: number } | null = null;
  /** Somewhere else to go: a little way on, or back towards you when they have strayed. */
  const stroll = (x: number, z: number): [number, number] => {
    if (last && Math.hypot(last.x - x, last.z - z) > 13) { x += (last.x - x) * 0.6; z += (last.z - z) * 0.6; }
    for (let i = 0; i < 8; i++) {
      const a = dice() * Math.PI * 2, far = 4 + dice() * 7, to = settle(x + Math.sin(a) * far, z + Math.cos(a) * far, corners);
      if (Math.hypot(to[0] - x, to[1] - z) > 3 && out(...to) < 0.8) return to;
    }
    return settle(2 + dice() * 4, -8 - dice() * 4, corners);
  };
  const all = REGULARS.map((who, i) => ({ ...who, n: FOLK + i, at: settle(...who.from, corners), to: settle(...who.from, corners), face: 0, wait: 1 + i * 2, met: -1e3, next: 0, line: '', until: 0, begun: 0, hands: 0, stuck: 0, speed: 0, was: settle(...who.from, corners) }));
  type One = typeof all[number];
  /** One step towards a place, round whatever stands in between. */
  const go = (one: One, x: number, z: number, dt: number) => {
    const dx = x - one.at[0], dz = z - one.at[1], away = Math.hypot(dx, dz); if (away < 0.06) return true;
    one.speed = Math.min(one.quick, one.speed + 2.6 * dt, away / 0.2 + 0.1); const pace = Math.min(away, one.speed * dt); let [nx, nz] = [one.at[0] + dx / away * pace, one.at[1] + dz / away * pace];
    for (const { x: sx, z: sz, room } of SOLID) {
      const rx = nx - sx, rz = nz - sz, off = Math.hypot(rx, rz); if (off >= room + 0.35 || !off) continue;
      // They go past on the side they are already on.
      const side = rx * dz - rz * dx > 0 ? -1 : 1; nx += -rz / off * side * pace * -1; nz += rx / off * side * pace * -1;
    }
    // Going round something is no faster than going straight on.
    const long = Math.hypot(nx - one.at[0], nz - one.at[1]); if (long > pace) { nx = one.at[0] + (nx - one.at[0]) / long * pace; nz = one.at[1] + (nz - one.at[1]) / long * pace; }
    const [sx, sz] = settle(nx, nz, corners), done = Math.hypot(sx - one.at[0], sz - one.at[1]);
    one.stuck = done < pace * 0.3 ? one.stuck + dt : 0; if (done > 1e-4) one.face = Math.atan2(sx - one.at[0], sz - one.at[1]); one.at = [sx, sz]; return one.stuck > 1.2;
  };
  return {
    /** you: where you stand, or nothing while you host, sit in the crowd of a giant or are not in yet. now: the time of day in milliseconds. */
    step(dt: number, now: number, you: { x: number; z: number; still: boolean } | null, play?: Play) {
      dt = Math.min(dt, 0.1); time += dt; peace -= dt; last = you;
      if (guest && (!you || Math.hypot(you.x - guest.at[0], you.z - guest.at[1]) > SEES + 3)) { guest.line = ''; guest.wait = 1; guest.to = guest.at; guest = null; peace = 6; }
      if (!guest && you && peace <= 0) {
        const free = all.filter(one => time - one.met > AGAIN || one.met < 0), close = free.map(one => ({ one, away: Math.hypot(one.at[0] - you.x, one.at[1] - you.z) })).filter(({ away }) => away > CLOSE - 0.1).sort((a, b) => a.away - b.away)[0];
        // Nobody strikes up a conversation while brushing past. Somebody who stands still is easier to walk up to.
        if (close && close.away < (you.still ? SEES + 5 : SEES)) { guest = close.one; guest.line = ''; guest.begun = time; }
      }
      for (const one of all) {
        if (!people.people.has(one.n)) people.add(one.n, [one.body >> 4, one.body & 15], [...one.at, one.face, 0]);
        if (one === guest && you) {
          const dx = you.x - one.at[0], dz = you.z - one.at[1], away = Math.hypot(dx, dz) || 0.01;
          if (one.line) {
            one.face = Math.atan2(dx, dz);
            // Their hands wait until their feet have stopped. The first time they wave.
            if (one.hands && time > one.hands) { one.hands = 0; const deed = DEEDS[one.line] ?? (one.next === 1 ? 1 : 0); if (deed) people.emote(one.n, deed); else people.talk(one.n, WORDS[one.line].length); }
            if (time > one.until) { one.line = ''; one.met = time; one.to = stroll(...one.at); one.wait = 0.4; guest = null; peace = PEACE; }
          } else if (away <= CLOSE + 0.15) {
            one.face = Math.atan2(dx, dz); const lines = fitting(one.lines, now, winter), line = lines[one.next++ % lines.length];
            one.line = line; one.until = time + spoken(line); one.hands = time + 0.6;
            play?.(line, one.at[0], 1.6, one.at[1], -0.35);
          } else if (go(one, you.x - dx / away * CLOSE, you.z - dz / away * CLOSE, dt) || time - one.begun > 22) { one.met = time; one.wait = 0; one.to = stroll(...one.at); guest = null; peace = 5; }
        } else if (one.wait > 0) { one.wait -= dt; if (one.wait <= 0) one.to = stroll(...one.at); }
        else if (go(one, ...one.to, dt)) { one.stuck = 0; one.wait = 4 + dice() * 9; }
        if (one.was === one.at) one.speed = 0; one.was = one.at;
        people.move(one.n, [...one.at, one.face, 0], true);
      }
    },
    /** The line somebody is saying, for the bubble over their head. */
    says(n: number) { const one = all[n - FOLK]; return one?.line ? WORDS[one.line] : ''; },
    /** Whether a number is one of them. */
    is: (n: number) => n >= FOLK && n < FOLK + all.length,
  };
}

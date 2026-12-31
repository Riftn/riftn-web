/** Draws the lit sign of every game in the Arcade: node make.mjs <folder> */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { along, box, cut, curve, disc, grow, join, letters, line, map, meet, mid, move, rect, scale, Sign, slant, star, tube, turn, word } from './kit.mjs';

const crown = (x, y, w, h) => join([[[x - w / 2, y], [x - w / 2 - w * 0.06, y - h * 0.72], [x - w * 0.22, y - h * 0.38], [x, y - h], [x + w * 0.22, y - h * 0.38], [x + w / 2 + w * 0.06, y - h * 0.72], [x + w / 2, y]]], disc(x, y - h, w * 0.07), disc(x - w * 0.56, y - h * 0.74, w * 0.06), disc(x + w * 0.56, y - h * 0.74, w * 0.06));

/** An outline from a drawing, as rings: M, L and C with full coordinates. */
const outline = (d) => {
  const rings = [];
  for (const [, kind, words] of d.matchAll(/([MLCZ])([^A-Z]*)/g)) {
    const n = words.match(/-?[\d.]+/g)?.map(Number) ?? [], ring = rings.at(-1);
    if (kind === 'M') rings.push([[n[0], n[1]]]);
    else if (kind === 'L') for (let i = 0; i < n.length; i += 2) ring.push([n[i], n[i + 1]]);
    else if (kind === 'C') for (let i = 0; i < n.length; i += 6) ring.push([n[i + 4], n[i + 5]]);
  }
  return join(rings);
};

/** A webp with only its picture in it, none of the extra data a file carries along. */
function bare(file) {
  const kept = [];
  for (let at = 12; at < file.length;) {
    const end = at + 8 + file.readUInt32LE(at + 4), next = end + (end & 1);
    if (['VP8X', 'ALPH', 'VP8 ', 'VP8L'].includes(file.toString('latin1', at, at + 4))) kept.push(file.subarray(at, next));
    at = next;
  }
  const head = Buffer.from(file.subarray(0, 12)), body = Buffer.concat(kept);
  head.writeUInt32LE(body.length + 4, 4);
  return Buffer.concat([head, body]);
}

const SIGNS = {
  /** The maker's own lettering and crowned shield. */
  'tide-crown'() {
    const s = new Sign(), name = mid(word('cinzel', 'TIDE CROWN', 104, { track: 5 })), b = box(name);
    const shield = [curve([-44, -222], [[-20, -216], [-12, -222], [0, -234]], [[12, -222], [20, -216], [44, -222]], [[46, -170], [34, -140], [0, -120]], [[-34, -140], [-46, -170], [-44, -222]])];
    const wave = (y, reach) => { const pts = []; for (let x = -reach; x <= reach; x += 6) pts.push([x, y + Math.sin(x / 22) * 6]); return pts; };
    const rays = [-1, 1].flatMap((way) => [line([[way * 70, -150], [way * (b.w / 2 - 30), -150]], 4), line([[way * 70, -164], [way * (b.w / 2 - 110), -164]], 3)].flat());
    s.metal(join(grow(name, 13), grow(shield, 9), grow(rays, 5), rect(b.l, -20, b.w, 40)), { top: '#0f3a40', foot: '#07181e' });
    s.lit(rays, { top: '#ffd883' });
    s.metal(shield, { z: 12, deep: 6, top: '#0d5a60', foot: '#06323a' }).lit(tube(shield, 5), { z: 16, top: '#ffe09a', foot: '#e9a33c' }).lit(crown(0, -158, 46, 42), { z: 18, top: '#fff0c0', foot: '#ffb53d' });
    s.lit(name, { top: '#fff3cd', foot: '#f7a92f', deep: 14 });
    s.lit(line(wave(20, b.w / 2 - 6), 5), { z: 12, top: '#4ff3e4', stir: 3 });
    return s;
  },
  /** Brush letters cut by a blade, two tubes round them. */
  'street-slayer'() {
    const s = new Sign(), a = slant(mid(word('bangers', 'STREET', 92, { track: 5 }), -70), 0.14), b = slant(mid(word('bangers', 'SLAYER', 112, { track: 6 }), 46), 0.14);
    const street = move(a, 0, -120), blade = [[-318, -52], [226, -146], [372, -190], [282, -134], [-312, -36]], grip = line([[-396, -29], [-330, -40]], 14), guard = line([[-334, -64], [-322, -20]], 9), whole = join(street, b);
    // The blade goes in behind the letters and comes out the other side.
    s.metal(grow(join(whole, [blade], grip, guard), 12), { top: '#2a0f33', foot: '#120818' });
    s.lit([blade], { z: 12, deep: 5, top: '#ffffff', foot: '#a9d8ff' }).metal(grip, { z: 12, deep: 9, top: '#e8285f', foot: '#8c1038' }).lit(guard, { z: 12, deep: 12, top: '#ffd34a' });
    s.metal(grow(whole, 6), { z: 15, deep: 5, top: '#2a0f33', foot: '#120818' });
    s.lit(street, { z: 20, top: '#c4fdff', foot: '#17c6ff', stir: 1, beat: 0.2 }).lit(b, { z: 20, top: '#ffb0ea', foot: '#ff1f8f' });
    return s;
  },
  /** The word split along a fault, with the game's four crystals. */
  faultline() {
    const s = new Sign(), name = grow(mid(word('audiowide', 'FAULTLINE', 100, { track: 10 })), 3.2), b = box(name);
    const crack = [[b.l - 40, -34], [b.l + 90, -62], [b.l + 150, -38], [b.l + 270, -70], [b.l + 340, -40], [b.l + 470, -66], [b.l + 560, -36], [b.l + 690, -64], [b.r + 40, -46]];
    const over = [[...crack, [b.r + 40, -300], [b.l - 40, -300]]], gap = line(crack, 7, { square: true });
    const high = move(cut(meet(name, over), gap), 12, -5), low = cut(name, over, gap);
    s.metal(grow(join(high, low, move(gap, 6, -2)), 12), { top: '#13303a', foot: '#0a161d' });
    s.lit(meet(line(crack, 4), rect(b.l - 6, -200, b.w + 22, 260)), { z: 9, deep: 5, top: '#fff2c4', stir: 1, beat: 0.6 });
    s.lit(high, { top: '#d5fff2', foot: '#54f0c6', deep: 13 }).lit(low, { top: '#7cc4ff', foot: '#b07bff', deep: 13 });
    [['#7af2cc', 'd'], ['#ffab66', 'o'], ['#e08bf0', 's'], ['#86b7ff', 't']].forEach(([colour, kind], i) => {
      const x = -108 + i * 72, y = -162 + (i % 2 ? -6 : 4), tile = rect(x - 27, y - 27, 54, 54, 10);
      const inside = kind === 'd' ? [[[x, y - 15], [x + 15, y], [x, y + 15], [x - 15, y]]] : kind === 'o' ? disc(x, y, 12) : kind === 's' ? rect(x - 11, y - 11, 22, 22) : [[[x, y - 13], [x + 15, y + 12], [x - 15, y + 12]]];
      s.metal(join(grow(tile, 6), rect(x - 4, y, 8, 60)), { z: 0 }).lit(cut(tile, inside), { z: 12, top: colour, deep: 12, stir: 3, beat: i / 4 });
    });
    return s;
  },
  /** White and amber stencil, the O a sight. */
  'claude-of-duty'() {
    const s = new Sign(), all = letters('black-ops-one', 'RIFTOFF', 128, { track: 8 }), shift = -box(all.flat()).x, name = all.map((one) => move(one, shift, 0));
    const o = box(name[4]), r = 70, sight = join(cut(disc(o.x, -64, r), disc(o.x, -64, r - 13)), ...[0, 90, 180, 270].map((a) => turn(rect(o.x - 5, -64 - r - 14, 10, 40), a, o.x, -64)), disc(o.x, -64, 7));
    const rift = name.slice(0, 4).flat(), off = name.slice(5).flat(), b = box(name.flat());
    const bars = [rect(b.l, 14, b.w * 0.56, 8), rect(b.l + b.w * 0.56 + 10, 14, b.w * 0.44 - 10, 8)];
    s.metal(join(grow(join(rift, off, disc(o.x, -64, r)), 13, true), rect(b.l - 13, -20, b.w + 26, 50)), { top: '#2b2a26', foot: '#131210' });
    s.lit(rift, { top: '#ffffff', foot: '#d9e2ea', deep: 14 }).lit(off, { top: '#ffe07a', foot: '#ff9d14', deep: 14 }).lit(sight, { top: '#ffd85c', foot: '#ff8a0f', deep: 18, stir: 3 });
    s.lit(bars[0], { top: '#ffffff' }).lit(bars[1], { top: '#ffb21e' });
    return s;
  },
  /** The crown inside the eclipse, as on the maker's card. */
  'kings-gambit'() {
    const s = new Sign(), name = mid(word('cinzel-decorative', 'Crownfall', 104, { track: 2 })), b = box(name), y = -176, ring = cut(disc(0, y, 62), disc(0, y, 52));
    const rays = Array.from({ length: 16 }, (_, i) => turn([[[-3.6, y - 70], [0, y - (i % 2 ? 84 : 98)], [3.6, y - 70]]], i * 22.5, 0, y)).flat();
    const wings = [-1, 1].flatMap((way) => [[way * 104, 0], [way * 160, 20], [way * 216, 44]].map(([x, drop]) => { const base = -112, top = -222 + drop * 1.6; return [[x - 9, base], [x, top], [x + 9, base]]; }));
    s.metal(join(grow(name, 12), disc(0, y, 68), disc(0, -84, 244, 52), grow(wings, 5, true)), { top: '#241a3a', foot: '#0d0a1c' });
    s.lit(wings, { top: '#ffd9a0', foot: '#7a4bff' });
    s.lit(rays, { z: 6, deep: 5, top: '#ffb25a', stir: 3 }).lit(ring, { top: '#fff0cf', foot: '#ff9333', deep: 14 }).lit(crown(0, y + 25, 58, 48), { z: 14, top: '#ffe3ae', foot: '#ff9a3c' });
    s.lit(name, { top: '#fff4dc', foot: '#ffa64a', deep: 14 });
    return s;
  },
  /** The game's own logo as it is, bent plate, bullet holes and all. The outline is traced from the same file. */
  async smashed() {
    const answer = await fetch('https://smashed-game.pages.dev/art/logo.webp');
    if (!answer.ok) throw new Error(`The Smashed logo answered ${answer.status}`);
    const logo = `data:image/webp;base64,${bare(Buffer.from(await answer.arrayBuffer())).toString('base64')}`;
    const plate = scale(outline('M1199 11L1197 6L1191 2L1182 0L1174 0L1124 10L1086 16L1080 18L1075 18L1038 25L1032 25L1025 27L998 30L997 31L956 35L955 36L946 36L945 37L934 37L933 38L875 39L874 40L850 40L849 39L802 40L795 38L787 38L786 37L771 36L755 33L746 33L745 32L665 32L664 31L662 32L661 31L660 32L626 32L625 33L579 33L578 32L493 30L492 29L472 29L471 28L455 28L454 27L394 25L393 24L370 24L369 23L342 23L341 22L239 20L238 19L197 19L196 18L35 16L28 18L23 21L18 26L14 35L12 207L11 208L11 220L10 221L9 236L0 284L1 288L6 296L13 300L21 302L137 300L138 299L843 299L844 298L920 298L921 299L943 299L944 298L957 298L958 299L959 298L964 299L965 298L970 298L971 299L972 298L1011 298L1016 299L1018 298L1019 299L1020 298L1098 298L1107 293L1111 288L1113 283L1112 256L1111 255L1112 212L1113 211L1113 204L1114 203L1114 197L1118 176L1126 149L1137 122L1148 99L1175 53L1195 24L1198 18ZM452 241L455 241L462 247L460 252L461 254L458 257L449 257L445 250L445 247L448 244L450 244ZM933 217L942 223L941 233L940 234L938 233L934 234L929 229L927 225L927 222ZM205 62L210 66L212 66L214 69L212 77L208 80L207 79L200 79L198 77L198 74L196 70L197 67ZM613 62L618 58L623 58L627 60L629 63L627 68L618 68Z'), 0.8), s = new Sign();
    s.metal(join(grow(plate, 3.5), rect(330, 200, 240, 40)), { top: '#1b1d21', foot: '#0c0d0f' });
    s.lit(plate, { z: 10, deep: 8, top: '#fffdf2', foot: '#dfe3e6', lamp: 0.8 });
    return s.picture(logo, 0, 0, 960, 242.4);
  },
  /** The game's own logo on a hot steel plate, in the light of its cover. */
  'last-chad-standing'() {
    const logo = `data:image/webp;base64,${readFileSync(new URL('./last-chad-standing-logo.webp', import.meta.url)).toString('base64')}`;
    const plate = scale(outline('M74 0L1364 0L1400 36L1336 276L36 276L0 240Z'), 0.7), s = new Sign();
    s.metal(join(grow(plate, 3.5), rect(340, 160, 300, 30)), { top: '#26282e', foot: '#0c0d10' });
    s.lit(plate, { z: 10, deep: 10, top: '#ff6a2a', foot: '#d3161c' });
    return s.picture(logo, 0, 0, 980, 193.2);
  },
  /** Snow on the letters, a lit tree, and the mother's red and white scarf along the foot. */
  'home-for-christmas'() {
    const s = new Sign(), low = mid(word('mountains-of-christmas', 'Christmas', 128, { track: 7 }), 70), b = box(low), high = move(mid(word('mountains-of-christmas', 'Home for', 76, { track: 6 }), 70), 0, -158);
    const x = b.l - 92, tree = join([[[x, -246], [x + 46, -170], [x + 22, -170], [x + 64, -104], [x + 30, -104], [x + 78, -30], [x - 78, -30], [x - 30, -104], [x - 64, -104], [x - 22, -170], [x - 46, -170]]]), trunk = rect(x - 11, -32, 22, 34);
    const scarf = rect(b.l - 6, 20, b.w + 12, 18, 8), stripes = Array.from({ length: Math.ceil(b.w / 44) }, (_, i) => [[b.l + i * 44, 14], [b.l + i * 44 + 22, 14], [b.l + i * 44 + 14, 44], [b.l + i * 44 - 8, 44]]);
    s.metal(join(grow(low, 14), grow(high, 13), grow(tree, 9), grow(trunk, 7), grow(scarf, 7), rect(x, -6, b.l - x + 20, 26), rect(-20, -166, 180, 40)), { top: '#1b2f57', foot: '#0a1430' });
    s.lit(tree, { top: '#5dffa0', foot: '#0f9a55', deep: 11 }).lit(trunk, { top: '#c98a4a', lamp: 0.6 }).lit(star(x, -252, 25, 11), { z: 16, deep: 12, top: '#fff6c8', foot: '#ffc23d', stir: 3 });
    s.lamps([[x - 6, -186], [x + 14, -146], [x - 24, -122], [x + 4, -100], [x + 36, -62], [x - 14, -66], [x - 48, -46], [x + 8, -44]], { z: 21, size: 6, colour: '#ffd34a' });
    s.lit(scarf, { top: '#ffffff', foot: '#dfe9ff', deep: 12 }).lit(meet(scarf, stripes), { z: 14, deep: 12, top: '#ff4256', foot: '#d0101f' });
    s.lit(high, { top: '#fff3cd', foot: '#ffbe4a', deep: 13 }).lit(low, { top: '#ffffff', foot: '#8fd0ff', deep: 15 });
    return s;
  },
  /** The lettering of the cover, laid on a plate of its own outline. */
  barca() {
    const logo = `data:image/webp;base64,${readFileSync(new URL('./barca-logo.webp', import.meta.url)).toString('base64')}`;
    const plate = scale(outline('M11 27L8 57L14 80L21 92L50 119L57 132L58 239L39 247L29 255L18 268L11 282L3 309L3 352L11 380L28 408L47 426L78 444L97 451L106 451L110 446L108 429L116 417L162 394L191 373L198 385L287 384L291 374L292 359L279 343L277 329L285 294L290 292L315 292L319 298L322 318L321 335L317 344L304 359L307 380L311 385L482 385L486 379L488 358L475 344L468 328L468 265L489 340L499 361L520 385L537 395L551 399L578 399L602 390L614 377L634 384L653 384L665 381L677 374L683 385L773 384L781 361L779 356L765 342L760 330L762 300L766 292L794 292L800 306L812 362L823 391L844 417L855 425L878 436L885 443L887 448L886 467L891 472L903 470L916 461L933 442L947 417L955 392L957 375L956 345L949 321L935 303L921 296L903 297L895 302L889 311L887 310L823 119L824 112L830 104L831 83L811 70L794 54L788 54L770 70L752 80L749 85L745 104L752 112L755 123L718 273L715 273L711 253L701 250L696 254L687 282L679 292L667 298L658 298L649 294L640 284L630 261L624 220L625 186L629 166L640 142L652 133L662 132L672 135L682 145L695 173L706 174L709 172L713 161L718 112L727 70L727 60L722 54L715 54L699 65L688 65L667 60L651 60L621 68L606 77L590 91L576 109L563 133L558 108L550 91L534 75L516 66L493 62L383 62L379 64L374 81L374 91L394 113L398 128L398 301L396 302L346 122L346 114L354 103L352 86L347 79L331 70L316 55L311 53L306 55L296 66L273 80L269 86L268 106L277 116L278 125L246 239L233 204L227 195L205 176L221 157L230 130L230 111L226 94L217 78L206 67L192 59L171 53L94 50L60 43L45 31L41 8L35 2L29 2L21 9ZM62 313L67 324L76 333L75 335L68 333L61 325ZM139 215L148 219L157 229L161 250L154 278L147 291L134 306L132 292L133 216ZM545 200L547 201L547 262L535 236L526 223ZM469 118L481 125L488 142L488 153L484 168L478 178L470 185L467 184L467 120ZM139 106L151 114L154 126L148 141L134 152L133 108Z'), 0.625), s = new Sign();
    s.metal(grow(plate, 7), { top: '#3a1a22', foot: '#160a12' });
    s.lit(plate, { z: 10, deep: 10, top: '#ffd34a', foot: '#e8283c', lamp: 0.8 });
    return s.picture(logo, 0, 0, 600, 296.9);
  },
  /** Leaves, and a path that winds through the word. */
  'jungle-trail'() {
    const s = new Sign(), one = mid(word('luckiest-guy', 'JUNGLE', 112, { track: 4 }), -246), two = mid(word('luckiest-guy', 'TRAIL', 112, { track: 4 }), 284);
    const lift = (rings) => map(rings, (x, y) => [x, y - 26 * Math.cos(x / 480 * Math.PI / 2)]), name = lift(join(one, two)), b = box(name);
    const leaf = (x, y, long, angle) => { const shape = [curve([0, 0], [[long * 0.18, -long * 0.42], [long * 0.7, -long * 0.4], [long, 0]], [[long * 0.7, long * 0.4], [long * 0.18, long * 0.42], [0, 0]])]; const slits = [0.3, 0.48, 0.66].flatMap((t) => [-1, 1].flatMap((way) => line([[long * t, way * 3], [long * (t - 0.1), way * long * 0.4]], 4.5))); const vein = line([[0, 0], [long * 0.86, 0]], 3.4); return move(turn(cut(shape, slits, vein), angle), x, y); };
    const left = [leaf(b.l + 24, -66, 118, 214), leaf(b.l + 20, -44, 104, 172), leaf(b.l + 40, -80, 104, 254)], right = [leaf(b.r - 24, -66, 118, -34), leaf(b.r - 20, -44, 104, 8), leaf(b.r - 40, -80, 104, -74)];
    const path = curve([b.l + 40, 24], [[-300, -6], [-180, 44], [-40, 20]], [[100, -4], [240, 44], [b.r - 40, 14]]);
    s.metal(join(grow(join(...left, ...right), 8), grow(name, 13), line(path, 26)), { top: '#143a20', foot: '#0a1a10' });
    [...left, ...right].forEach((one, i) => s.lit(one, { z: 10 + i % 3 * 3, deep: 6, top: ['#5dff8f', '#1fd968', '#a8f04f'][i % 3], foot: ['#12a34c', '#0c8f55', '#3fb52a'][i % 3] }));
    s.lit(name, { top: '#fbffd2', foot: '#8be04a', deep: 15 }).lamps(along(path, 23, false), { colour: '#ffd98a', size: 4, of: 4 });
    return s;
  },
  /** The name between the four suits, in theatre letters with running lamps. */
  poker() {
    const s = new Sign(), name = mid(word('limelight', 'POKER', 132, { track: 12 })), b = box(name), y = -196;
    const heart = (x, k) => [curve([x, y + 38 * k], [[-46 * k + x, y], [-40 * k + x, y - 42 * k], [x, y - 16 * k]], [[40 * k + x, y - 42 * k], [46 * k + x, y], [x, y + 38 * k]])];
    const foot = (x) => [[[x - 4, y + 4], [x + 4, y + 4], [x + 15, y + 38], [x - 15, y + 38]]];
    const spade = join(scale(heart(0, 1), 1, -1, 0, y).map((ring) => ring), foot(0)), club = join(disc(0, y - 17, 17), disc(-18, y + 9, 17), disc(18, y + 9, 17), disc(0, y + 4, 12), foot(0));
    const suits = [[spade, -168, '#e8f4ff', '#8fb8e8'], [heart(0, 1), -56, '#ff8a86', '#f0202c'], [club, 56, '#e8f4ff', '#8fb8e8'], [[[[0, y - 38], [29, y], [0, y + 38], [-29, y]]], 168, '#ff8a86', '#f0202c']];
    const rail = rect(b.l - 64, -154, b.w + 128, 184, 84);
    s.metal(join(grow(rail, 9), ...suits.map(([shape, x]) => grow(move(shape, x, 0), 8)), rect(-190, -160, 380, 30)), { top: '#3a241a', foot: '#170d09' });
    s.lit(rail, { z: 10, deep: 6, top: '#1f7a5c', foot: '#0c3c2e', lamp: 0.55 });
    suits.forEach(([shape, x, top, low], i) => s.lit(move(shape, x, 0), { top, foot: low, deep: 14, stir: 3, beat: i / 4 }));
    s.lit(name, { z: 16, top: '#fffaf0', foot: '#ffd27a', deep: 15 }).lamps(along(grow(rail, -8)[0], 27), { colour: '#ffe2a0', size: 4, z: 16 });
    return s;
  },
  /** Four tiles off the rack, and the 101 in a tube. */
  okey() {
    const s = new Sign(), colours = ['#ff2e3f', '#20242e', '#ffab00', '#1f7bff'], lit = ['#ff5a66', '#4c5468', '#ffc23d', '#4c9bff'];
    [...'OKEY'].forEach((one, i) => {
      const x = -342 + i * 118, tilt = [-5, 3, -2, 5][i], at = (rings) => turn(rings, tilt, x, -80), tile = at(rect(x - 52, -156, 104, 148, 14)), glyph = at(mid(word('lilita-one', one, 78, { y: -52 }), x));
      s.metal(grow(tile, 6), { top: '#0f4a30', foot: '#06281a' }).lit(cut(tile, grow(glyph, 1.4)), { deep: 16, top: '#fffaf0', foot: '#ecdcc0', lamp: 0.86 }).lit(glyph, { z: 22, deep: 8, top: colours[i] === '#20242e' ? '#2c3344' : colours[i], lamp: colours[i] === '#20242e' ? 0.3 : 1 });
      s.lit(at(disc(x, -30, 8)), { z: 22, deep: 8, top: lit[i], lamp: 1 });
    });
    const num = move(mid(word('lilita-one', '101', 138, { track: 12 }), 266), 0, -12);
    s.metal(join(grow(num, 16), rect(-410, 0, 820, 20, 8)), { top: '#0f4a30', foot: '#06281a' }).lit(tube(num, 8), { top: '#8dffc0', foot: '#1bff86', deep: 7, z: 14 }).lit(grow(num, -14), { z: 12, deep: 4, top: '#0c8f55', lamp: 0.5 });
    s.lamps(along([[-394, 10], [394, 10]], 26, false), { colour: '#ffe2a0' });
    return s;
  },
  /** The game's own mark and name, side by side so both read on a wide machine, on dark steel with a green edge. */
  trenchstar() {
    const logo = `data:image/webp;base64,${readFileSync(new URL('./chartopia-logo.webp', import.meta.url)).toString('base64')}`;
    const plate = scale(outline('M40 0L1326 0L1400 74L1400 240L1360 280L74 280L0 206L0 40Z'), 0.7), s = new Sign();
    s.metal(join(grow(plate, 3.5), rect(340, 160, 300, 30)), { top: '#26302e', foot: '#0a1110' });
    s.lit(plate, { z: 10, deep: 10, top: '#3cf0b0', foot: '#0c8a60' });
    return s.picture(logo, 0, 0, 980, 196);
  },
  /** Straight off the machine: pixels, a die and the checkers. */
  chestard() {
    const s = new Sign(), name = mid(word('press-start-2p', 'CHESTARD', 78, { track: -1 }), 0), b = box(name);
    const frame = rect(b.l - 26, -112, b.w + 52, 144), die = rect(-40, -214, 80, 80, 6), pips = [[-20, -194], [20, -194], [0, -174], [-20, -154], [20, -154]].flatMap(([x, y]) => disc(x, y, 8));
    const checkers = [[-210, 0], [-150, 0], [-90, 0], [90, 0], [150, 0], [210, 0], [-180, 1], [120, 1]].map(([x, row]) => disc(x, -140 - row * 48, 23));
    s.metal(join(grow(frame, 8), grow(die, 8), grow(checkers.flat(), 6), rect(-236, -136, 472, 20)), { top: '#101820', foot: '#07090e' });
    s.lit(tube(frame, 6), { top: '#4ff6ee', deep: 6 }).lit(name, { top: '#e9ffff', foot: '#38f0ea', deep: 14 });
    checkers.forEach((one, i) => { const { x, y } = box(one); s.lit(one, { top: '#ff8bf5', foot: '#e632dd', deep: 10, stir: 2, beat: i / 8 }).lit(disc(x - 7, y - 7, 5), { z: 21, deep: 2, top: '#ffffff' }); });
    s.lit(cut(die, pips), { top: '#ff7cf3', foot: '#f23be6', deep: 18 });
    return s;
  },
  /** An eye whose iris is the globe. */
  'gods-eye'() {
    const s = new Sign(), name = mid(word('syncopate', "GOD'S EYE", 82, { track: 8 })), b = box(name), y = -160;
    const eye = [curve([-176, y], [[-96, y - 74], [96, y - 74], [176, y]], [[96, y + 74], [-96, y + 74], [-176, y]])], globe = disc(0, y, 48);
    const lines = meet(join(tube(disc(0, y, 24, 48, 36), 3), line([[0, y - 50], [0, y + 50]], 3), line([[-50, y], [50, y]], 3), line([[-46, y - 24], [46, y - 24]], 3), line([[-46, y + 24], [46, y + 24]], 3)), globe);
    const lashes = [-3, -2, -1, 0, 1, 2, 3].flatMap((i) => line([[i * 36, y - 62 + Math.abs(i) * 6.5], [i * 43, y - 80 + Math.abs(i) * 8]], 5));
    s.metal(join(grow(eye, 10), grow(lashes, 6), grow(name, 12), rect(-150, -110, 300, 40)), { top: '#0c2740', foot: '#060f1c' });
    s.lit(lashes, { top: '#9ae2ff', stir: 2 }).lit(tube(eye, 7), { top: '#d8f6ff', foot: '#38b6ff', deep: 10 }).metal(globe, { z: 12, deep: 6, top: '#0a4a8a', foot: '#08264f' }).lit(tube(globe, 5), { z: 17, deep: 6, top: '#8fe6ff' }).lit(lines, { z: 18, deep: 3, top: '#53d6ff' }).lit(disc(0, y, 11), { z: 20, deep: 6, top: '#ffffff', stir: 3 });
    s.lit(name, { top: '#ffffff', foot: '#59c6ff', deep: 14 });
    void b;
    return s;
  },
  /** The clock tower over a theatre front with running lamps. */
  square() {
    const s = new Sign(), name = mid(word('limelight', 'Town Hall Square', 74, { track: 3 })), b = box(name), front = rect(b.l - 40, -100, b.w + 80, 128, 24), y = -160;
    const tower = join(rect(-46, -196, 92, 110), [[[-56, -196], [0, -262], [56, -196]]], line([[0, -262], [0, -280]], 5)), clock = disc(0, y, 31), hands = join(line([[0, y], [0, y - 21]], 5), line([[0, y], [14, y + 8]], 5));
    const roof = [-1, 1].flatMap((way) => [[[way * 46, -100], [way * 46, -138], [way * 250, -100]]]);
    s.metal(join(grow(front, 8), grow(tower, 7), grow(roof, 6)), { top: '#3a1c2a', foot: '#170b14' });
    s.lit(join(tube(join(tower), 5)), { top: '#ffcf87', foot: '#ff8f4a' }).lit(tube(roof, 5), { top: '#ff9a5a' }).lit(cut(clock, hands), { z: 14, deep: 12, top: '#fff6dc', foot: '#ffdf9a' });
    s.lit(name, { top: '#fff6df', foot: '#ffb950', deep: 14 }).lamps(along(grow(front, -7).sort((a, c) => c.length - a.length)[0], 24), { colour: '#ffdc90', size: 4 });
    return s;
  },
  /** Riftn's lettering and the HQ plate from the office door, cut from the real logo. */
  hq() {
    const s = new Sign(), at = (rings) => move(rings, -520, -248);
    const name = at(outline(readFileSync(new URL('../../public/hq/logo-door-plate.svg', import.meta.url), 'utf8').match(/<path fill="#fff" d="([^"]+)"/)[1]));
    const plate = at(rect(694, 46, 346, 202, 28)), h = at(join(rect(734, 82, 24, 130, 4), rect(822, 82, 24, 130, 4), rect(750, 135, 80, 24)));
    const tail = [[[934, 156], [958, 156], [968, 163], [1005, 212], [981, 212], [968, 204]]], q = at(join(cut(rect(870, 82, 122, 130, 40), rect(894, 106, 74, 82, 20), grow(tail, 9)), tail));
    s.metal(join(grow(plate, 9), grow(name, 9), rect(-470, -30, 700, 34, 8)), { top: '#1b2140', foot: '#0a0d1d' });
    s.lit(name, { deep: 12, top: '#ffffff', foot: '#cfe6ff' });
    s.lit(cut(plate, h, q), { deep: 12, top: '#9ff3ff', foot: '#8a6bff', stir: 3 });
    return s;
  },
  /** A gold coin, and the pick that mines it. */
  sillycoin() {
    const s = new Sign(), name = mid(word('lilita-one', 'SillyCoin', 116, { track: 3 }), 96), b = box(name), x = b.l - 96, y = -70, coin = disc(x, y, 78), letter = mid(word('lilita-one', 'S', 82, { y: -29 }), x);
    const pick = turn(join([curve([x - 74, y - 72], [[x - 30, y - 118], [x + 30, y - 118], [x + 74, y - 72]], [[x + 30, y - 98], [x - 30, y - 98], [x - 74, y - 72]])]), 32, x, y), handle = turn(rect(x - 5, y - 106, 10, 60), 32, x, y);
    s.metal(join(grow(name, 13), grow(coin, 9), grow(pick, 6)), { top: '#3c2408', foot: '#1a0f04' }).lit(handle, { z: 8, top: '#c98a4a', lamp: 0.6 }).lit(pick, { z: 14, top: '#eef5ff', foot: '#9fb7d2' });
    s.lit(tube(grow(coin, -5), 8), { top: '#fff0a8', foot: '#ffb21a', deep: 16, stir: 3 }).lit(cut(grow(coin, -14), letter), { top: '#ffd24a', foot: '#f08a10', deep: 11, lamp: 0.8 }).lit(letter, { z: 20, deep: 8, top: '#fffbe0' });
    s.lit(name, { top: '#fff6c2', foot: '#ffb01c', deep: 15 });
    return s;
  },
  /** The sandwich, on air. */
  streamwich() {
    const s = new Sign(), name = mid(word('titan-one', 'StreamWich', 96, { track: 2 }), 92), x = box(name).l - 104, bun = [curve([x - 82, -82], [[x - 82, -166], [x + 82, -166], [x + 82, -82]])], play = [[[x - 14, -128], [x + 20, -109], [x - 14, -90]]];
    const wavy = []; for (let i = 0; i <= 20; i++) wavy.push([x - 86 + i * 8.6, -50 + (i % 2 ? 6 : -2)]);
    const layers = [[line([[x - 78, -70], [x + 78, -70]], 13), '#ff5a48', '#e0241c'], [line(wavy, 10), '#8cf05a', '#3fbf2a'], [line([[x - 78, -34], [x + 78, -34]], 12), '#ffcf3a', '#ffae14'], [rect(x - 82, -22, 164, 26, 12), '#ffcb80', '#e08a34']];
    s.metal(join(grow(join(name), 13), rect(x - 96, -160, 192, 176, 40)), { top: '#3a2210', foot: '#1a0e06' });
    s.lit(cut(bun, play), { top: '#ffd58a', foot: '#f0963a', deep: 16 }).lit(play, { z: 14, top: '#ffffff', stir: 3 });
    layers.forEach(([rings, top, foot]) => s.lit(rings, { top, foot, deep: 14 }));
    s.lit(name, { top: '#fff3d0', foot: '#ffae3a', deep: 15 });
    const live = disc(box(name).r - 6, -128, 13);
    s.metal(grow(live, 7)).lit(live, { top: '#ff3548', stir: 3 });
    return s;
  },
  /** Coins in every colour, all the way round. */
  playcoins() {
    const s = new Sign(), name = mid(word('rammetto-one', 'PlayCoins', 96)), b = box(name), big = [0, -166, 48];
    const coins = [[-150, -148, 32, '#a874ff', '#6a2be0', 4], [-74, -160, 26, '#4ff0d0', '#0fa88e', 6], [74, -160, 26, '#ff6a5a', '#d8242a', 5], [150, -148, 32, '#ffa24a', '#f0601a', 4]];
    s.metal(join(grow(name, 13), disc(...big.slice(0, 2), 57), ...coins.map(([x, y, r]) => disc(x, y, r + 8)), rect(b.l + 80, -130, b.w - 160, 40)), { top: '#251448', foot: '#110a24' });
    for (const [x, y, r, top, foot, n] of [[...big, '#ffe88a', '#ffab1c', 8], ...coins]) s.lit(cut(disc(x, y, r), star(x, y, r * 0.6, r * 0.28, n)), { top, foot, deep: 12, stir: 2, beat: ((x + 150) / 300) * 0.8 }).lit(star(x, y, r * 0.52, r * 0.22, n), { z: 14, deep: 5, top: '#ffffff' });
    s.lit(name, { top: '#ffffff', foot: '#ffcf4a', deep: 15 });
    return s;
  },
  /** An amber terminal with money in it. */
  splurge() {
    const s = new Sign(), name = mid(word('vt323', 'SPLURGE_', 118, { track: 6 }), 40), b = box(name), screen = rect(b.l - 130, -156, b.w + 168, 190, 26), sum = mid(word('vt323', '$', 126, { y: 4 }), b.l - 66);
    s.metal(grow(screen, 14), { top: '#4a3018', foot: '#1e1208' }).metal(screen, { z: 12, deep: 3, top: '#1c1004', foot: '#0c0702' }).lit(tube(screen, 6), { z: 14, deep: 6, top: '#ffc56a', foot: '#ff8c1a' });
    for (let y = -138; y < 24; y += 14) s.lit(rect(b.l - 118, y, b.w + 144, 1.6), { z: 15, deep: 0.4, top: '#5a3408', lamp: 0.5 });
    s.lit(name, { z: 15, top: '#ffe6ae', foot: '#ffa629', deep: 9 }).lit(sum, { z: 15, top: '#fff6d8', foot: '#ffc04a', deep: 12, stir: 3 });
    return s;
  },
  /** Two snowy peaks, and the line somebody just rode down them. */
  frostline() {
    const s = new Sign(), name = mid(slant(word('audiowide', 'FROSTLINE', 92, { track: 5 }), 0.12)), b = box(name);
    const peaks = [[[[-190, -104], [-62, -262], [66, -104]]], [[[-10, -104], [92, -214], [196, -104]]]], caps = [[[[-104, -210], [-62, -262], [-20, -210], [-42, -222], [-60, -200], [-80, -220]]], [[[60, -180], [92, -214], [124, -180], [106, -188], [92, -172], [76, -188]]]];
    const track = line(curve([-62, -196], [[-10, -170], [-120, -160], [-58, -134]], [[-20, -116], [40, -112], [b.r - 40, -108]]), 6);
    s.metal(join(...peaks.map((peak) => grow(peak, 9)), grow(name, 12), rect(b.l + 40, -112, b.w - 80, 40)), { top: '#1b3352', foot: '#0a1424' });
    peaks.forEach((peak) => s.lit(tube(peak, 6), { top: '#dff4ff', foot: '#5fb4ff', deep: 10 }));
    caps.forEach((cap) => s.lit(cap, { z: 12, deep: 8, top: '#ffffff', foot: '#cfeaff' }));
    s.lit(track, { z: 16, deep: 8, top: '#ff6a5a', foot: '#ff3540', stir: 3 });
    s.lit(name, { top: '#ffffff', foot: '#6cc2ff', deep: 14 });
    return s;
  },
  /** Two letters crossing, sealed with a heart. */
  gratitude() {
    const s = new Sign(), name = mid(word('pacifico', 'Gratitude', 112), 60), b = box(name), x = b.l - 84, y = -78;
    const heart = (hx, hy, r) => [curve([hx, hy + r], [[hx - r * 1.7, hy - r * 0.1], [hx - r * 0.9, hy - r * 1.3], [hx, hy - r * 0.45]], [[hx + r * 0.9, hy - r * 1.3], [hx + r * 1.7, hy - r * 0.1], [hx, hy + r]])];
    const letter = turn(rect(x - 74, y - 48, 148, 98, 10), -8, x, y), flap = turn(line([[x - 68, y - 42], [x, y + 10], [x + 68, y - 42]], 5), -8, x, y);
    s.metal(join(grow(name, 14), grow(letter, 10)), { top: '#371b5e', foot: '#170b2c' });
    s.lit(tube(letter, 6), { top: '#d9b3ff', foot: '#8d5bff' }).lit(flap, { top: '#c79aff' }).lit(heart(x, y + 6, 26), { z: 16, deep: 12, top: '#ff9ad8', foot: '#ff3d9a', stir: 3 });
    s.lit(name, { top: '#fff0ff', foot: '#c58bff', deep: 13 });
    return s;
  },
  /** The maker's green letters, on the edge of the board. */
  spend() {
    const s = new Sign(), all = letters('rammetto-one', '$PEND!', 112, { track: 26 }), name = mid(all.flat()), b = box(name), board = rect(b.l - 60, -156, b.w + 120, 200, 40), inner = grow(board, -30);
    s.metal(grow(board, 9), { top: '#0c3a1e', foot: '#06180d' }).lit(tube(board, 6), { top: '#5dffa0', foot: '#18c957' }).metal(inner, { z: 12, deep: 4, top: '#0f2a18', foot: '#081a0e' });
    s.lamps(along(grow(board, -15).sort((a, c) => c.length - a.length)[0], 36), { colour: '#e8ffd0', size: 5, of: 6 });
    s.lit(name, { z: 16, top: '#eaffef', foot: '#35e874', deep: 16 });
    return s;
  },
};

const [out = 'out', only] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
for (const [id, draw] of Object.entries(SIGNS)) {
  if (only && only !== id) continue;
  const svg = (await draw()).svg(id);
  writeFileSync(`${out}/${id}.svg`, svg);
  console.log(id, svg.match(/viewBox="[^"]+"/)[0], `${(svg.length / 1024).toFixed(0)} KB`);
}

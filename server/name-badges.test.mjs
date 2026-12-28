import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { Resvg, initWasm } from '@resvg/resvg-wasm';
import { textRuler } from './resvg-tools.js';
import { nameWithBadges } from './name-badges.js';
import { publicProfileBadges, streamerShareSvg } from './post-share-details.js';
import { renderPostCardSvg, renderProfileCardSvg } from './post-share-card.js';
import { renderInviteSvg } from './invite-pass.js';
import { renderYearCardSvg } from './year-share-card.js';
import { STREAMER_BADGE_IDS } from '../src/lib/streamer-badge-art.ts';
import { badgeInk, badgePosterBounds } from '../src/lib/badge-poster-bounds.ts';
import { BADGE_CAP_SCALE, MANROPE_CAP, PREMIUM_TICK_SVG } from '../src/lib/name-badge-layout.ts';

const file = (path) => readFileSync(new URL(path, import.meta.url));
await initWasm(file('../node_modules/@resvg/resvg-wasm/index_bg.wasm'));
const fontBuffers = ['500', '700'].map((weight) => new Uint8Array(file(`../public/brand-kit/font/manrope-${weight}.ttf`)));
const measure = textRuler(fontBuffers);
const uri = (bytes, type) => `data:${type};base64,${Buffer.from(bytes).toString('base64')}`;
const art = (badge) => ({ ...badge, uri: badge.kind === 'tick' ? uri(PREMIUM_TICK_SVG, 'image/svg+xml')
  : badge.kind === 'streamer' ? uri(streamerShareSvg(badge), 'image/svg+xml') : uri(file(`../public/brand/share-badges/${badge.slug}.png`), 'image/png') });
const gold = publicProfileBadges({ username: 'riftn', badgeBalance: 1e9 }, null, .001)[0];
const MEGALODON = publicProfileBadges({ username: 'someone', badgeBalance: 1e9 }, null, .001)[0];
const TICK = publicProfileBadges({ username: 'someone', badgeBalance: 1e9 }, null, .001, false, true)[0];
const badges = [TICK, gold, ...Object.keys(badgePosterBounds).map((name) => ({ ...MEGALODON, name, slug: name.toLowerCase().replace(/ /g, '-'),
  ink: badgeInk[name], bounds: name === 'Killer Whale' ? [19, 17, 109, 121] : badgePosterBounds[name] }))];

/** The rows and columns a drawing really covers. A row counts once an eighth of the badge is on it, as badgeInk was measured. */
function covered(svg, share = 1 / 8) {
  const renderer = new Resvg(`<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="1200" height="400">${svg}</svg>`, { font: { fontBuffers, defaultFontFamily: 'Manrope' } });
  const { pixels, width, height } = renderer.render();
  const rows = [], columns = new Set();
  for (let y = 0; y < height; y += 1) {
    let on = 0;
    for (let x = 0; x < width; x += 1) if (pixels[(y * width + x) * 4 + 3] > 90) { on += 1; columns.add(x); }
    rows.push(on);
  }
  const least = Math.max(1, Math.max(...rows) * share);
  const seen = rows.flatMap((on, y) => on >= least ? [y] : []);
  return { top: seen[0], bottom: seen.at(-1) + 1, left: Math.min(...columns), right: Math.max(...columns) + 1 };
}

test('every badge stands on the line of the name, one height, one gap', () => {
  const size = 96, baseline = 200;
  for (const badge of [...badges, ...STREAMER_BADGE_IDS.map((name) => {
    const cards = [{ id: name, earnedAt: '2026-01-01' }];
    return publicProfileBadges({ username: 'x', hideBadgeAndBalance: true }, { totalStreams: 1, selectedBadgeId: name, cards }, .001)[0];
  })]) {
    const drawn = art(badge);
    const { svg } = nameWithBadges({ name: 'Mal', badges: [drawn], measure, x: 40, baseline, size, room: 900 });
    const spot = covered(svg.slice(svg.indexOf('<image')), badge.ink ? 1 / 8 : 0);
    const nameEnd = 40 + measure('Mal', `font-size="${size}" font-weight="700"`);
    const slack = 3;
    assert.ok(Math.abs(spot.bottom - baseline) <= slack, `${badge.name} ends at ${spot.bottom}, the name's line is ${baseline}`);
    assert.ok(Math.abs(spot.bottom - spot.top - size * MANROPE_CAP * BADGE_CAP_SCALE) <= 4, `${badge.name} is ${spot.bottom - spot.top} tall`);
    assert.ok(Math.abs(spot.left - nameEnd - size * .26) <= 4, `${badge.name} starts ${spot.left - nameEnd} after the name`);
  }
});

test('narrow and wide letters leave the same gap', () => {
  for (const name of ['illi', 'WWWW', 'Nina Patel', 'ДОБРО', 'M.', 'jjjj']) {
    const { svg } = nameWithBadges({ name, badges: [art(TICK)], measure, x: 40, baseline: 200, size: 96, room: 1000 });
    const [words, badge] = [svg.slice(0, svg.indexOf('<image')), svg.slice(svg.indexOf('<image'))];
    const gap = covered(badge).left - covered(words).right;
    assert.ok(Math.abs(gap - 96 * .26) <= 3, `${name}: ${gap}`);
  }
});

test('a badge is never placed on a guessed width', () => {
  assert.throws(() => nameWithBadges({ name: 'Mal', badges: [art(TICK)], x: 0, baseline: 0, size: 24, room: 200 }), /measured/);
});

test('a name is only cut when it does not fit, and its badge stays inside the room', () => {
  const at = (room) => nameWithBadges({ name: 'Patriots In Control', badges: [art(TICK)], measure, x: 0, baseline: 40, size: 24, room });
  assert.equal(at(260).shown, 'Patriots In Control');
  assert.match(at(150).shown, /^Patriots.*…$/);
  assert.ok(at(150).end < 150 + 40);
});

test('all four link pictures place the badge with the same rule', () => {
  const badge = art(MEGALODON);
  const post = { tokenId: '1', author: 'Mal', handle: 'mal', title: 'Hello there', body: '', likes: 1, comments: 1, views: 1 };
  const cards = {
    post: renderPostCardSvg(post, { badges: [badge], measure }),
    profile: renderProfileCardSvg({ handle: 'mal', name: 'Mal', followers: 1, posts: 1 }, { badges: [badge], measure }),
    invite: renderInviteSvg({ name: 'Mal', username: 'mal', code: 'ABCD' }, 'wide', { logo: '', badges: [badge], measure }),
    year: renderYearCardSvg({ year: '2026', name: 'Mal', handle: 'mal' }, { badge, measure }),
  };
  for (const [card, svg] of Object.entries(cards)) {
    const words = [...svg.matchAll(/<text x="([\d.]+)" y="([\d.]+)" font-size="([\d.]+)" font-weight="700"[^>]*>(Mal[^<]*)<\/text><image data-profile-badge="Megalodon" x="([\d.-]+)" y="([\d.-]+)" width="([\d.]+)"/g)];
    assert.equal(words.length, 1, `${card} draws the badge right after the name`);
    const [, , line, size, , , y, side] = words[0].map(Number);
    assert.ok(Math.abs(y + side * badge.ink[1] / 128 - line) < .01, `${card}: the badge stands on the name's line`);
    assert.ok(Math.abs(side * (badge.ink[1] - badge.ink[0]) / 128 - size * MANROPE_CAP * BADGE_CAP_SCALE) < .01, `${card}: one height`);
  }
});

test('nothing on the server draws a badge of its own', () => {
  for (const name of readdirSync(new URL('.', import.meta.url))) {
    if (!name.endsWith('.js') || name === 'name-badges.js') continue;
    const code = readFileSync(new URL(name, import.meta.url), 'utf8');
    assert.doesNotMatch(code, /badge\w*\.(?:uri|bounds)|data-(?:profile|year)-badge/, `${name}: place badges with nameWithBadges (server/name-badges.js)`);
  }
});

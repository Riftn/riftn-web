import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, mkdirSync, writeFileSync } from 'node:fs';
import { Resvg, initWasm } from '@resvg/resvg-wasm';
import { entityCardAssets, entityCardPicture, packCardArt, entityCardProps, entityQuery, entityShareImageUrl, renderEntityCardSvg } from './entity-share-card.js';


const rows = {
  event: { event_number: 12, title: 'Synth Lab meetup', starts_at: '2026-11-28T19:00:00Z', location: 'London', going_count: 42 },
  community: { slug: 'synth-lab', name: 'Synth Lab', description: 'Patch notes, gear talk and weekly jams.', member_count: 4200 },
  clip: { short_id: 77, title: '', stream_title: 'Ranked grind to Diamond', streamer_username: 'zeke', clipper_username: 'kai', kind: 'viewer' },
  dex: { chain: 'base', token_address: '0x' + 'a'.repeat(40), name: 'Synth Coin', symbol: 'synth' },
  pack: { slug: 'pet-parade', name: 'Pet Parade', kind: 'sticker', item_count: 12 },
  costream: { id: '3f9a0c12-be47-4a2b-9d55-2f1e1c0a9b11', host_username: 'zeke', status: 'active' },
};

test('cards come from the row only, and private rows get none', () => {
  assert.equal(entityCardProps('event', { ...rows.event, is_private: true }), null);
  assert.equal(entityCardProps('community', { ...rows.community, is_private: true }), null);
  assert.equal(entityCardProps('nope', rows.event), null);
  assert.equal(entityCardProps('dex', rows.dex).title, '$SYNTH');
  assert.equal(entityCardProps('clip', rows.clip).title, 'Ranked grind to Diamond');
  assert.equal(entityCardProps('costream', rows.costream).live, true);
});

test('ids are checked before any query is built', () => {
  assert.match(entityQuery('event', '12'), /^community_events\?event_number=eq\.12&/);
  assert.match(entityQuery('dex', `base~0x${'A'.repeat(40)}`), /token_address=eq\.0x[a]{40}/);
  for (const [kind, id] of [['event', '1;drop'], ['community', '../x'], ['clip', 'abc'], ['costream', 'not-a-uuid'], ['dex', 'base~0x12'], ['other', '1']]) {
    assert.equal(entityQuery(kind, id), null, `${kind}/${id}`);
  }
  assert.equal(entityShareImageUrl('dex', 'base~0xab'), 'https://riftn.com/_og/dex/v3/base~0xab.png');
});

test('renders every kind as a 1200 by 630 PNG with escaped text', async () => {
  await initWasm(readFileSync(new URL('../node_modules/@resvg/resvg-wasm/index_bg.wasm', import.meta.url))).catch(() => {});
  const file = (p, t) => `data:${t};base64,${readFileSync(new URL(`../public${p}`, import.meta.url)).toString('base64')}`;
  const font = ['manrope-500', 'manrope-700', 'mono'].map(f => readFileSync(new URL(`../public/brand-kit/font/${f}.ttf`, import.meta.url)));
  const logo = file('/brand-kit/brand/riftn-logo-white.png', 'image/png');
  mkdirSync('post-card-checks', { recursive: true });
  for (const [kind, row] of Object.entries(rows)) {
    const props = entityCardProps(kind, kind === 'community' ? { ...row, name: 'Synth <b>Lab</b> & co' } : row);
    const assets = entityCardAssets(kind, row);
    const svg = renderEntityCardSvg(props, { logo, backdrop: file(assets.backdrop, 'image/jpeg'), art: file(assets.art, 'image/png') });
    if (kind === 'community') assert.ok(svg.includes('&amp;') && !svg.includes('<b>'));
    const renderer = new Resvg(svg, { font: { fontBuffers: font, defaultFontFamily: 'Manrope' } });
    const image = renderer.render();
    try {
      assert.equal(image.width, 1200);
      assert.equal(image.height, 630);
      writeFileSync(`post-card-checks/entity-${kind}.png`, image.asPng());
    } finally { image.free(); renderer.free(); }
  }
});

test('emoji the card fonts cannot draw are left out', async () => {
  const { wrapPostText } = await import('./post-share-card.js');
  assert.deepEqual(wrapPostText('fight like real men 🥊🇬🇧 now 👍🏽 ©', 26, 720, 2), ['fight like real men now ©']);
});

test('a community card shows its own avatar, then its banner, and never a private or outside picture', () => {
  const media = 'https://aigxuutjaqsywioxjefr.supabase.co/storage/v1/object/public/community-media/synth-lab/';
  const row = { ...rows.community, avatar_url: `${media}avatar.png`, banner_url: `${media}banner.png` };
  assert.deepEqual(entityCardPicture('community', row), { url: `${media}avatar.png`, wide: false });
  assert.deepEqual(entityCardPicture('community', { ...row, avatar_url: '' }), { url: `${media}banner.png`, wide: true });
  assert.equal(entityCardPicture('community', { ...row, is_private: true }), null);
  assert.equal(entityCardPicture('community', { avatar_url: 'https://example.com/a.png' }), null);
  assert.equal(entityCardPicture('community', { avatar_url: `${media}../../private/a.png` }), null);
  const svg = renderEntityCardSvg(entityCardProps('community', row), { art: 'data:art', picture: 'data:own' });
  assert.ok(svg.includes('data:own') && !svg.includes('data:art'));
});

test('a long one-word name is drawn smaller, not broken in two', () => {
  const svg = renderEntityCardSvg(entityCardProps('community', { ...rows.community, name: 'MOTIVACION' }), { picture: 'data:own' });
  assert.ok(svg.includes('MOTIVACION'));
});

test('a pack shows its still or its first uploads, and an empty pack has no card', () => {
  const item = (image_url) => ({ image_url });
  const site = { ...rows.pack, creator_pack_items: [item('https://riftn.com/packs/pet-parade/cat.webp')], custom_emojis: [] };
  assert.deepEqual(packCardArt(site), { still: '/packs/pet-parade/card.png' });
  const upload = (n) => `https://aigxuutjaqsywioxjefr.supabase.co/storage/v1/object/public/community-media/creator-packs/0xabc/${n}.png`;
  const own = { ...rows.pack, custom_emojis: [1, 2, 3, 4, 5].map((n) => item(upload(n))).concat(item('https://example.com/x.png')) };
  assert.deepEqual(packCardArt(own).uploads, [1, 2, 3, 4].map(upload));
  assert.deepEqual(packCardArt({ ...rows.pack, creator_pack_items: [item('https://example.com/x.png')] }), { uploads: [] });
  assert.equal(entityCardProps('pack', { ...rows.pack, item_count: 0 }), null);
  assert.match(entityCardProps('pack', rows.pack).sub, /^12 stickers /);
  assert.equal(entityQuery('pack', '../x'), null);
});

test('every ready-made pack has its still', () => {
  const dir = new URL('../public/packs/', import.meta.url);
  const missing = readdirSync(dir, { withFileTypes: true }).filter((d) => d.isDirectory() && !existsSync(new URL(`${d.name}/card.png`, dir))).map((d) => d.name);
  assert.deepEqual(missing, [], 'draw it with tools/share-cards/packs.py');
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { pickYearPictures, renderYearCardSvg, yearCardData, yearFillSvg, yearPictureReads, yearShareImageUrl } from './year-share-card.js';

const address = '0x9324840523a5d17dd12a2f11a9472e5a199c1937';
const account = { username: 'ada', displayName: 'Ada <Vale>', address, avatarImageUrl: 'avatars/ada.jpg', badgeBalance: 0 };
const post = (tokenId, extra = {}) => ({ tokenId, minter: address, postType: 'feed-images', imageUrls: [`${tokenId}.jpg`], createdAt: '2026-05-01T00:00:00Z', totalViews: tokenId, mintername: 'ada', ...extra });
const names = (data) => data.pictures.map((url) => url.split('/').pop());

test('only this year, only their own, only what a stranger may open', () => {
  const data = yearCardData(account, [
    post(1), post(9), post(3, { createdAt: '2025-12-31T23:59:00Z' }), post(4, { minter: '0x0' }), post(5, { contentRating: 'mature' }),
    post(6, { isLocked: true }), post(7, { isHidden: true }), post(8, { streamInfo: { isPayPerView: true } }),
  ], 2026);
  assert.deepEqual(names(data), ['9.jpg', '1.jpg']);
});

test('a private account shows none of its posts, a banned one has no card', () => {
  assert.deepEqual(yearCardData({ ...account, isPrivate: true }, [post(1)], 2026).pictures, []);
  assert.equal(yearCardData({ ...account, isBanned: true }, [post(1)], 2026), null);
});

test('a name the font cannot draw becomes the handle', () => {
  const named = (displayName) => yearCardData({ ...account, displayName }, [], 2026).name;
  assert.equal(named('محمد الكردي'), '@ada');
  assert.equal(named('Şükrü 2nd'), 'Şükrü 2nd');
});

test('a hidden badge stays hidden', () => {
  assert.ok(yearCardData({ ...account, badgeBalance: 5e7 }, [], 2026).badge);
  assert.equal(yearCardData({ ...account, badgeBalance: 5e7, hideBadgeAndBalance: true }, [], 2026).badge, null);
});

const row = (squares) => {
  const pixels = new Uint8Array(squares.length * 12 * 12 * 4);
  squares.forEach((at, i) => { for (let y = 0; y < 12; y += 1) for (let x = 0; x < 12; x += 1) pixels.fill(at(x, y), (y * squares.length * 12 + i * 12 + x) * 4, (y * squares.length * 12 + i * 12 + x) * 4 + 4); });
  return pixels;
};
const across = (x) => 40 + x * 18, down = (_, y) => 40 + y * 18, back = (x) => 240 - x * 17, up = (_, y) => 240 - y * 17;

test('dark, white and repeated pictures are passed over', () => {
  const squares = [() => 5, across, across, () => 250, down, back, up];
  assert.deepEqual(pickYearPictures([...'abcdefg'], row(squares)).sort(), ['b', 'e', 'f', 'g']);
  assert.deepEqual(pickYearPictures([...'abc'], row([across, down, back])), []);
});

test('one picture runs through the digits only when it is light enough', () => {
  assert.equal(yearPictureReads('a', row([across])), true);
  assert.equal(yearPictureReads('a', row([() => 20])), false);
});

test('the digits take four pictures, one, or the green of the wrap up', () => {
  assert.equal(yearFillSvg(['1', '2', '3', '4']).match(/<image /g).length, 4);
  assert.equal(yearFillSvg(['1']).match(/<image /g).length, 1);
  assert.match(yearFillSvg([]), /url\(#g\)/);
});

test('the card escapes the name and still shows the year without its layers', () => {
  const data = yearCardData(account, [], 2026);
  const svg = renderYearCardSvg(data, { avatar: 'data:x', back: 'data:back', ink: 'data:ink', fill: 'data:fill', look: 'avatar' });
  assert.match(svg, /data-pictures="avatar"/);
  assert.match(svg, /Ada &lt;Vale&gt;&apos;s year on Riftn|Ada&apos;s year on Riftn/);
  assert.doesNotMatch(svg, />2<\/text>/);
  assert.match(renderYearCardSvg(data, {}), />2<\/text>/);
  assert.equal(yearShareImageUrl('ada', 2026), 'https://riftn.com/_og/year/v4/ada/2026.png');
});

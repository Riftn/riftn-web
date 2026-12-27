/**
 * The loading shapes of Messages, Notifications and Bookmarks on a phone or a
 * tablet: the page's own top, then rows without anybody's faces or words.
 * What stands on them belongs to one member, so there is no page to measure
 * (src/data/page-bones/): each row here stands where the page puts its first
 * ones. A Stage is written here too: it looks the same in every theme. All in
 * pixels, `width` is the screen's.
 */
import type { BonesLook, BonesSize, PageShapes } from './page-bones-types';

/** left, top, width, height, corner, kind: t(ext), i(con), b(lock), s(urface) or p(ane). */
type Box = [number, number, number, number, number, 't' | 'i' | 'b' | 's' | 'p'];
type Look = 'plain' | 'scene' | 'immersive';

const HEIGHT = { phone: 960, tablet: 1240 };
/** The screens they are drawn for. In between, a row's end stands where the screen ends. */
const WIDTH = { phone: 402, tablet: 820 };

const bar = (left: number, top: number, width: number, height = 9): Box => [left, top, width, height, Math.min(5, height / 2), 't'];
const icon = (left: number, top: number, size = 18): Box => [left, top, size, size, 5, 'i'];
const pane = (width: number, top: number, bottom: number, corner: number): Box => [8, top, width - 16, bottom - top, corner, 'p'];
const rows = (from: number, step: number, bottom: number, row: (top: number, n: number) => Box[]): Box[] =>
  Array.from({ length: Math.ceil((bottom - from) / step) }, (_, n) => row(from + n * step, n)).flat();

const NAMES = [0.38, 0.27, 0.46, 0.31];
const LINES = [0.64, 0.78, 0.52, 0.7];

function messages(look: Look, width: number, bottom: number): Box[] {
  const { left, top, down } = { plain: { left: 16, top: 148, down: 0 }, scene: { left: 24, top: 152, down: 0 }, immersive: { left: 16, top: 160, down: 12 } }[look];
  const words = width - 2 * left - 64;
  return [
    ...(look === 'immersive' ? [[0, 0, width, 60, 0, 's'], icon(24, 18, 20), bar(64, 21, 98, 13), icon(width - 94, 20), icon(width - 46, 18, 20)] as Box[] : []),
    ...(look === 'scene' ? [pane(width, 136, bottom, 16)] : []),
    ...(look === 'plain' ? [] : [[12, 54 + down, width - 24, 40, 12, 's']] as Box[]),
    icon(24, 66 + down, 16), bar(52, 69 + down, 172, 11),
    ...[[24, 20], [72, 44], [144, 52], [224, 40]].map(([x, w]) => bar(x, 113 + down, w)),
    ...rows(top, 76, bottom, (y, n) => [
      [left, y, 52, 52, 10, 'b'],
      bar(left + 64, y + 9, words * NAMES[n % 4], 14), bar(width - left - 28, y + 11, 28), bar(left + 64, y + 34, words * LINES[n % 4], 12),
    ]),
  ];
}

function notifications(look: Look, width: number, bottom: number): Box[] {
  const { left, top } = { plain: { left: 34, top: 138 }, scene: { left: 26, top: 102 }, immersive: { left: 46, top: 162 } }[look];
  const words = width - left - 92;
  const filters: Box[] = look === 'plain' ? [20, 55, 91, 134, 194, 236, 277, 320, 364].map((x) => icon(x, 53))
    : look === 'scene' ? []
    : [[0, 0, width, 112, 0, 's'], icon(24, 18, 20), bar(64, 21, 127, 13),
      [12, 58, 36, 36, 10, 's'], icon(54, 66, 20), icon(90, 68, 16), [133, 56, 67, 40, 8, 'b'], [208, 56, 98, 40, 8, 's'], [314, 56, width - 326, 40, 8, 's']];
  return [
    ...filters,
    ...(look === 'scene' ? [pane(width, 60, bottom, 12)] : []),
    bar(left, top - 28, 34),
    ...rows(top, 70, bottom, (y, n) => [[left, y, 46, 46, 9, 'b'], bar(left + 58, y + 6, words * (n % 2 ? 0.7 : 0.86), 12), bar(left + 58, y + 26, words * LINES[n % 4] * 0.6, 10)]),
  ];
}

function bookmarks(look: Look, width: number, bottom: number): Box[] {
  const { left, top } = { plain: { left: 12, top: 162 }, scene: { left: 33, top: 127 }, immersive: { left: 39, top: 239 } }[look];
  const edge = look === 'immersive' ? 25 : left;
  const picture = Math.round(((width - 2 * edge) * 9) / 16);
  const head: Box[] = look === 'plain'
    ? [bar(12, 57, 41, 11), bar(75, 57, 49, 11), bar(145, 57, 35, 11), bar(201, 57, 48, 11), bar(20, 113, 73), bar(133, 113, 71)]
    : look === 'scene'
      ? [pane(width, 48, bottom, 16), [20, 60, 132, 42, 10, 's'], [160, 60, 130, 42, 10, 's'], [20, 114, width - 40, bottom - 114, 12, 's']]
      : [[0, 0, width, 162, 0, 's'], icon(24, 23, 20), bar(64, 14, 154, 13), bar(64, 43, 110, 11),
        [12, 66, 65, 40, 8, 'b'], [85, 66, 73, 40, 8, 's'], [166, 66, 59, 40, 8, 's'], [233, 66, 72, 40, 8, 's'],
        [12, 112, width - 24, 40, 12, 's'], [12, 170, 132, 44, 10, 's'], [152, 170, 130, 44, 10, 's'], [12, 226, width - 24, bottom - 226, 12, 's']];
  const post = picture + 170;
  return [
    ...head,
    ...rows(top, post, bottom, (y) => [
      [left, y, 36, 36, 7, 'b'], bar(left + 48, y + 1, 110, 11), bar(left + 48, y + 22, 79),
      [edge, y + 48, width - 2 * edge, picture, look === 'immersive' ? 0 : 16, 'b'],
      bar(left, y + picture + 69, (width - 2 * left) * 0.8, 11),
      ...[0, 80, 160, 240].map((x) => icon(left + x, y + picture + 100)),
    ]),
  ];
}

/** The card of a Stage that is over, or still to come: its art, then who, when and what (StageDeepLinkPage). */
function stage(width: number): Box[] {
  const art = Math.round(((width - 34) * 9) / 16);
  const top = 17 + art;
  const wide = width - 82;
  return [
    [16, 16, width - 32, art + 467, 16, 's'], [17, 17, width - 34, art, 15, 'b'],
    [41, top + 24, 67, 25, 8, 's'], [width - 133, top + 24, 92, 25, 8, 's'],
    bar(41, top + 68, 110, 14), bar(41, top + 101, 236, 10),
    bar(41, top + 133, wide * 0.97, 10), bar(41, top + 153, wide * 0.9, 10), bar(41, top + 173, wide * 0.42, 10),
    ...[41, 164, 284].flatMap((x) => [icon(x, top + 206, 16), bar(x + 22, top + 209, 60, 10)]),
    [41, top + 240, 28, 28, 7, 'b'], bar(77, top + 249, 120, 10),
    [41, top + 288, 44, 44, 12, 'b'], bar(97, top + 306, wide - 152, 8), [width - 77, top + 292, 36, 36, 12, 's'],
    [41, top + 348, wide, 44, 10, 's'], [41, top + 400, wide - 48, 40, 12, 's'], [width - 81, top + 400, 40, 40, 12, 's'],
  ];
}

/** "x,y,w,h,radius,kind;…" with x and w in tenths of a percent, as the measured shapes are written. */
function written(boxes: Box[], width: number, bottom: number): string {
  const share = (px: number) => Math.round((px / width) * 1000);
  return boxes.filter(([, top]) => top < bottom)
    .map(([x, y, w, h, r, kind]) => [share(x), Math.round(y), share(w), Math.round(Math.min(h, bottom - y)), r, kind].join(',')).join(';');
}

export function listShapes(look: BonesLook): PageShapes {
  const size = look.replace(/^(scene|immersive)-/, '') as BonesSize;
  if (size !== 'phone' && size !== 'tablet') return {};
  const kind: Look = look === size ? 'plain' : (look.slice(0, -size.length - 1) as Look);
  const width = WIDTH[size];
  const bottom = HEIGHT[size];
  const pill = kind === 'immersive' ? 0 : 1;
  const shape = (boxes: Box[]): PageShapes[string] => [width, bottom, pill, written(boxes, width, bottom)];
  return {
    messages: shape(messages(kind, width, bottom)),
    notifications: shape(notifications(kind, width, bottom)),
    stage: [width, bottom, 0, written(stage(width), width, bottom)],
    // A tablet's bookmarks stand in columns, as many as the member chose.
    ...(size === 'phone' && { bookmarks: shape(bookmarks(kind, width, bottom)) }),
  };
}

import type { BonesEntry, BonesPicture, BonesWords } from '../data/page-bones-types';
import type { PageWords } from './page-list';

/** A picture in the place of a shape's largest one: as far from both edges, and as high as it really is. */
export function pictureIn([measured, , , raw]: BonesEntry, src: string): BonesPicture {
  const bones = raw.split(';').map((bone) => bone.split(','));
  const sizes = bones.map(([, , w, h, , kind]) => (kind === 'b' ? +w * +h : 0));
  const at = sizes.indexOf(Math.max(...sizes)), [x, y, w, h, r] = bones[at].map(Number);
  const left = Math.round((x * measured) / 1000);
  return [src, at, `position:absolute;top:${y}px;left:${left}px;width:calc(100% - ${2 * left}px);aspect-ratio:auto ${Math.round((w * measured) / 1000)}/${h};border-radius:${r}px;background:var(--skeleton-fill)`];
}

/** Which of a shape's grey bars these words are, and where that puts them. */
export function wordsIn([measured, , , raw]: BonesEntry, words: PageWords[]): BonesWords {
  const found: BonesWords = {};
  raw.split(';').forEach((bone, i) => {
    const [x, y, w, h, , kind] = bone.split(',').map((part, at) => (at < 5 ? Number(part) : part)) as [number, number, number, number, number, string];
    // page-bones-extract.js draws a line of text two thirds as high as its letters are large.
    const word = kind === 't' && words.find(({ type, width }) => Math.abs((w * measured) / 1000 - width) < 2 && h === Math.round(parseFloat(type.split(' ')[1]) * 0.66));
    if (!word) return;
    const line = Number(word.type.split('/')[1].replace('px', ''));
    const left = Math.round((x * measured) / 1000);
    const more = [
      word.spacing && `letter-spacing:${word.spacing}`,
      word.lines && `right:${left}px;white-space:normal;max-height:${word.lines * line}px;overflow:hidden`,
      word.faint && `opacity:${word.faint}`,
    ].filter(Boolean).join(';');
    found[i] = [word.text, word.type, word.centred ? 'center' : `${left}px`, y + h / 2 - line / 2 + (word.nudge ?? 0), more || undefined];
    for (let further = 1; further < (word.lines ?? 1); further++) found[i + further] = null;
  });
  return found;
}

import type { BonesEntry, BonesWords } from '../data/page-bones-types';
import type { PageWords } from './page-list';

/** Which of a shape's grey bars these words are, and where that puts them. */
export function wordsIn([measured, , , raw]: BonesEntry, words: PageWords[]): BonesWords {
  const found: BonesWords = {};
  raw.split(';').forEach((bone, i) => {
    const [x, y, w, h, , kind] = bone.split(',').map((part, at) => (at < 5 ? Number(part) : part)) as [number, number, number, number, number, string];
    // page-bones-extract.js draws a line of text two thirds as high as its letters are large.
    const word = kind === 't' && words.find(({ type, width }) => Math.abs((w * measured) / 1000 - width) < 2 && h === Math.round(parseFloat(type.split(' ')[1]) * 0.66));
    if (!word) return;
    const line = Number(word.type.split('/')[1].replace('px', ''));
    found[i] = [word.text, word.type, word.centred ? 'center' : `${Math.round((x * measured) / 1000)}px`, y + h / 2 - line / 2 + (word.nudge ?? 0), word.spacing];
  });
  return found;
}

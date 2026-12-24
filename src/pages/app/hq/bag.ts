const KEY = 'riftn.hqHeard';
let kept: Record<string, string> = {};

/** What was heard on earlier visits too. Five lines to a letter, so ten thousand of them stay small. */
function all() {
  try { kept = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch { /* This visit only. */ }
  return kept;
}
const has = (marks: string | undefined, at: number) => !!((parseInt(marks?.[Math.floor(at / 5)] ?? '0', 32) || 0) >> (at % 5) & 1);

export const wasHeard = (bag: string, at: number) => has(all()[bag], at);

/** Something was said, so it goes to the back of the queue. */
export function heardIt(bag: string, at: number) {
  const marks = [...(all()[bag] ?? '')], place = Math.floor(at / 5);
  while (marks.length <= place) marks.push('0');
  marks[place] = ((parseInt(marks[place], 32) || 0) | (1 << (at % 5))).toString(32);
  kept[bag] = marks.join('');
  try { localStorage.setItem(KEY, JSON.stringify(kept)); } catch { /* This visit only. */ }
}

/** Which of them have been heard, in order. */
export function heardOf(bag: string, size: number) {
  const marks = all()[bag];
  return Array.from({ length: size }, (_, at) => at).filter(at => has(marks, at));
}

/** One of these that has not been heard yet, on this visit or any before it. Once they all have, they are new again. */
export function pickFrom(bag: string, choices: number[], random = Math.random) {
  const marks = all()[bag];
  let rest = choices.filter(at => !has(marks, at));
  if (!rest.length && choices.length) {
    const left = [...(marks ?? '')];
    for (const at of choices) {
      const place = Math.floor(at / 5);
      if (place < left.length) left[place] = ((parseInt(left[place], 32) || 0) & ~(1 << (at % 5))).toString(32);
    }
    kept[bag] = left.join('');
    try { localStorage.setItem(KEY, JSON.stringify(kept)); } catch { /* This visit only. */ }
    rest = choices;
  }
  return rest[Math.floor(random() * rest.length)] ?? 0;
}
export const pickNew = (bag: string, size: number, random = Math.random) => pickFrom(bag, Array.from({ length: size }, (_, at) => at), random);

/** The same, for something that is about to be said. */
export function draw(bag: string, size: number, random = Math.random) {
  const at = pickNew(bag, size, random);
  heardIt(bag, at);
  return at;
}

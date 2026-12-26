/** A label on screen: its middle, its bottom edge, and its size. */
export type Box = { x: number; y: number; width: number; height: number };

const GAP = 0.015;
const covers = (a: Box, b: Box) =>
  Math.abs(a.x - b.x) < (a.width + b.width) / 2 + GAP && a.y < b.y + b.height + GAP && b.y < a.y + a.height + GAP;

/** How far to raise each bubble so that no words cover other words. Names stay put, and whoever spoke first keeps their place.
 *  Bubbles go up at once and settle back down by `settle` of the way each time, from where they were in `before`. */
export function lifts(names: Box[], bubbles: Box[], before: (number | undefined)[] = [], settle = 1): number[] {
  const placed = [...names];
  const clear = (bubble: Box, lift: number) => {
    const box = { ...bubble, y: bubble.y + lift };
    for (let blocked = placed.filter(other => covers(box, other)); blocked.length; blocked = placed.filter(other => covers(box, other)))
      box.y = Math.max(...blocked.map(({ y, height }) => y + height)) + GAP * 1.01;
    return box;
  };
  return bubbles.map((bubble, i) => {
    const goal = clear(bubble, 0).y - bubble.y, was = before[i] ?? goal;
    // Others make room for where this one really is, not for where it is going.
    const box = clear(bubble, was > goal ? was + (goal - was) * settle : goal);
    placed.push(box);
    return box.y - bubble.y;
  });
}

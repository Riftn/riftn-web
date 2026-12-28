/**
 * Where key `i` of `count` sits in two rows that run off the side, `across`
 * keys to a screenful: each screenful is read along its first row, then its second.
 */
export function tipKeyPlace(i: number, count: number, across: number): { gridRow: number; gridColumn: number } {
  const screenful = across * 2;
  const screen = Math.floor(i / screenful);
  const held = Math.min(screenful, count - screen * screenful);
  const top = Math.min(across, Math.ceil(held / 2));
  const at = i - screen * screenful;
  return { gridRow: at < top ? 1 : 2, gridColumn: screen * across + (at < top ? at : at - top) + 1 };
}

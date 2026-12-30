/**
 * Hands a list row back as it was when nothing it is drawn from has changed, so
 * React skips it. `from` names everything the row reads; anything left out of it
 * would keep an old row on screen.
 */
export function keepRows<Row>() {
  const kept = new Map<string, { from: readonly unknown[]; row: Row }>();
  return (id: string, from: readonly unknown[], most: number, draw: () => Row): Row => {
    const last = kept.get(id);
    if (last && last.from.length === from.length && from.every((value, i) => Object.is(value, last.from[i]))) return last.row;
    const row = draw();
    // Rows that left the list are let go together once they pile up.
    if (kept.size >= most) kept.clear();
    kept.set(id, { from, row });
    return row;
  };
}

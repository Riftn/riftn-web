// A complete, rectangular pipe table with a separator row. Leave other
// blocks (including image captions containing pipes) to the normal renderer.
/** @param {string[]} lines */
export function guideTable(lines) {
  if (lines.length < 3 || !lines.every(line => /^\|.*\|$/.test(line.trim()))) return null;
  const rows = lines.map(line => line.trim().slice(1, -1).split('|').map(cell => cell.trim()));
  const [head, separator, ...body] = rows;
  if (head.length < 2 || !head.every(Boolean) || !rows.every(row => row.length === head.length)) return null;
  if (!separator.every(cell => /^-{3,}$/.test(cell))) return null;
  return { head, body };
}

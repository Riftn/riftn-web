import { parse } from 'postcss';
import parser from 'postcss-selector-parser';

/** The wrapper scripts/theme-gated-rules.mjs puts around a run of rules for some looks only. */
const GATE = /^\(min-width:\s*0(?:px)?\)$/;

/** What a selector's first part asks about `<html>`. Throws on anything but the look. */
function meets(node: parser.Node, look: Record<string, string>): boolean {
  if (node.type === 'tag' && node.value.toLowerCase() === 'html') return true;
  if (node.type === 'id' && node.value === '_') return false;
  if (node.type === 'attribute' && look[node.attribute] != null) {
    if (!node.operator) return true;
    if (node.operator === '=' && !node.insensitive) return look[node.attribute] === node.value;
  }
  if (node.type === 'pseudo') {
    if (node.value === ':root') return true;
    const any = node.nodes.some(selector => selector.nodes.every(part => meets(part, look)));
    if (node.value === ':is' || node.value === ':where') return any;
    if (node.value === ':not') return !any;
  }
  throw new Error('not a question about the look: ' + String(node));
}

/** False only when no selector of the list can match in this look. */
export function canApply(selectors: string, look: Record<string, string>): boolean {
  let can = false;
  try {
    parser(list => {
      can = list.nodes.map(({ nodes }) => {
        const end = nodes.findIndex(node => node.type === 'combinator');
        return (end < 0 ? nodes : nodes.slice(0, end)).every(node => meets(node, look));
      }).some(Boolean);
    }).processSync(selectors);
  } catch {
    return true;
  }
  return can;
}

/**
 * The same sheet with the wrappers of every other look already switched to
 * `not all`. The browser had to be told so on the visitor's own phone, one
 * wrapper after another, before the app could start. The rules stay in, so
 * src/lib/theme-gated-styles.ts can still switch them on when the look changes.
 */
export function stylesForLook(css: string, look: Record<string, string>): string {
  const root = parse(css);
  root.walkAtRules('media', media => {
    if (!GATE.test(media.params)) return;
    const first = media.first;
    if (first?.type === 'rule' && !canApply(first.selector, look)) media.params = 'not all';
  });
  return root.toString();
}

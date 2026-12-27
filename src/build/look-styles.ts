import { atRule, parse, type AtRule, type Container, type Root } from 'postcss';
import parser from 'postcss-selector-parser';

/** The wrapper scripts/theme-gated-rules.mjs puts around a run of rules for some looks only. */
const GATE = /^\(min-width:\s*0(?:px)?\)$/;

/** What `<html>` carries. `null` is an attribute it does not have. */
type Look = Record<string, string | null>;

/** What a selector's first part asks about `<html>`. Throws on anything but the look. */
function meets(node: parser.Node, look: Look): boolean {
  if (node.type === 'tag' && node.value.toLowerCase() === 'html') return true;
  if (node.type === 'id' && node.value === '_') return false;
  if (node.type === 'attribute' && look[node.attribute] === null) return false;
  if (node.type === 'attribute' && look[node.attribute] !== undefined) {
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
export function canApply(selectors: string, look: Look): boolean {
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
export function stylesForLook(css: string, look: Look): string {
  // Colourful is System with colour on top and uses System's sheet, so what
  // hangs on it stays as the rest of the look decides.
  const looks = [{ ...look, 'data-colourful': null }, { ...look, 'data-colourful': '' }];
  const root = parse(css);
  root.walkAtRules('media', media => {
    if (!GATE.test(media.params)) return;
    const first = media.first;
    if (first?.type === 'rule' && !looks.some(one => canApply(first.selector, one))) media.params = 'not all';
  });
  return root.toString();
}

const ASKS = new Set(['data-theme', 'data-system-tone', 'data-colourful']);
const CONTAINERS = new Set(['media', 'supports', 'layer', 'container']);

/** The condition on `<html>` a selector starts with when it only asks about the look, or null. */
function gateOf(selector: parser.Selector): string | null {
  const end = selector.nodes.findIndex(node => node.type === 'combinator');
  const [head, ...rest] = end < 0 ? selector.nodes : selector.nodes.slice(0, end);
  const only = (node: parser.Node): boolean => String(node) === ':not(#_)'
    || (node.type === 'attribute' && ASKS.has(node.attribute))
    || (node.type === 'pseudo' && [':is', ':where', ':not'].includes(node.value) && node.nodes.length > 0 && node.nodes.every(one => one.nodes.every(only)));
  if (!head || !['html', ':root'].includes(String(head).trim().toLowerCase()) || !rest.length || !rest.every(only)) return null;
  return [head, ...rest].map(String).join('').trim();
}

/**
 * The same wrappers for rules that also ask whether System is Colourful.
 * System's dark rules all do, and stayed on in every other theme: one rule in
 * thirty of the main sheet, tried on every element there is.
 */
export function wrapColourfulRules(root: Root): number {
  let rules = 0;
  const visit = (container: Container) => {
    let run: { gate: string; wrapper: AtRule } | null = null;
    for (const node of [...(container.nodes ?? [])]) {
      if (node.type === 'comment') continue;
      let gate: string | null = null;
      if (node.type === 'rule' && node.selector.includes('data-colourful')) {
        parser(list => {
          const gates = list.nodes.map(gateOf);
          if (gates.every(one => one !== null)) gate = [...new Set(gates)].sort().join(',');
        }).processSync(node.selector);
      }
      if (gate === null) {
        run = null;
        if (node.type === 'atrule' && node.nodes && CONTAINERS.has(node.name.toLowerCase()) && !GATE.test(node.params)) visit(node);
        continue;
      }
      if (run?.gate !== gate) {
        const wrapper = atRule({ name: 'media', params: '(min-width:0)', nodes: [], raws: { afterName: ' ', between: '', after: '', semicolon: false } });
        node.before(wrapper);
        run = { gate, wrapper };
      }
      run!.wrapper.append(node.remove());
      rules++;
    }
  };
  visit(root);
  return rules;
}

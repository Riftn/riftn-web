/**
 * Rules for a theme that is not in use, set aside so the browser skips them.
 *
 * About one rule in six starts `html[data-theme="…"] …` or
 * `html:is([data-theme="light"], [data-system-tone="light"]) …`. A browser
 * matches a selector from its last element backwards, so on every element it
 * works through such a rule's own conditions before it reaches `html` and
 * finds the theme is a different one. On the Home feed in the dark look, a
 * whole-page restyle took 390 ms on a desktop with those rules and 130 ms
 * without them.
 *
 * Each run of rules that share the same condition on `html` is wrapped in
 * `@media (min-width:0)`, which is always true, so a page that never runs the
 * script below behaves as before. src/lib/theme-gated-styles.ts finds those
 * wrappers, reads the condition from the first rule inside and, while `html`
 * does not meet it, switches the wrapper to `@media not all`. A stylesheet
 * leaves rules under a false media query out of matching altogether.
 *
 * Track theme attributes and the root ID used by specificity bumps.
 */
import parser from 'postcss-selector-parser';

/** Always true; the script recognises wrappers by this text. */
export const GATE_MEDIA = '(min-width:0)';

const GATE_ATTRIBUTES = new Set(['data-theme', 'data-system-tone']);
const GATE_PSEUDOS = new Set([':is', ':where', ':not']);
const CONTAINERS = new Set(['media', 'supports', 'layer', 'container']);

/** True when a node of the first compound only asks about the theme attributes. */
function onlyAsksAboutTheme(node) {
  // Compiled theme overrides raise specificity with repeated :not(#_).
  // Keep these tests intact when matching the condition against <html>.
  if (node.type === 'pseudo' && String(node) === ':not(#_)') return true;
  if (node.type === 'attribute') return !node.namespace && GATE_ATTRIBUTES.has(node.attribute);
  if (node.type === 'pseudo' && GATE_PSEUDOS.has(node.value)) {
    return node.nodes.length > 0 && node.nodes.every((selector) => selector.nodes.length > 0 && selector.nodes.every(onlyAsksAboutTheme));
  }
  return false;
}

/** The condition on `html` one selector starts with, or null. */
function gateOfSelector(selector) {
  const end = selector.nodes.findIndex((node) => node.type === 'combinator');
  const compound = end < 0 ? selector.nodes : selector.nodes.slice(0, end);
  const [head, ...rest] = compound;
  if (!head) return null;
  const isRoot = (head.type === 'tag' && head.value.toLowerCase() === 'html') || (head.type === 'pseudo' && head.value === ':root');
  if (!isRoot || !rest.length || !rest.every(onlyAsksAboutTheme)) return null;
  return compound.map(String).join('').trim();
}

/** The conditions a rule depends on, as one key, or null when any selector is unconditional. */
export function gateOfRule(selectorText) {
  if (!selectorText.includes('data-theme') && !selectorText.includes('data-system-tone')) return null;
  let gates = [];
  try {
    parser((selectors) => { gates = selectors.nodes.map(gateOfSelector); }).processSync(selectorText);
  } catch { return null; }
  if (!gates.length || gates.some((gate) => gate === null)) return null;
  return [...new Set(gates)].sort().join(',');
}

/**
 * Wraps runs of rules with the same condition, in place.
 * Returns how many rules were wrapped and in how many wrappers.
 */
export function wrapThemeGatedRules(root, postcss) {
  let rules = 0;
  let wrappers = 0;
  const visit = (container) => {
    let run = null;
    for (const node of [...container.nodes]) {
      if (node.type === 'comment') continue;
      const gate = node.type === 'rule' ? gateOfRule(node.selector) : null;
      if (gate === null) {
        run = null;
        if (node.type === 'atrule' && node.nodes && CONTAINERS.has(node.name.toLowerCase())) visit(node);
        continue;
      }
      if (!run || run.gate !== gate) {
        const wrapper = postcss.atRule({ name: 'media', params: GATE_MEDIA, raws: { afterName: ' ', between: '', after: '', semicolon: false } });
        node.before(wrapper);
        run = { gate, wrapper };
        wrappers++;
      }
      run.wrapper.append(node.remove());
      rules++;
    }
  };
  visit(root);
  return { rules, wrappers };
}

/**
 * Rules whose styled element is picked by a list, spelled so the browser can
 * index them.
 *
 * A browser files each selector under one name on the element it styles (an id,
 * a class, an attribute, a tag) and only tries it on elements that have that
 * name. `[data-menu] :is(.row, .cell)` has a list there instead of a name, so
 * it is filed under "any element" and tried on every element of every restyle.
 * The sheets had about 490 of those, so opening a page on a phone spent most of
 * its time testing rules that belong to other screens.
 *
 * Each one is written out as the selectors it stands for,
 * `[data-menu] .row,[data-menu] .cell`, in the same place in the same rule.
 * The same elements match. A list counts as strongly as its strongest entry, so
 * the weaker entries are topped up with `:not(#_)`, `:not(._)` or `:not(_)`,
 * which are always true. An entry that would then count for too much is put in
 * `:where()`, which counts for nothing, and gets the whole weight that way.
 */
import parser from 'postcss-selector-parser';

/** A rule never grows past this many selectors for each one it started with. */
const MAX_SELECTORS = 48;
/** Tags so common that filing a rule under them saves little. */
const COMMON_TAGS = new Set(['div', 'span', 'button', 'a', 'p', 'svg', 'path', 'img']);
const LISTS = new Set([':is', ':where']);
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const compare = (a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2];

/** Specificity of one selector as [ids, classes, tags], or null when it is not certain. */
export function specificity(selector) {
  let total = [0, 0, 0];
  for (const node of selector.nodes) {
    let own = [0, 0, 0];
    if (node.type === 'id') own = [1, 0, 0];
    else if (node.type === 'class' || node.type === 'attribute') own = [0, 1, 0];
    else if (node.type === 'tag') own = [0, 0, 1];
    else if (node.type === 'pseudo') {
      if (node.value.startsWith('::') || /^:(before|after|first-line|first-letter)$/i.test(node.value)) return null;
      if (/^:(is|not|has)$/i.test(node.value)) {
        for (const inner of node.nodes) {
          const value = specificity(inner);
          if (!value) return null;
          if (compare(value, own) > 0) own = value;
        }
      } else if (/^:where$/i.test(node.value)) {
        if (node.nodes.some((inner) => !specificity(inner))) return null;
      } else if (/^:(-webkit-any|-moz-any|matches|host|host-context|slotted)$/i.test(node.value)) return null;
      else if (/^:nth-(last-)?child$/i.test(node.value) && /\bof\b/.test(String(node))) return null;
      else own = [0, 1, 0];
    } else if (!['combinator', 'universal', 'comment'].includes(node.type)) return null;
    total = add(total, own);
  }
  return total;
}

const lastCompound = (selector) => {
  let start = 0;
  selector.nodes.forEach((node, index) => { if (node.type === 'combinator') start = index + 1; });
  return selector.nodes.slice(start);
};

/** How well a compound can be filed: 2 by a rare name, 1 by a common one, 0 not at all. */
function indexed(compound) {
  let best = 0;
  for (const node of compound) {
    if (node.type === 'id' || node.type === 'class') return 2;
    if (node.type === 'attribute') best = Math.max(best, node.attribute === 'class' || node.attribute === 'style' ? 1 : 2);
    else if (node.type === 'tag') best = Math.max(best, COMMON_TAGS.has(node.value.toLowerCase()) ? 1 : 2);
    else if (node.type === 'pseudo' && LISTS.has(node.value) && node.nodes.length === 1) best = Math.max(best, indexed(lastCompound(node.nodes[0])));
  }
  return best;
}

/** What has to follow an entry to make it count as much as the whole list. */
function topUp(have, want) {
  const missing = want.map((value, index) => value - have[index]);
  if (missing.some((value) => value < 0)) return null;
  return ':not(#_)'.repeat(missing[0]) + ':not(._)'.repeat(missing[1]) + ':not(_)'.repeat(missing[2]);
}

/** The selectors one selector stands for, or null to leave it as written. */
function expand(selector) {
  const compound = lastCompound(selector);
  const now = indexed(compound);
  if (now === 2) return null;
  // A list inside a list of one: `:where(html :is(.a, .b))`.
  for (const node of compound) {
    if (node.type !== 'pseudo' || !LISTS.has(node.value) || node.nodes.length !== 1) continue;
    const inner = expand(node.nodes[0]);
    if (!inner) continue;
    const at = selector.nodes.indexOf(node);
    const before = selector.nodes.slice(0, at).map(String).join('');
    const after = selector.nodes.slice(at + 1).map(String).join('');
    return inner.map((text) => `${before}${node.spaces.before ?? ''}${node.value}(${text})${node.spaces.after ?? ''}${after}`.trim());
  }
  let choice = null;
  for (const node of compound) {
    if (node.type !== 'pseudo' || !LISTS.has(node.value) || node.nodes.length < 2) continue;
    const gains = node.nodes.map((entry) => indexed(lastCompound(entry)));
    // Worth writing out only when most entries end up filed better than now.
    const better = gains.filter((gain) => gain > now).length;
    if (better * 2 <= gains.length) continue;
    const poor = gains.length - better;
    if (!choice || poor < choice.poor || (poor === choice.poor && node.nodes.length < choice.node.nodes.length)) choice = { node, poor };
  }
  if (!choice) return null;
  const { node } = choice;
  const where = node.value === ':where';
  const entries = node.nodes.map((entry) => ({ entry, weight: specificity(entry) }));
  if (entries.some(({ weight }) => !weight)) return null;
  const want = entries.reduce((most, { weight }) => (compare(weight, most) > 0 ? weight : most), [0, 0, 0]);
  const at = selector.nodes.indexOf(node);
  const before = selector.nodes.slice(0, at).map(String).join('');
  const after = selector.nodes.slice(at + 1).map(String).join('');
  const { before: spaceBefore = '', after: spaceAfter = '' } = node.spaces;
  const out = [];
  for (const { entry, weight } of entries) {
    const text = String(entry).trim();
    let written;
    if (where) written = `:where(${text})`;
    else {
      const extra = topUp(weight, want);
      // Plain names can stand on their own; anything else stays in a list of
      // one, which files the same way and still tolerates an unknown name.
      const plain = entry.nodes.every((part) => part.type === 'id' || part.type === 'class' || part.type === 'attribute');
      written = extra === null
        ? `:where(${text})${topUp([0, 0, 0], want)}`
        : (plain ? text : `:is(${text})`) + extra;
    }
    out.push(`${before}${spaceBefore}${written}${spaceAfter}${after}`.trim());
  }
  return out;
}

const parse = (text) => {
  let nodes = [];
  parser((selectors) => { nodes = selectors.nodes; }).processSync(text);
  return nodes;
};

/** Every selector in the list, written out as far as it helps. */
export function expandSelectorList(text) {
  const result = [];
  for (const selector of parse(text)) {
    const original = String(selector).trim();
    let pending = [original];
    const done = [];
    while (pending.length) {
      const next = pending.shift();
      const parts = expand(parse(next)[0]);
      if (!parts) done.push(next);
      else pending = [...parts, ...pending];
      if (done.length + pending.length > MAX_SELECTORS) break;
    }
    if (pending.length) result.push(original);
    else result.push(...done);
  }
  return [...new Set(result)];
}

/** Rewrites the rules of one stylesheet in place. Returns how many changed. */
export function indexIsSelectors(root) {
  let rules = 0;
  let selectors = 0;
  root.walkRules((rule) => {
    if (rule.parent?.type === 'atrule' && /keyframes$/.test(rule.parent.name)) return;
    if (!/:(?:is|where)\(/.test(rule.selector)) return;
    let list;
    try { list = expandSelectorList(rule.selector); } catch { return; }
    const before = rule.selectors.length;
    if (list.length <= before) return;
    rule.selector = list.join(',');
    rules++;
    selectors += list.length - before;
  });
  return { rules, selectors };
}

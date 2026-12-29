/**
 * node --test scripts/index-is-selectors.test.mjs
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import postcss from 'postcss';
import parser from 'postcss-selector-parser';
import { expandSelectorList, indexIsSelectors, specificity } from './index-is-selectors.mjs';

const weigh = (text) => {
  let value;
  parser((selectors) => { value = specificity(selectors.nodes[0]); }).processSync(text);
  return value;
};

test('a list on the styled element becomes the selectors it stands for', () => {
  assert.deepEqual(expandSelectorList('[data-menu] :is(.row, .cell)'), ['[data-menu] .row', '[data-menu] .cell']);
});

test('what stands around the list stays on every selector', () => {
  assert.deepEqual(expandSelectorList('html :is([data-a], [data-b]):not(.off)::before'), ['html [data-a]:not(.off)::before', 'html [data-b]:not(.off)::before']);
});

test('weaker entries are topped up to the weight of the list', () => {
  for (const list of ['x :is(.a, #b, h2)', 'x :is([data-a], [data-b][data-c="1"], [data-d] > button)', ':is(input:not([type="range"]), textarea, .a)']) {
    const out = expandSelectorList(list);
    assert.ok(out.length > 1, list);
    for (const selector of out) assert.deepEqual(weigh(selector), weigh(list), selector);
  }
});

test('an entry that topping up would make too strong is weighed from zero', () => {
  // (1,0,0) against (0,1,0): adding an id to the second would make it (1,1,0).
  assert.deepEqual(expandSelectorList('x :is(#a, .b)'), ['x #a', 'x :where(.b):not(#_)']);
});

test(':where stays weightless', () => {
  assert.deepEqual(expandSelectorList(':where(h1, h2)'), [':where(h1)', ':where(h2)']);
});

test('a list inside a list of one is written out too', () => {
  assert.deepEqual(expandSelectorList(':where(html :is(.a, .b):not(.c))'), [':where(html .a:not(.c))', ':where(html .b:not(.c))']);
});

test('rules already filed under a name, or that would not gain one, are left as written', () => {
  for (const text of ['.card:is(.a, .b)', ':is(.a, .b) > *', 'x :is(svg, svg *)', '.a:not(:is(.b, .c))', '[data-a]:is(:hover, :focus)']) {
    assert.deepEqual(expandSelectorList(text), [text]);
  }
});

test('an unknown pseudo-class cannot take the other selectors down with it', () => {
  assert.deepEqual(expandSelectorList('x :is(.a:-new-thing, .b)'), ['x :is(.a:-new-thing)', 'x .b:not(._)']);
});

test('keyframes and unrelated rules are untouched', () => {
  const css = '@keyframes a { 0% { top: 0 } } .x { color: red } @media print { p :is(.a, .b) { color: blue } }';
  const root = postcss.parse(css);
  assert.deepEqual(indexIsSelectors(root), { rules: 1, selectors: 1 });
  assert.equal(root.toString(), css.replace('p :is(.a, .b)', 'p .a,p .b'));
});

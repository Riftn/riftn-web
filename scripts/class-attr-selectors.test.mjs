/**
 * node --test scripts/class-attr-selectors.test.mjs
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import postcss from 'postcss';
import { collectClassNames, indexClassAttributeSelectors } from './class-attr-selectors.mjs';

const UTILITIES = '.bg-black\\/5{} .bg-black\\/40{} .hover\\:bg-black\\/60:hover{} .bg-zinc-900{} .bg-white{} .text-rose-200{} .card{}';

function run(css) {
  const utilities = postcss.parse(UTILITIES);
  const root = postcss.parse(css);
  const result = indexClassAttributeSelectors(root, collectClassNames([utilities, root]));
  return { ...result, css: root.toString() };
}

test('a condition on an ancestor becomes the classes it stands for', () => {
  const out = run('[class*="bg-black/"] * { color: red }');
  assert.equal(out.css, ':is(.bg-black\\/40,.bg-black\\/5,.hover\\:bg-black\\/60) * { color: red }');
  assert.deepEqual([out.conditions, out.rules], [1, 1]);
});

test('a condition on the styled element is left as written', () => {
  const css = 'html[data-theme="light"] [class*="bg-black/"]:not(button) { color: red }';
  assert.equal(run(css).css, css);
});

test('an ancestor condition nested in :not(:where()) is rewritten, the styled one beside it is not', () => {
  const out = run('body :is([class*="text-rose-200"]):not(:where(.docs-root *, [class*="bg-black/"]:not([data-kit]) *)) { color: red }');
  assert.equal(out.css, 'body :is([class*="text-rose-200"]):not(:where(.docs-root *, :is(.bg-black\\/40,.bg-black\\/5,.hover\\:bg-black\\/60):not([data-kit]) *)) { color: red }');
});

test('a condition inside a group counts as an ancestor when the group is followed by another element', () => {
  const out = run('button:is(.bg-white, [class~="bg-zinc-900"]):not([data-keep]) > svg { color: red }');
  assert.equal(out.css, 'button:is(.bg-white, :is(.bg-zinc-900)):not([data-keep]) > svg { color: red }');
});

test('starts-with pairs list the classes with that start', () => {
  const out = run('[data-b]:not(:is([class^="bg-zinc-"], [class*=" bg-zinc-"])) span { color: red }');
  assert.equal(out.css, '[data-b]:not(:is(:is(.bg-zinc-900), :is(.bg-zinc-900))) span { color: red }');
});

test('a condition no class answers to matches nothing', () => {
  assert.equal(run('[class*="bg-fuchsia-"] * { color: red }').css, ':not(*) * { color: red }');
});

test('values with a space inside, other attributes and :has() are left alone', () => {
  for (const css of [
    '[class*="bg-black/ text"] * { color: red }',
    '[data-class*="bg-black/"] * { color: red }',
    'div:has([class*="bg-black/"]) { color: red }',
    '@keyframes spin { from { opacity: 0 } to { opacity: 1 } }',
  ]) assert.equal(run(css).css, css);
});

test('rules inside at-rules are rewritten too', () => {
  const out = run('@media (min-width: 1px) { @layer a { [class~="card"] > * { color: red } } }');
  assert.equal(out.css, '@media (min-width: 1px) { @layer a { :is(.card) > * { color: red } } }');
});

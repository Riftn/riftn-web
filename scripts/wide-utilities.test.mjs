import assert from 'node:assert/strict';
import { test } from 'node:test';
import postcss from 'postcss';
import { splitWideUtilities } from './wide-utilities.mjs';

test('wide utilities keep their cascade order and narrow rules stay in place', () => {
  const narrow = String.raw`*{margin:0}@media (min-width:1024px){.lg\:block{display:block}}`;
  const wide = String.raw`@media (min-width:1280px){.xl\:w-80{width:20rem}}@media (min-width: 1536px){.\32 xl\:columns-5{columns:5}}@media (min-width:2200px){.min-\[2200px\]\:grid-cols-5{display:grid}}`;
  const root = postcss.parse(narrow + wide);
  assert.equal(splitWideUtilities(root), wide);
  assert.equal(root.toString(), narrow);
});

test('mixed and nested queries stay in their original context', () => {
  const css = String.raw`@media (min-width:1280px){.xl\:block{display:block}.panel{display:none}}@supports (display:grid){@media (min-width:1280px){.xl\:block{display:block}}}`;
  const root = postcss.parse(css);
  assert.equal(splitWideUtilities(root), '');
  assert.equal(root.toString(), css);
});

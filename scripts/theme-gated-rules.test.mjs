/**
 * node --test scripts/theme-gated-rules.test.mjs
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import postcss from 'postcss';
import { gateOfRule, wrapThemeGatedRules } from './theme-gated-rules.mjs';

const wrap = (css) => { const root = postcss.parse(css); const counts = wrapThemeGatedRules(root, postcss); return { ...counts, css: root.toString() }; };

test('a rule is gated when every selector starts with a theme test on html', () => {
  assert.equal(gateOfRule('html[data-theme="light"] .a'), 'html[data-theme="light"]');
  assert.equal(gateOfRule(':root[data-system-tone=light] .a, html[data-theme~="war"] > .b'), ':root[data-system-tone=light],html[data-theme~="war"]');
  assert.equal(gateOfRule('html:is([data-theme="light"], [data-system-tone="light"]) body .a'), 'html:is([data-theme="light"], [data-system-tone="light"])');
  assert.equal(gateOfRule('html:not([data-theme="war"]) .a'), 'html:not([data-theme="war"])');
  assert.equal(gateOfRule('html[data-theme="light"]'), 'html[data-theme="light"]');
});

test('theme gates preserve specificity bumps without accepting arbitrary IDs', () => {
  const condition = 'html[data-theme="light"]:not(#_):not(#_)';
  assert.equal(gateOfRule(condition + ' .row'), condition);
  assert.equal(gateOfRule('html[data-theme="light"]:not(#other) .row'), null);
  assert.equal(gateOfRule(condition + ' .row, .other'), null);
});

test('anything else on html, or one unconditional selector, leaves the rule alone', () => {
  for (const selector of [
    '.a',
    'html .a',
    '[data-theme="light"] .a',
    'div[data-theme="light"] .a',
    'html[data-theme="light"][data-nav-hidden="true"] .a',
    'html.dark[data-theme="light"] .a',
    'html:is([data-theme="light"], .dark) .a',
    'html:has([data-theme="light"]) .a',
    'html[data-theme="light"] .a, .b',
  ]) assert.equal(gateOfRule(selector), null, selector);
});

test('runs with the same condition share a wrapper; a different or plain rule ends the run', () => {
  const out = wrap('html[data-theme="light"] .a{color:red}html[data-theme="light"] .b{color:red}.c{color:red}html[data-theme="light"] .d{color:red}html[data-theme="war"] .e{color:red}');
  assert.equal(out.css, '@media (min-width:0){html[data-theme="light"] .a{color:red}html[data-theme="light"] .b{color:red}}.c{color:red}@media (min-width:0){html[data-theme="light"] .d{color:red}}@media (min-width:0){html[data-theme="war"] .e{color:red}}');
  assert.deepEqual([out.rules, out.wrappers], [4, 3]);
});

test('rules inside media queries are wrapped where they stand; keyframes are not touched', () => {
  const out = wrap('@media (min-width:768px){html[data-theme="light"] .a{color:red}.b{color:red}}@keyframes x{from{opacity:0}to{opacity:1}}');
  assert.equal(out.css, '@media (min-width:768px){@media (min-width:0){html[data-theme="light"] .a{color:red}}.b{color:red}}@keyframes x{from{opacity:0}to{opacity:1}}');
});

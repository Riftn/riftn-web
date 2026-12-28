import { afterEach, expect, it, vi } from 'vitest';
import { parse } from 'postcss';
import { canApply, stylesForLook, wrapColourfulRules } from '../build/look-styles';
import { syncThemeGatedStyles } from '@/lib/theme-gated-styles';

const winter = { 'data-theme': 'winter', 'data-system-tone': 'dark' };

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  delete document.documentElement.dataset.theme;
  delete document.documentElement.dataset.systemTone;
  delete document.documentElement.dataset.colourful;
});

it.each([
  ['html[data-theme="winter"] .a', true],
  ['html[data-theme="war"] .a', false],
  ['html[data-theme=war] .a, html[data-theme=winter] .b > i', true],
  ['html:is([data-theme="light"],[data-system-tone="light"]) .a', false],
  ['html:not([data-theme="light"]):not([data-system-tone="light"]) .a', true],
  ['html:not(#_):not(#_):where(:not([data-theme="minimal"],[data-theme="winter"])) .a', false],
  [':root:not(#_)[data-theme="winter"][data-system-tone="dark"] .a', true],
  // Anything it can't be sure about stays on.
  ['html[data-dim-lights="true"] .a', true],
  ['html[data-theme^="win"] .a', true],
  ['html:has(.b) .a', true],
])('%s can apply in Winter: %s', (selector, answer) => {
  expect(canApply(selector, winter)).toBe(answer);
  document.documentElement.dataset.theme = 'winter';
  document.documentElement.dataset.systemTone = 'dark';
  const first = selector.split(/(?<=\]|\)) \.a/)[0];
  if (!answer) expect(document.documentElement.matches(first)).toBe(false);
});

it('switches off only the wrappers of other looks and leaves every rule in place', () => {
  const css = '.a{color:red}@media (min-width:0){html[data-theme=war] .a{color:blue}}@media (min-width:0){html[data-theme=winter] .a{color:green}}@media (min-width:640px){.a{top:0}@media (min-width:0){html[data-theme=light] .a{top:1px}}}';
  expect(stylesForLook(css, winter)).toBe('.a{color:red}@media not all{html[data-theme=war] .a{color:blue}}@media (min-width:0){html[data-theme=winter] .a{color:green}}@media (min-width:640px){.a{top:0}@media not all{html[data-theme=light] .a{top:1px}}}');
});

it('leaves a ready made sheet alone until the look changes, then switches it like any other', () => {
  class Media {
    reads = 0;
    media: { mediaText: string };
    constructor(private selectorText: string, on: boolean) { this.media = { mediaText: on ? '(min-width:0)' : 'not all' }; }
    get cssRules() { this.reads++; return [{ selectorText: this.selectorText }]; }
  }
  vi.stubGlobal('CSSMediaRule', Media);
  const war = new Media('html[data-theme="war"] .a', false);
  const winterOnly = new Media('html[data-theme="winter"] .a', true);
  const ownerNode = document.createElement('link');
  ownerNode.dataset.sheetLook = 'winter';
  vi.spyOn(document, 'styleSheets', 'get').mockReturnValue([{ ownerNode, cssRules: [war, winterOnly] }] as unknown as StyleSheetList);
  const html = document.documentElement;
  html.dataset.theme = 'winter';
  html.dataset.systemTone = 'dark';
  syncThemeGatedStyles();
  expect(war.reads + winterOnly.reads).toBe(0);
  const now = () => [war.media.mediaText, winterOnly.media.mediaText];
  html.dataset.theme = 'war';
  syncThemeGatedStyles();
  expect(now()).toEqual(['(min-width:0)', 'not all']);
  html.dataset.theme = 'winter';
  syncThemeGatedStyles();
  expect(now()).toEqual(['not all', '(min-width:0)']);
});

it("keeps System's dark rules, which also ask about Colourful, out of every other theme", () => {
  const dark = 'html[data-theme=system]:not(:is([data-system-tone=light],[data-colourful])):not(#_)';
  const root = parse(`.a{top:0}${dark} .a{top:1px}${dark} .b{top:1px}html[data-colourful] .a{top:2px}@media (min-width:640px){${dark} .a,.c{top:3px}${dark} .a{top:3px}}html[data-colourful][data-feed-sep] .a{top:4px}`);
  expect(wrapColourfulRules(root)).toBe(4);
  const css = root.toString();
  expect(css).toBe(`.a{top:0}@media (min-width:0){${dark} .a{top:1px}${dark} .b{top:1px}}@media (min-width:0){html[data-colourful] .a{top:2px}}@media (min-width:640px){${dark} .a,.c{top:3px}@media (min-width:0){${dark} .a{top:3px}}}html[data-colourful][data-feed-sep] .a{top:4px}`);
  expect(stylesForLook(css, winter)).toContain(`@media not all{${dark} .a{top:1px}`);
  // System's own sheet serves Colourful too.
  expect(stylesForLook(css, { 'data-theme': 'system', 'data-system-tone': 'dark' })).toBe(css);
});

it('switches rules that ask about Colourful when it comes and goes', () => {
  class Media {
    media = { mediaText: '(min-width:0)' };
    cssRules: { selectorText: string }[];
    constructor(selectorText: string) { this.cssRules = [{ selectorText }]; }
  }
  vi.stubGlobal('CSSMediaRule', Media);
  const dark = new Media('html[data-theme="system"]:not([data-system-tone="light"]):not([data-colourful]):not(#_) .a');
  const colour = new Media('html[data-colourful] .a');
  vi.spyOn(document, 'styleSheets', 'get').mockReturnValue([{ ownerNode: null, cssRules: [dark, colour] }] as unknown as StyleSheetList);
  const html = document.documentElement;
  const now = () => { syncThemeGatedStyles(); return [dark, colour].map(rule => rule.media.mediaText !== 'not all'); };
  html.dataset.theme = 'system';
  html.dataset.systemTone = 'dark';
  expect(now()).toEqual([true, false]);
  html.dataset.colourful = '';
  expect(now()).toEqual([false, true]);
  delete html.dataset.colourful;
  html.dataset.theme = 'winter';
  expect(now()).toEqual([false, false]);
});

it('skips the retired first frame but scans a critical sheet still in use', () => {
  const ownerNode = document.createElement('style');
  ownerNode.dataset.critical = '';
  const sheet = { ownerNode, media: { mediaText: 'not all' }, get cssRules() { return []; } };
  const read = vi.spyOn(sheet, 'cssRules', 'get');
  vi.spyOn(document, 'styleSheets', 'get').mockReturnValue([sheet] as unknown as StyleSheetList);
  syncThemeGatedStyles();
  expect(read).not.toHaveBeenCalled();
  sheet.media.mediaText = '';
  syncThemeGatedStyles();
  expect(read).toHaveBeenCalledOnce();
});

import { afterEach, expect, it, vi } from 'vitest';
import { canApply, stylesForLook } from '../build/look-styles';
import { syncThemeGatedStyles } from '@/lib/theme-gated-styles';

const winter = { 'data-theme': 'winter', 'data-system-tone': 'dark' };

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  delete document.documentElement.dataset.theme;
  delete document.documentElement.dataset.systemTone;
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

import { parse, type AtRule, type ChildNode, type Declaration, type Rule } from 'postcss';

/**
 * The first frame of the looks the inlined styles do not cover.
 *
 * On a phone every look draws its first frame from index.html alone and takes
 * the main stylesheet afterwards (inlineCriticalCssPlugin in vite.config.ts).
 * The rules picked out for that frame are the ones a visitor's looks need,
 * Winter and dark System. This adds what the others have of their own.
 *
 * Nothing here is stronger than the stylesheet's last rule for the same thing,
 * so the stylesheet keeps the last word once it is in.
 */
const light = 'html:is([data-theme=light],[data-system-tone=light])';
const systemLight = 'html[data-theme=system][data-system-tone=light]';
const square = 'html:is([data-theme=light],[data-theme=minimal])';
const bar = '[data-feed-nav]';

const shapes = [
  // The page itself: the inlined styles paint it black.
  `${light},${light} body,${light} #root{background-color:var(--boot-bg)!important}`,
  'html[data-theme=light] #root{color:#1a1a1a}',
  'html[data-system-tone=light] #root{color:#0b0b0d}',
  // Square corners, and only a line under a card.
  `${square} :not([data-keep-round]){border-radius:0!important}`,
  `${square} .bskel-feed-card:not(.bfirst){border-width:0 0 1px}`,
  `${systemLight} .bskel-feed-card{border:1px solid #0b0b0d1c;border-radius:16px}`,
  // The bar: plain in Light, a pale pill in System Light, no glass in War.
  `html[data-theme=light] ${bar}{background:var(--boot-bg)!important}`,
  `html[data-theme=immersive][data-system-tone=light] ${bar}{background:#fff!important}`,
  `html[data-theme][data-theme][data-theme=system][data-system-tone=light]:not(#_):not(#_) ${bar}:not(._):not(._):not(._){background:#f4f4f7!important;border-radius:16px!important;-webkit-backdrop-filter:none!important;backdrop-filter:none!important;box-shadow:inset 0 0 0 .5px #0b0b0d12,inset 0 1px #ffffffe6,0 1px 1px #0b0b0d08,0 6px 16px -4px #0b0b0d14,0 18px 36px -12px #0b0b0d1a!important}`,
  `html[data-theme=war] ${bar}{background:none!important;-webkit-backdrop-filter:none!important;backdrop-filter:none!important}`,
].join('');

/** The colours the cards and the bar of the first frame are mixed from. */
const COLOURS = ['--tint-accent', '--tint-mix', '--tint-card', '--glass-tint', '--glass-highlight', '--glass-edge', '--glass-edge-flat', '--nav-glass', '--nav-glass-base'];
/** `html` with one theme named, other than the two the inlined styles are made for. */
const ONE_THEME = /^html(?:\[data-theme\])*\[data-theme=["']?(?!winter\b|system\b)[\w-]+["']?\]$/;
const ALWAYS = /^\(min-width:\s*0(?:px)?\)$/;

/** Each theme's own values of those colours, read from the stylesheet so they can never differ from it. */
export function themeColours(css: string): string {
  const rules: Rule[] = [];
  parse(css).walkRules(rule => { if (rule.selectors.every(selector => ONE_THEME.test(selector.trim()))) rules.push(rule); });
  const values = (rule: Rule) => rule.nodes.filter((node): node is Declaration => node.type === 'decl');
  // A colour may be made from another one: --nav-glass-base from --war-gunmetal.
  const wanted = new Set(COLOURS);
  for (let before = 0; before !== wanted.size;) {
    before = wanted.size;
    for (const rule of rules) for (const { prop, value } of values(rule)) if (wanted.has(prop)) for (const used of value.matchAll(/var\((--[\w-]+)/g)) wanted.add(used[1]);
  }
  return rules.map(rule => {
    const own = values(rule).filter(({ prop }) => wanted.has(prop));
    if (!own.length) return '';
    let out = `${rule.selector}{${own.map(({ prop, value, important }) => `${prop}:${value}${important ? '!important' : ''}`).join(';')}}`;
    for (let up = rule.parent as ChildNode | undefined; up && up.type === 'atrule'; up = up.parent as ChildNode | undefined) {
      const { name, params } = up as AtRule;
      if (name !== 'media' || !ALWAYS.test(params)) out = `@${name} ${params}{${out}}`;
    }
    return out;
  }).join('');
}

export function firstFrameLooks(css: string): string {
  return themeColours(css) + shapes;
}

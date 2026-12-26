import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import postcss from 'postcss';
import selectorParser from 'postcss-selector-parser';
import { describe, expect, it } from 'vitest';
import { cheapSpacing } from '../../postcss.config.js';

/**
 * `:has(...) svg`, `:has(...) *` and the like make the browser restyle every
 * match on the page each time anything is added to it. The feed adds a post
 * every few hundred pixels, so one such rule cost 7 to 11 ms per post while
 * scrolling. Mark the element with a data attribute or a class instead.
 */
const sheets = (dir: string): string[] => readdirSync(dir).flatMap(name => {
  const path = join(dir, name);
  return statSync(path).isDirectory() ? sheets(path) : path.endsWith('.css') ? [path] : [];
});

/** A rule's selector with the rules it is nested in written out: `.a:has(b) { & > * {} }` is `.a:has(b) > *`. */
function written(rule: postcss.Rule): string {
  let outer: postcss.Container | postcss.Document | undefined = rule.parent;
  while (outer && outer.type !== 'rule') outer = outer.parent;
  if (!outer) return rule.selector;
  const from = postcss.list.comma(written(outer as postcss.Rule));
  return postcss.list.comma(rule.selector)
    .flatMap(one => from.map(parent => (one.includes('&') ? one.split('&').join(parent) : `${parent} ${one}`))).join(', ');
}
const restyling = (css: string) => {
  const found: string[] = [];
  postcss.parse(css).walkRules(rule => {
    if (rule.nodes.some(node => node.type === 'decl') && css.includes(':has(') && written(rule).includes(':has(') && restylesThePage(written(rule))) found.push(written(rule).replace(/\s+/g, ' ').slice(0, 220));
  });
  return found;
};

const lastJoin = (nodes: selectorParser.Node[]) => nodes.reduce((last, node, at) => (node.type === 'combinator' ? at : last), -1);

/** What the subject can be found by, looking inside :is() and :where(). */
function bare(nodes: selectorParser.Node[]): boolean {
  if (nodes.some(node => ['class', 'id', 'attribute', 'nesting'].includes(node.type))) return false;
  const lists = nodes.filter((node): node is selectorParser.Pseudo => node.type === 'pseudo' && [':is', ':where'].includes(node.value) && node.nodes.length > 0);
  return !lists.some(list => list.nodes.every(option => !bare(option.nodes.slice(lastJoin(option.nodes) + 1))));
}

function restylesThePage(selector: string): boolean {
  let found = false;
  // Also inside `:not(…)` and `:is(…)`: `[c]:not([a]:has(b) *)` costs the same, whatever [c] is.
  selectorParser(root => root.walk(one => {
    if (one.type !== 'selector') return;
    const last = lastJoin(one.nodes);
    const before = one.nodes.slice(0, Math.max(last, 0)).some(node => String(node).includes(':has('));
    const subject = one.nodes.slice(last + 1);
    // One or two of each on a page, so there is next to nothing to redo.
    const single = subject.some(node => node.type === 'tag' && ['body', 'textarea', 'input'].includes(node.value));
    if (before && !single && bare(subject)) found = true;
  })).processSync(selector);
  return found;
}

/**
 * `li + li`, `span + span`, `svg ~ *`: nothing in either half names an element,
 * so a browser cannot tell which neighbours a new element affects and restyles
 * every one after it, all over the page. Ask for the place instead:
 * `li:nth-child(n+2)`. `> * + *` is fine, the build rewrites it.
 */
const PLACE = /:nth-[a-z-]+\((?:[^()]|\([^()]*\))*\)/g; // its `n+2` reads as a neighbour otherwise
function restylesNeighbours(selector: string): boolean {
  let found = false;
  selectorParser(root => root.walk(one => {
    if (one.type !== 'selector') return;
    let before: selectorParser.Node[] = [], now: selectorParser.Node[] = [], join = '';
    const check = () => { if (['+', '~'].includes(join) && before.length && now.length && bare(before) && bare(now)) found = true; };
    for (const node of one.nodes) {
      if (node.type !== 'combinator') { now.push(node); continue; }
      check();
      [before, now, join] = [now, [], node.value.trim()];
    }
    check();
  })).processSync(selector.replace(PLACE, ':first-child'));
  return found;
}

const build = (css: string) => postcss([cheapSpacing()]).process(css, { from: undefined }).root;
const wordings = (css: string) => { const found: string[] = []; build(css).walkRules(rule => { found.push(rule.selector); }); return found; };

describe('a row landing in the middle of a list restyles that row alone', () => {
  it('tells a rule that restyles every later neighbour from one that does not', () => {
    expect(restylesNeighbours('.a > :not([hidden]) ~ :not([hidden])')).toBe(true);
    expect(restylesNeighbours('.a > * + *')).toBe(true);
    expect(restylesNeighbours('.a li + li')).toBe(true);
    expect(restylesNeighbours('.a > :is(.b, .c > span + span)')).toBe(true);
    expect(restylesNeighbours('.a > li:nth-child(n+2)')).toBe(false);
    expect(restylesNeighbours('.a + div')).toBe(false);
    expect(restylesNeighbours('img ~ [b]')).toBe(false);
  });

  it('asks for the place among the visible children, and keeps the old wording for older browsers', () => {
    const [current, older] = build('.space-y-2 > :not([hidden]) ~ :not([hidden]) { margin-top: 8px }').nodes as postcss.AtRule[];
    expect([current.params, (current.nodes![0] as postcss.Rule).selector]).toEqual(['selector(:nth-child(1 of a))', '.space-y-2 > :nth-child(n+2 of :not([hidden]))']);
    expect([older.params, (older.nodes![0] as postcss.Rule).selector]).toEqual(['not selector(:nth-child(1 of a))', '.space-y-2 > :not([hidden]) ~ :not([hidden])']);
    expect(current.toString()).toContain('margin-top: 8px');
    expect(older.toString()).toContain('margin-top: 8px');
  });

  it('rewrites "every child but the first" wherever it stands, and nothing longer than that', () => {
    expect(wordings(':is([a], [a] [b]) > * + * {} .c > * + *, .d > * + * {} .e > * + .f {} .g > * + *:hover {}')).toEqual([
      ':is([a], [a] [b]) > :where(:not(:first-child))',
      '.c > :where(:not(:first-child)), .d > :where(:not(:first-child))',
      '.e > * + .f',
      '.g > * + *:hover',
    ]);
  });

  it('matches the elements the old wording matched', () => {
    document.body.innerHTML = '<ul class="k"><li hidden></li><li id="a"></li><li id="b"></li><li hidden></li><li id="c"></li></ul>';
    const ids = (selector: string) => [...document.querySelectorAll(selector)].map(el => el.id);
    expect(ids('.k > :where(:not(:first-child))')).toEqual(ids('.k > * + *'));
    expect(ids('.k > :not([hidden]) ~ :not([hidden])')).toEqual(['b', 'c']);
  });

  it('holds for every style sheet and the loading screen', () => {
    const inline = [...readFileSync('index.html', 'utf8').matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map(([, css]) => ['index.html', css]);
    const found = [...sheets('src').map(path => [path, readFileSync(path, 'utf8')]), ...inline].flatMap(([path, css]) => {
      const rules: string[] = [];
      const root = path === 'index.html' ? postcss.parse(css) : build(css);
      root.walkAtRules('supports', at => { if (at.params.startsWith('not selector(:nth-child')) at.remove(); });
      root.walkRules(rule => { if (/[+~]/.test(rule.selector) && restylesNeighbours(rule.selector)) rules.push(`${path}: ${rule.selector.replace(/\s+/g, ' ').slice(0, 160)}`); });
      return rules;
    });
    expect(found).toEqual([]);
  });
});

describe('adding a post never restyles the page', () => {
  it('tells a rule that does from one that does not', () => {
    expect(restylesThePage('[a]:has(> span) > :is(svg, img)')).toBe(true);
    expect(restylesThePage('[a]:has(b) > :first-child')).toBe(true);
    expect(restylesThePage('[c]:not(:is([d], [a]:not(:has(b))) *)')).toBe(true);
    expect(restylesThePage('[c]:not([a]:not(:has(b)) [c])')).toBe(false);
    expect(restylesThePage('[a]:has(b) > :is([c], .d)')).toBe(false);
    expect(restylesThePage('[a]:has(> svg)')).toBe(false);
    expect(restylesThePage('[a][worded] > svg')).toBe(false);
  });

  // One such line in immersive-light.css hid in a nested rule: every menu, sheet
  // and card that came or went styled all of Immersive again, 0.15 s a time.
  it('sees through nested rules', () => {
    expect(restyling('.a:has(.b) { & > .c { color: red; & > :first-child, & .d { color: red } } }')).toHaveLength(1);
    expect(restyling('.a:has(.b) { & > .c { & > .e { color: red } } } .a { & > * { color: red } }')).toEqual([]);
  });

  it('holds for every style sheet', () => {
    const found = sheets('src').flatMap(path => restyling(readFileSync(path, 'utf8')).map(rule => `${path}: ${rule}`));
    expect(found).toEqual([]);
  });

  it('registers properties with the page or with a theme, never in a file that comes later', () => {
    const withThePage = /^src\/(index\.css|styles\/(feed-search|[a-z]+-(frame|theme))\.css)$/;
    const late = sheets('src').filter(path => /^\s*@property\s/m.test(readFileSync(path, 'utf8')) && !withThePage.test(path));
    expect(late).toEqual([]);
  });
});

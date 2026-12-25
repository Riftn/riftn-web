import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import postcss from 'postcss';
import selectorParser from 'postcss-selector-parser';
import { describe, expect, it } from 'vitest';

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

const lastJoin = (nodes: selectorParser.Node[]) => nodes.reduce((last, node, at) => (node.type === 'combinator' ? at : last), -1);

/** What the subject can be found by, looking inside :is() and :where(). */
function bare(nodes: selectorParser.Node[]): boolean {
  if (nodes.some(node => ['class', 'id', 'attribute'].includes(node.type))) return false;
  const lists = nodes.filter((node): node is selectorParser.Pseudo => node.type === 'pseudo' && [':is', ':where'].includes(node.value) && node.nodes.length > 0);
  return !lists.some(list => list.nodes.every(option => !bare(option.nodes.slice(lastJoin(option.nodes) + 1))));
}

function restylesThePage(selector: string): boolean {
  let found = false;
  selectorParser(root => root.each(one => {
    const last = lastJoin(one.nodes);
    const before = one.nodes.slice(0, Math.max(last, 0)).some(node => String(node).includes(':has('));
    const subject = one.nodes.slice(last + 1);
    // One of each on a page at most, so there is next to nothing to redo.
    const single = subject.some(node => node.type === 'tag' && ['body', 'textarea'].includes(node.value));
    if (before && !single && bare(subject)) found = true;
  })).processSync(selector);
  return found;
}

describe('adding a post never restyles the page', () => {
  it('tells a rule that does from one that does not', () => {
    expect(restylesThePage('[a]:has(> span) > :is(svg, img)')).toBe(true);
    expect(restylesThePage('[a]:has(b) > :first-child')).toBe(true);
    expect(restylesThePage('[a]:has(b) > :is([c], .d)')).toBe(false);
    expect(restylesThePage('[a]:has(> svg)')).toBe(false);
    expect(restylesThePage('[a][worded] > svg')).toBe(false);
  });

  it('holds for every style sheet', () => {
    const found = sheets('src').flatMap(path => {
      const rules: string[] = [];
      postcss.parse(readFileSync(path, 'utf8')).walkRules(rule => { if (rule.selector.includes(':has(') && restylesThePage(rule.selector)) rules.push(`${path}: ${rule.selector.replace(/\s+/g, ' ').slice(0, 160)}`); });
      return rules;
    });
    expect(found).toEqual([]);
  });

  it('registers properties with the page or with a theme, never in a file that comes later', () => {
    const withThePage = /^src\/(index\.css|styles\/(feed-search|[a-z]+-(frame|theme))\.css)$/;
    const late = sheets('src').filter(path => /^\s*@property\s/m.test(readFileSync(path, 'utf8')) && !withThePage.test(path));
    expect(late).toEqual([]);
  });
});

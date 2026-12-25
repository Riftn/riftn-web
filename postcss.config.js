import autoprefixer from 'autoprefixer';
import tailwindcss from 'tailwindcss';

/**
 * Spacing rules that do not restyle a whole list when one row lands in it.
 *
 * Tailwind's `space-*` and `divide-*` end in `~ :not([hidden])`, and our own
 * page rules in `+ *`. From a selector like that a browser cannot tell which
 * later neighbours a new element affects, so it restyles all of them with
 * everything inside: 44 ms on a desktop for one row landing in the middle of
 * Home, on any page that loads the sheet, whether or not the rule applies
 * there. Asking for the place among the children matches the same elements with
 * the same weight, and the browser only looks at the rows themselves.
 *
 * Browsers from before 2023 do not know `:nth-child(… of …)` and keep the
 * wording Tailwind wrote.
 */
const VISIBLE_NEIGHBOUR = '> :not([hidden]) ~ :not([hidden])';
const PLACE_AMONG_VISIBLE = '> :nth-child(n+2 of :not([hidden]))';
const KNOWS_PLACE = 'selector(:nth-child(1 of a))';
const ANY_NEIGHBOUR = />\s*\*\s*\+\s*\*(?![\w\-.#:[*|])/g;

export const cheapSpacing = () => ({
  postcssPlugin: 'cheap-spacing',
  Once(root, { AtRule }) {
    const spacing = [];
    root.walkRules((rule) => {
      if (rule.selector.includes(VISIBLE_NEIGHBOUR)) spacing.push(rule);
      const placed = rule.selector.replace(ANY_NEIGHBOUR, '> :where(:not(:first-child))');
      if (placed !== rule.selector) rule.selector = placed;
    });
    for (const rule of spacing) {
      const current = new AtRule({ name: 'supports', params: KNOWS_PLACE, source: rule.source });
      const older = new AtRule({ name: 'supports', params: `not ${KNOWS_PLACE}`, source: rule.source });
      current.append(rule.clone({ selector: rule.selector.replaceAll(VISIBLE_NEIGHBOUR, PLACE_AMONG_VISIBLE) }));
      rule.replaceWith(current, older);
      older.append(rule);
    }
  },
});
cheapSpacing.postcss = true;

export default {
  plugins: [tailwindcss, cheapSpacing, autoprefixer],
};

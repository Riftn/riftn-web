/**
 * Theme rules that ask "is this inside an element whose class contains X",
 * spelled so the browser can index them.
 *
 * The theme sheets pick out dark plates and pale text by a piece of a Tailwind
 * class name: `[class*="bg-black/"] *`, `svg:not([class*="text-"]) *`. A
 * browser files a rule like that under "any change to a class attribute", and
 * because the rule reaches every descendant, changing any class on any element
 * makes it restyle everything inside that element. On the Home feed a class
 * change on the app root cost a 500 ms restyle on a desktop, in every theme,
 * since the rules count whether or not their theme is the one in use.
 *
 * The class names a build uses are all in its stylesheets, so each such
 * condition is rewritten as the list of classes it stands for:
 * `[class*="bg-black/"]` becomes `:is(.bg-black\/5, .bg-black\/10, …)`. The
 * same elements match, with the same specificity, and the browser can tell
 * that an unrelated class change does not concern the rule.
 *
 * Only a condition on an element other than the one being styled is rewritten:
 * the last element of a selector is restyled by itself, which is cheap, and
 * some of those conditions (`[class*="bg-"]`) stand for thousands of classes.
 *
 * A class that no stylesheet mentions is not in the list. Tailwind writes a
 * rule for every utility it finds, so that only leaves out a name assembled at
 * run time that Tailwind could not see either.
 *
 *   node scripts/class-attr-selectors.mjs dist   # print what a built site would change
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import postcss from 'postcss';
import parser from 'postcss-selector-parser';

const HAS_CLASS_ATTR = /\[\s*class\s*[*^~]?=/;

const inKeyframes = (rule) => rule.parent?.type === 'atrule' && /keyframes$/.test(rule.parent.name);

/** Every class name the stylesheets mention. */
export function collectClassNames(roots) {
  const names = new Set();
  const read = parser((selectors) => { selectors.walkClasses((node) => { names.add(node.value); }); });
  for (const root of roots) {
    root.walkRules((rule) => {
      if (inKeyframes(rule) || !rule.selector.includes('.')) return;
      try { read.processSync(rule.selector); } catch { /* not a selector this parser reads */ }
    });
  }
  return names;
}

/** True when the element this condition is on is not the one the rule styles. */
function onAnotherElement(node) {
  let current = node;
  while (current.parent) {
    const selector = current.parent;
    if (selector.type === 'selector') {
      const after = selector.nodes.slice(selector.nodes.indexOf(current) + 1);
      if (after.some((sibling) => sibling.type === 'combinator')) return true;
    }
    // A condition inside :has() is about a descendant; leave those as written.
    if (selector.parent?.type === 'pseudo' && selector.parent.value === ':has') return false;
    current = selector.parent ?? selector;
    if (current.type === 'root') return false;
  }
  return false;
}

/** The classes a condition stands for, or null when it cannot be listed. */
function classesFor(attribute, names) {
  if (attribute.insensitive) return null;
  const value = attribute.value ?? '';
  switch (attribute.operator) {
    case '~=':
      return /\s/.test(value) || !value ? null : [value];
    case '*=': {
      // A leading space is how the sheets write "a class that starts with".
      if (value.startsWith(' ')) {
        const start = value.slice(1);
        return !start || /\s/.test(start) ? null : [...names].filter((name) => name.startsWith(start));
      }
      return !value || /\s/.test(value) ? null : [...names].filter((name) => name.includes(value));
    }
    case '^=':
      // Written beside its `*=" x"` twin; together they mean "a class that starts with".
      return !value || /\s/.test(value) ? null : [...names].filter((name) => name.startsWith(value));
    default:
      return null;
  }
}

/** CSS.escape, for a class name written into a selector. */
function escapeIdentifier(name) {
  let out = '';
  for (let i = 0; i < name.length; i++) {
    const char = name[i];
    const code = name.charCodeAt(i);
    if (code === 0) out += '\uFFFD';
    else if (code < 0x20 || code === 0x7f || (code >= 0x30 && code <= 0x39 && (i === 0 || (i === 1 && name[0] === '-')))) out += `\\${code.toString(16)} `;
    else if (i === 0 && char === '-' && name.length === 1) out += '\\-';
    else if (code >= 0x80 || /[\w-]/.test(char)) out += char;
    else out += `\\${char}`;
  }
  return out;
}

const classSelector = (name) => `.${escapeIdentifier(name)}`;

/**
 * Rewrites the rules of one stylesheet in place.
 * Returns how many conditions and rules changed.
 */
export function indexClassAttributeSelectors(root, names) {
  let conditions = 0;
  let rules = 0;
  const lists = new Map();
  const rewrite = parser((selectors) => {
    selectors.walkAttributes((attribute) => {
      if (attribute.attribute !== 'class' || attribute.namespace) return;
      if (!onAnotherElement(attribute)) return;
      const key = `${attribute.operator}${attribute.value}`;
      let text = lists.get(key);
      if (text === undefined) {
        const classes = classesFor(attribute, names);
        text = classes === null ? null : classes.length ? `:is(${classes.sort().map(classSelector).join(',')})` : ':not(*)';
        lists.set(key, text);
      }
      if (text === null) return;
      const list = parser.pseudo({ value: text });
      list.spaces.before = attribute.spaces.before ?? '';
      list.spaces.after = attribute.spaces.after ?? '';
      attribute.replaceWith(list);
      conditions++;
    });
  });
  root.walkRules((rule) => {
    if (inKeyframes(rule) || !HAS_CLASS_ATTR.test(rule.selector)) return;
    const before = conditions;
    let out;
    try { out = rewrite.processSync(rule.selector); } catch { return; }
    if (conditions > before) { rule.selector = out; rules++; }
  });
  return { conditions, rules };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const dir = join(process.argv[2] || 'dist', 'assets');
  const sheets = readdirSync(dir).filter((name) => name.endsWith('.css')).map((name) => {
    const css = readFileSync(join(dir, name), 'utf8');
    return { name, css, root: postcss.parse(css) };
  });
  const names = collectClassNames(sheets.map((sheet) => sheet.root));
  console.log(`${names.size} class names in ${sheets.length} stylesheets`);
  for (const sheet of sheets) {
    const { conditions, rules } = indexClassAttributeSelectors(sheet.root, names);
    if (conditions) console.log(`${sheet.name}: ${conditions} conditions in ${rules} rules, ${Math.round((sheet.root.toString().length - sheet.css.length) / 1024)} KB added`);
  }
}

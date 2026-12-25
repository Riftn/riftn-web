/**
 * Keeps rules for looks that are not in use out of the browser's way.
 *
 * The build wraps every run of rules that starts `html[data-theme="…"] …` in
 * `@media (min-width:0)` (scripts/theme-gated-rules.mjs). Here each wrapper is
 * switched to `@media not all` while `<html>` does not meet the condition its
 * rules start with, and back when it does. Rules under a false media query
 * take no part in matching, so the page stops paying for ten other themes on
 * every restyle.
 *
 * Going through 600 wrappers took a phone 0.2 s before the app could start, so
 * the main sheet also comes ready made for Winter and System: the build has
 * switched its wrappers already (src/build/look-styles.ts) and its link names
 * the look (`data-sheet-look`). Such a sheet is left alone until the look changes.
 *
 * Nothing here decides how anything looks: a wrapper is only ever off while
 * none of its rules could apply. If this never runs, every wrapper stays on.
 */

const GATE_MEDIA = '(min-width:0)';
const IS_GATE_MEDIA = /^(?:\(min-width:\s*0(px)?\)|not all)$/;
const OFF_MEDIA = 'not all';
const THEME_ATTRIBUTES = ['data-theme', 'data-system-tone', 'id'];
/** `html` or `:root`, then theme-attribute tests and :not(#_), bare or inside :is/:where/:not. */
const IS_GATE = /^(?:html|:root)(?::not\(#_\)|:(?:is|where|not)\(|\[data-(?:theme|system-tone)(?:[~|^$*]?=(?:"[^"\]]*"|'[^'\]]*'|[\w-]+))?\]|[,\s)])+$/i;

type Gate = { rule: CSSMediaRule; conditions: string[]; on: boolean };

const gatesBySheet = new WeakMap<CSSStyleSheet, Gate[]>();

/** Splits a selector list at its top-level commas. */
function splitSelectors(text: string): string[] {
  if (!text.includes(',')) return [text];
  const out: string[] = [];
  let depth = 0;
  let quote = '';
  let start = 0;
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (quote) { if (char === '\\') i++; else if (char === quote) quote = ''; continue; }
    if (char === '"' || char === "'") quote = char;
    else if (char === '\\') i++;
    else if (char === '(' || char === '[') depth++;
    else if (char === ')' || char === ']') depth--;
    else if (char === ',' && depth === 0) { out.push(text.slice(start, i)); start = i + 1; }
  }
  out.push(text.slice(start));
  return out;
}

/** The part of a selector before its first combinator. */
function firstCompound(selector: string): string {
  const text = selector.trim();
  let depth = 0;
  let quote = '';
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (quote) { if (char === '\\') i++; else if (char === quote) quote = ''; continue; }
    if (char === '"' || char === "'") quote = char;
    else if (char === '\\') i++;
    else if (char === '(' || char === '[') depth++;
    else if (char === ')' || char === ']') depth--;
    else if (depth === 0 && (char === ' ' || char === '>' || char === '+' || char === '~')) return text.slice(0, i);
  }
  return text;
}

/** The conditions on `<html>` a wrapper's rules start with, or null when it is not one of ours. */
function conditionsOf(rule: CSSMediaRule): string[] | null {
  if (!IS_GATE_MEDIA.test(rule.media.mediaText.trim())) return null;
  const first = rule.cssRules[0] as CSSStyleRule | undefined;
  const text = first?.selectorText;
  if (!text) return null;
  const conditions = [...new Set(splitSelectors(text).map(firstCompound))];
  return conditions.every((condition) => IS_GATE.test(condition)) ? conditions : null;
}

function* collect(container: CSSStyleSheet | CSSGroupingRule, into: Gate[]): Generator<void> {
  const rules = container.cssRules;
  for (let i = 0; i < rules.length; i++) {
    if (i && i % 128 === 0) yield;
    const rule = rules[i];
    if (rule instanceof CSSMediaRule) {
      const conditions = conditionsOf(rule);
      if (conditions) { into.push({ rule, conditions, on: rule.media.mediaText.trim() !== OFF_MEDIA }); continue; }
    }
    // Style rules can nest too, but the build never puts a wrapper inside one.
    if ('cssRules' in rule && !(rule instanceof CSSStyleRule) && !(rule instanceof CSSKeyframesRule)) {
      yield* collect(rule as CSSGroupingRule, into);
    }
  }
}

/** True while a sheet made for one look is still used in that look. */
function isReady(sheet: CSSStyleSheet): boolean {
  const look = (sheet.ownerNode as HTMLElement | null)?.dataset?.sheetLook;
  if (!look || gatesBySheet.has(sheet)) return false;
  const { theme, systemTone } = document.documentElement.dataset;
  return theme === look && systemTone === 'dark';
}

function* scan(sheet: CSSStyleSheet): Generator<void> {
  if (gatesBySheet.has(sheet)) return;
  const gates: Gate[] = [];
  try {
    yield* collect(sheet, gates);
  } catch {
    // Another origin's sheet, or one still loading: nothing to do with it yet.
    return;
  }
  if (!gatesBySheet.has(sheet)) gatesBySheet.set(sheet, gates);
}

function gatesOf(sheet: CSSStyleSheet): Gate[] {
  const known = gatesBySheet.get(sheet);
  if (known) return known;
  const iterator = scan(sheet);
  while (!iterator.next().done) { /* Theme switches must remain synchronous. */ }
  return gatesBySheet.get(sheet) ?? [];
}

/** Prime only complete sheets. Install rechecks the current theme before render. */
export async function prepareThemeGatedStyles(apply = false, sheets = Array.from(document.styleSheets)): Promise<void> {
  let start = performance.now();
  for (const sheet of sheets) {
    if (isReady(sheet)) continue;
    const iterator = scan(sheet);
    while (!iterator.next().done) {
      if (performance.now() - start < 4) continue;
      await new Promise<void>(resolve => setTimeout(resolve, 0));
      start = performance.now();
    }
  }
  if (apply) {
    const iterator = applySheets(sheets);
    while (!iterator.next().done) {
      if (performance.now() - start < 4) continue;
      await new Promise<void>(resolve => setTimeout(resolve, 0));
      start = performance.now();
    }
  }
}

// The Home loader imports this independent chunk while the CSS downloads.
// Make the expensive media edits while the links are still inactive. Their
// CSSOM objects and cached gates survive activation and later theme switches.
export async function prepareHomeStyles(links: HTMLLinkElement[]): Promise<void> {
  const sheets = links.flatMap(link => link.media === 'not all' && link.sheet ? [link.sheet] : []);
  await prepareThemeGatedStyles(true, sheets);
}

if (typeof window !== 'undefined') {
  (window as Window & { __prepareHomeStyles?: typeof prepareHomeStyles }).__prepareHomeStyles = prepareHomeStyles;
}

/** Switches every wrapper to match the look `<html>` has now. */
export function syncThemeGatedStyles(): void {
  syncSheets(Array.from(document.styleSheets));
}

function syncSheets(sheets: CSSStyleSheet[]): void {
  const iterator = applySheets(sheets);
  while (!iterator.next().done) { /* Theme switches stay synchronous. */ }
}

function* applySheets(sheets: CSSStyleSheet[]): Generator<void> {
  const html = document.documentElement;
  const answers = new Map<string, boolean>();
  const meets = (condition: string): boolean => {
    let answer = answers.get(condition);
    if (answer === undefined) {
      try { answer = html.matches(condition); } catch { answer = true; }
      answers.set(condition, answer);
    }
    return answer;
  };
  let processed = 0;
  for (const sheet of sheets) {
    if (isReady(sheet)) continue;
    for (const gate of gatesOf(sheet)) {
      if (++processed % 32 === 0) yield;
      const on = gate.conditions.some(meets);
      if (on === gate.on) continue;
      try {
        gate.rule.media.mediaText = on ? GATE_MEDIA : OFF_MEDIA;
        gate.on = on;
      } catch { /* leave it as it is */ }
    }
  }
}

let installed = false;

/**
 * Applies the current look now and again whenever the look changes or a new
 * stylesheet arrives (route chunks bring their own).
 */
export function installThemeGatedStyles(): void {
  if (installed || typeof document === 'undefined' || typeof MutationObserver === 'undefined') return;
  installed = true;
  try {
    syncThemeGatedStyles();
    new MutationObserver(syncThemeGatedStyles).observe(document.documentElement, { attributes: true, attributeFilter: THEME_ATTRIBUTES });
    // An incoming route stylesheet cannot change the theme. Inspect just
    // that sheet, reserving the full pass for root attribute changes.
    const watchLink = (link: HTMLLinkElement) => {
      if (link.sheet) syncSheets([link.sheet]);
      else link.addEventListener('load', () => {
        if (link.sheet) syncSheets([link.sheet]);
      }, { once: true });
    };
    const onSheet = (node: Node) => {
      if (node instanceof HTMLStyleElement && node.sheet) syncSheets([node.sheet]);
      else if (node instanceof HTMLLinkElement && node.rel === 'stylesheet') watchLink(node);
    };
    new MutationObserver((records) => {
      for (const record of records) record.addedNodes.forEach(onSheet);
    }).observe(document.head, { childList: true });
    document.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]').forEach((link) => {
      if (!link.sheet) watchLink(link);
    });
  } catch { /* every wrapper stays on */ }
}

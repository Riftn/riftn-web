import { readFileSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

const SRC = join(__dirname, '..');
const files = readdirSync(SRC, { recursive: true, encoding: 'utf8' })
  .filter((name) => /\.tsx$/.test(name) && !/\.test\.tsx$|__tests__|^test\//.test(name))
  .map((name) => ({ name: name.replace(/\\/g, '/'), text: readFileSync(join(SRC, name), 'utf8') }));

/** The shared parts themselves, and places that show a badge as a thing of its own, with no name before it. */
const BARE = new Set([
  'components/app/BadgeIcon.tsx',
  'components/app/NameBadge.tsx',
  'components/app/NameBadgeStill.tsx',
  'components/premium/PremiumArt.tsx',
  'components/premium/PremiumMark.tsx',
  'components/premium/PremiumNote.tsx',
  'components/premium/NameBadgePicker.tsx',
  'components/app/profile/BadgeOrderSheet.tsx',
  'components/app/settings/cold-wallet/LinkedWalletsSettings.tsx',
  'pages/Premium.tsx',
  'pages/app/BuyCoinsPage.tsx',
  'pages/app/GovernancePage.tsx',
  'pages/app/StateGalleryPage.tsx',
]);
const NAMED = new Set(['NameBadge', 'VerifiedBadge', 'NameBadgeStill']);

type Tag = ts.JsxOpeningElement | ts.JsxSelfClosingElement;
const attribute = (tag: Tag, name: string) =>
  tag.attributes.properties.find((one): one is ts.JsxAttribute => ts.isJsxAttribute(one) && one.name.getText() === name);

/** The class names written on the nearest element around a tag that has any. */
function rowAround(node: ts.Node): string {
  for (let at = node.parent; at; at = at.parent) {
    if (!ts.isJsxElement(at) || at.openingElement === node.parent) continue;
    const tag = at.openingElement;
    if (!/^[a-z]/.test(tag.tagName.getText())) continue;
    return attribute(tag, 'className')?.getText() ?? '';
  }
  return '';
}

describe('badges beside names', () => {
  it('are drawn by NameBadge or BadgedName, never by a page of its own', () => {
    const own = files.filter(({ name, text }) => !BARE.has(name) && /<(?:BadgeIcon|PremiumTick|PremiumCrown|PremiumArt|PremiumMark)\b/.test(text)).map(({ name }) => name);
    expect(own, 'Use NameBadge (or BadgedName) from components/app').toEqual([]);
  });

  it('keep the size and line they come with', () => {
    const wrong: string[] = [];
    for (const { name, text } of files) {
      if (BARE.has(name) || !/<(?:NameBadge|VerifiedBadge|NameBadgeStill)\b/.test(text)) continue;
      const file = ts.createSourceFile(name, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
      const visit = (node: ts.Node) => {
        if (ts.isJsxSelfClosingElement(node) && NAMED.has(node.tagName.getText())) {
          const centred = attribute(node, 'cardTarget') || attribute(node, 'artworkSize') || /self-center/.test(attribute(node, 'className')?.getText() ?? '');
          const row = rowAround(node);
          // In a centred row a lone badge has no line to stand on and drifts to the top.
          if (!centred && /\bflex\b|inline-flex/.test(row) && !/items-baseline/.test(row)) wrong.push(`${name}:${file.getLineAndCharacterOfPosition(node.pos).line + 1}`);
        }
        ts.forEachChild(node, visit);
      };
      visit(file);
    }
    expect(wrong, 'Put the name and its badge in an items-baseline row').toEqual([]);
  });

  it('are not nudged by a stylesheet or a class', () => {
    const nudged = files.filter(({ text }) => /\[data-(?:badge-playing|premium-mark|verified-badge|chat-pet)\][^"'`\s]*:-?(?:top|bottom|translate|mt|mb)/.test(text)).map(({ name }) => name);
    const sheets = readdirSync(SRC, { recursive: true, encoding: 'utf8' }).filter((name) => name.endsWith('.css'))
      .filter((name) => [...readFileSync(join(SRC, name), 'utf8').matchAll(/\[data-(?:badge-icon|badge-playing|premium-mark|verified-badge|chat-pet)[^{}]*\{([^}]*)\}/g)]
        .some(([, body]) => /(?:^|[;\s])(?:top|bottom|transform|translate|width|height|margin[\w-]*|vertical-align)\s*:/.test(body)));
    expect([...nudged, ...sheets.map((name) => relative(SRC, join(SRC, name)))]).toEqual([]);
  });
});

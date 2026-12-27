import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

// The light themes repaint black fills as page white. A see-through black laid
// over a picture (locked, busy, play) then hid the picture, and the dim behind a
// small sheet hid the panel under it. `data-keep-dark` keeps a cover dark with
// its white words, `data-dim` gives a dim its light-theme shade.
const KEPT = /^data-(keep-dark|dim|media-full|feed-video-frame|edit-post-scrim)$/;
// Drawn outside the app's root, a picture's own backing, and a loading page with nothing under it.
const FINE = ['badge-showcase/BadgeShowcaseHost.tsx', 'pages/app/FeaturesPage.tsx', 'studio/Model3dViewer.tsx'];

const files = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
  const path = join(dir, entry.name);
  if (entry.isDirectory()) return entry.name === 'test' ? [] : files(path);
  return /(?<!\.test)\.tsx$/.test(entry.name) ? [path] : [];
});

function bareCovers(path: string): string[] {
  const source = readFileSync(path, 'utf8');
  if (!/bg-black\/[1-9]/.test(source)) return [];
  const tree = ts.createSourceFile(path, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const found: string[] = [];
  const kept = (tag: ts.JsxOpeningLikeElement) => tag.attributes.properties.some(a => !!a.name && KEPT.test(a.name.getText()));
  const visit = (node: ts.Node, inside: boolean) => {
    const safe = inside || (ts.isJsxElement(node) && kept(node.openingElement));
    if ((ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) && !safe && !kept(node)) {
      const classes = node.attributes.properties.find(a => a.name?.getText() === 'className')?.getText() ?? '';
      if (/\babsolute\b/.test(classes) && /\binset-0\b/.test(classes) && /[\s"'`]bg-black\/[1-9]/.test(classes)) {
        found.push(`${path}:${tree.getLineAndCharacterOfPosition(node.getStart()).line + 1}`);
      }
    }
    ts.forEachChild(node, child => visit(child, safe));
  };
  visit(tree, false);
  return found;
}

describe('see-through covers', () => {
  it('stay see-through on the light themes', () => {
    const bare = files('src').filter(path => !FINE.some(end => path.endsWith(end))).flatMap(bareCovers);
    expect(bare).toEqual([]);
  }, 60_000);
});

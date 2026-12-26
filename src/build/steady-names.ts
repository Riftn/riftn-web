import { createHash } from 'node:crypto';
import path from 'node:path';

/**
 * Keeps what did not change in a release on the visitor's phone.
 *
 * The bundler names a file after its text, and the text holds the names of the
 * files it needs. One changed line therefore renamed the file, every file that
 * names it, and so on: a four-line change gave 189 of the 280 files Home needs
 * a new name, and with dozens of releases a day most visits downloaded the app
 * again.
 *
 * This runs last, on the written files (steady-names-plugin.ts). In them, the
 * changing part goes out of every name (`Home-x7k2.js` becomes `Home.js`), so a
 * file's text only changes with its own code. Then each file is named after its
 * final text, and index.html gets the list of those names
 * (src/boot/code-names.ts reads it).
 *
 * Naming files after what is really in them also covers build steps that
 * change a file after the bundler named it: the CDN keeps a name for a year,
 * so one name must never stand for two texts.
 */

const HASH_LENGTH = 8;
export const REFERENCE = /(\.\/|\bassets\/)([\w~.-]+\.(?:js|css))/g;
const HASHED = /^(.*)-[\w-]{8}(\.(?:js|css))$/;

export interface Chunk { type: string; moduleIds?: readonly string[]; viteMetadata?: { importedCss: Set<string> } }

export const hashOf = (text: string) => createHash('sha256').update(text).digest('base64url').slice(0, HASH_LENGTH);

/**
 * The short name of every file that can change with our own code. Two files
 * with the same first part are told apart by the first module in them (for a
 * stylesheet, in the file that brings it), which stays when others join.
 */
export function shortNames(bundle: Record<string, Chunk>, root: string): Map<string, string> {
  const first = (file: string) => {
    const chunk = bundle[file].type === 'chunk' ? bundle[file] : Object.values(bundle).find(({ viteMetadata }) => viteMetadata?.importedCss.has(file));
    return chunk?.moduleIds?.map(id => path.relative(root, id.replace(/^\0/, ''))).sort()[0] ?? file;
  };
  const groups = new Map<string, string[]>();
  for (const [name, chunk] of Object.entries(bundle)) {
    const parts = path.posix.dirname(name) === 'assets' && path.posix.basename(name).match(HASHED);
    // A worker or a file fetched by address is not imported: no list applies to it.
    if (!parts || (chunk.type !== 'chunk' && parts[2] !== '.css')) continue;
    const plain = parts[1] + parts[2];
    groups.set(plain, [...(groups.get(plain) ?? []), path.posix.basename(name)]);
  }
  const names = new Map<string, string>();
  for (const [plain, files] of groups) {
    for (const file of files) {
      names.set(file, files.length === 1 ? plain : plain.replace(/(\.\w+)$/, `.${hashOf(first(`assets/${file}`)).slice(0, 5)}$1`));
    }
  }
  if (new Set(names.values()).size !== names.size) throw new Error('[steady-names] two files share a short name');
  return names;
}

/** Up to this many files may name a library in full. */
const FEW = 3;

export interface NamedFiles {
  /** New name and text of every file, by its old name. */
  files: Map<string, { name: string; text: string }>;
  /** Full name of every file the list holds, by its short name. */
  list: Map<string, string>;
}

/**
 * Names every file after its final text.
 *
 * A library few files need keeps its full name in them and stays out of the
 * list, which every page load carries: it only changes when we update it or
 * use another part of it. The ones many files need (React, the icons) are in
 * the list, or one more icon would rename every file that has any.
 */
export function nameByText(texts: Map<string, string>, short: Map<string, string>, isLibrary: (file: string) => boolean): NamedFiles {
  const files: NamedFiles['files'] = new Map();
  const list = new Map<string, string>();
  const needs = new Map([...short.keys()].map(file =>
    [file, new Set([...texts.get(file)!.matchAll(REFERENCE)].map(m => m[2]).filter(name => name !== file && short.has(name)))]));
  const neededBy = new Map<string, number>();
  for (const names of needs.values()) for (const name of names) neededBy.set(name, (neededBy.get(name) ?? 0) + 1);
  const finish = (file: string, listed: boolean) => {
    const text = texts.get(file)!.replace(REFERENCE, (all, start, name) => start + (files.get(name)?.name ?? short.get(name) ?? name));
    const plain = short.get(file)!;
    const name = plain.replace(/(\.\w+)$/, `-${hashOf(text)}$1`);
    if (listed) list.set(plain, name);
    return { name, text };
  };
  // Such a library's text holds the full names of the ones it needs, so those
  // go first. The few that need each other in a circle are in the list too.
  let left = [...short.keys()].filter(file => isLibrary(file) && (neededBy.get(file) ?? 0) <= FEW);
  const libraries = new Set(left);
  for (;;) {
    const next = left.filter(file => [...needs.get(file)!].every(name => !libraries.has(name) || files.has(name)));
    if (!next.length) break;
    for (const [file, named] of next.map(file => [file, finish(file, false)] as const)) files.set(file, named);
    left = left.filter(file => !files.has(file));
  }
  const rest = [...short.keys()].filter(file => !files.has(file));
  for (const [file, named] of rest.map(file => [file, finish(file, true)] as const)) files.set(file, named);
  return { files, list };
}

/** The call that hands the list to the page (`__codeNames` in src/boot/code-names.ts). */
export function listScript(list: Map<string, string>, id: string): string {
  const of = (type: string) => [...list.keys()].filter(name => name.endsWith(type)).sort();
  const [scripts, styles] = [of('.js'), of('.css')];
  const hashes = [...scripts, ...styles].map(name => list.get(name)!.slice(0, -path.extname(name).length).slice(-HASH_LENGTH)).join('');
  const names = (files: string[]) => JSON.stringify(files.map(name => name.slice(0, -path.extname(name).length)).join());
  return `<script data-code-names>__codeNames(${names(scripts)},${names(styles)},"${hashes}","${id}")</script>`;
}

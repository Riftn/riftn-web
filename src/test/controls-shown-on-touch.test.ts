import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * A button that only shows under a mouse can never be seen on a phone. Every
 * one of them says what a touch screen gets: shown, or a phone-sized rule.
 */
const files = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
  const path = join(dir, entry.name);
  return entry.isDirectory() ? files(path) : /(?<!\.test)\.tsx$/.test(path) ? [path] : [];
});

const HIDDEN_UNTIL_HOVER = /(?:^|\s)opacity-0\s[^"'`]*group-hover(?:\/[\w-]+)?:opacity-/;
const SAYS_TOUCH = /\[@media\(hover:none\)\]:|pointer-events-none/;

const BUTTON = /<(?:button|Button|KitButton)\b(?:[^>]|=>)*?className=(?:"([^"]*)"|\{`([^`]*)`\}|\{cn\(([^)]*)\))/g;
const unseen = (code: string) => [...code.matchAll(BUTTON)].filter(match => {
  const classes = match[1] ?? match[2] ?? match[3] ?? '';
  return HIDDEN_UNTIL_HOVER.test(classes) && !SAYS_TOUCH.test(classes);
});

describe('buttons a touch screen can see', () => {
  it('knows a hidden one when it sees it', () => {
    expect(unseen('<button onClick={() => go()} className="p-1 opacity-0 group-hover:opacity-100">')).toHaveLength(1);
    expect(unseen('<button className="p-1 opacity-0 group-hover:opacity-100 [@media(hover:none)]:opacity-100">')).toHaveLength(0);
  });

  it('never hides a button until a mouse is over its row', () => {
    const hidden = files(join(process.cwd(), 'src')).flatMap(path =>
      unseen(readFileSync(path, 'utf8')).map(match => `${path.replace(process.cwd(), '')}: ${match[0].slice(0, 60)}`));
    expect(hidden).toEqual([]);
  });
});

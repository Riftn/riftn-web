/**
 * The "New version available" toast says what changed in one plain line. That
 * line is made from commit messages, and releases reach production by several
 * routes that write their own ("Publish … updates through <sha>", "Check …
 * revision <sha>", "Merge branch …"). These helpers decide what is a sentence
 * for readers and what is only a label for us. Anything doubtful becomes '',
 * and the toast shows its translated generic line instead.
 *
 * Used by vite.config when a build is made and again by the client, so keep
 * this file free of imports.
 */

/** Release tooling, not a description of a change. */
const ROUTE_LABEL =
  /^(check|publish|update|deploy|release|sync|import|refresh|promote|bump)\b.*\b(revision|snapshot|client updates|updates through|version)\b|^(merge|revert|wip|fixup!|squash!)\b/i;
/** A commit id: seven or more hex characters with both letters and digits, or a long run of either. */
const COMMIT_ID = /\b(?=[0-9a-f]*\d)(?=[0-9a-f]*[a-f])[0-9a-f]{7,40}\b|\b[0-9a-f]{12,40}\b/i;
/** Branches and folders: fix/some-name, src/lib. */
const BRANCH = /\b(feat|feature|fix|hotfix|chore|release|checks?|public|refs|origin|src)\/\S/i;
/** Code names and unfilled placeholders: snake_case, toasts.refresh, {{count}}, ${id}, [object Object]. */
const CODE = /\w_\w|\{\{|\$\{|\[object |=>|\b(undefined|null|NaN)\b|\b[a-z]\w*\.(?!(?:com|io|app|eth|org|net)\b)[a-z]\w*/;

export function isReaderNote(note: string): boolean {
  const line = note.trim();
  if (line.length < 4 || /lovable/i.test(line)) return false;
  if (!/\s/.test(line) && /[^\p{L}\p{M}]/u.test(line)) return false;
  return !ROUTE_LABEL.test(line) && !COMMIT_ID.test(line) && !BRANCH.test(line) && !CODE.test(line);
}

/** Changes we never describe in public: a safety fix's title says where the hole is. */
const UNNAMED =
  /secur|vulnerab|exploit|\bxss\b|csrf|inject|bypass|\bleak|spoof|hijack|credential|password|secret|private key|\babuse|\bfraud|\bspam|rate.?limit|\badmins?\b|moderator|back-?end|\bserver\b|database|\bagents?\b|swarm|\bprompt|\bai\b/i;

/** One merge title as a reader should see it, or '' when it should not be shown. */
export function cleanTitle(title: string): string {
  const line = title
    .split('\n')[0]
    .replace(/\s*\(#\d+\)/g, '')
    .replace(/^(feat|fix|chore|docs|refactor|perf|style|test|build|ci)(\([^)]*\))?!?:\s+/i, '')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/\.$/, '');
  if (!isReaderNote(line) || UNNAMED.test(line)) return '';
  return line[0].toUpperCase() + line.slice(1);
}

/** One line in a toast: longer text would push Refresh off a phone screen. */
const MAX_NOTE = 140;

/**
 * The toast line for a release, from its commit message.
 *
 * A release that carries several merges lists them in its body, newest first,
 * one "What changed: <title>" per line. Those win over the subject, and as many
 * as fit are shown. Otherwise the subject is used if it reads as a sentence.
 */
export function releaseNote(subject: string, body = ''): string {
  const listed = [...body.matchAll(/^What changed:[ \t]*(.+)$/gim)].map((match) => cleanTitle(match[1]));
  const titles = [...new Set((listed.length ? listed : [cleanTitle(subject)]).filter(Boolean))];
  if (!titles.length) return '';
  let note = titles[0].length > MAX_NOTE ? `${titles[0].slice(0, MAX_NOTE - 1).trimEnd()}…` : titles[0];
  for (const title of titles.slice(1)) {
    if (note.length + title.length + 2 <= MAX_NOTE) note += `. ${title}`;
  }
  return note;
}

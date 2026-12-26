import type { ApiCommentResponse as TipRow } from './api/dehub';
import { personName } from './person-name';

function withheld(source: unknown): boolean {
  if (!source || typeof source !== 'object') return false;
  const flags = source as Record<string, unknown>;
  if ([flags.username, flags.displayName].some(value =>
    typeof value === 'string' && /^@?anonymous$/i.test(value.trim()))) return true;
  return !!(flags.anonymous || flags.isAnonymous || flags.isPrivate || flags.private || flags.hiddenByCreator ||
    flags.notFound || flags.youBlocked || flags.blockedYou || flags.isBlocked || flags.hideBadgeAndBalance);
}

// Only the public byline of a published tip message can supply a name.
// Never resolve a payment address or use the creator's earnings list.
export function publicTipNames(rows: TipRow[]): string[] {
  const names = new Set<string>();
  for (const row of rows) {
    if (row.parentId != null || !row.content?.trim() || !row.tip || !(row.tip.amount > 0)) continue;
    const { meta, account } = row as TipRow & { meta?: unknown; account?: unknown };
    if ([row, row.tip, meta, account, row.user, row.writor].some(withheld)) continue;
    const author = row.writor;
    if (!author) continue;
    const name = personName({ displayName: author.displayName, username: author.username }, '');
    if (name) names.add(name);
  }
  return [...names];
}

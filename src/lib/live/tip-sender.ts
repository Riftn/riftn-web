import { personName, type PersonLike } from '../person-name';

type TipIdentity = PersonLike & { anonymous?: unknown; isAnonymous?: unknown };

/** A display name from either source outranks a handle. Never use a wallet as a name. */
export function tipSender(account?: TipIdentity, meta?: TipIdentity, ...events: (TipIdentity | undefined)[]) {
  if ([account, meta, ...events].some(source => source?.anonymous === true || source?.isAnonymous === true)) {
    return { anonymous: true, username: undefined, displayName: undefined };
  }
  const displayName = personName({ displayName: account?.displayName }, '')
    || personName({ displayName: meta?.displayName }, '') || undefined;
  // StreamActivity.username doubles as the label for existing chat consumers.
  const username = displayName || personName({ username: account?.username }, '')
    || personName({ username: meta?.username }, '') || undefined;
  return { displayName, username };
}

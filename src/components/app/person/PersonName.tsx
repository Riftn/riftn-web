import { usePersonHandle, usePersonName } from '@/hooks/use-person-name';
import type { PersonLike } from '@/lib/person-name';

interface Props {
  address?: string | null;
  person?: PersonLike | null;
  /** Show "@username" instead of the display name. */
  handle?: boolean;
  fallback?: string;
}

/** A person's name (or @handle) from whatever the row has, looked up by address when the row has no name. */
export function PersonName({ address, person, handle, fallback }: Props) {
  return <>{handle ? <PersonHandleText address={address} person={person} /> : <PersonNameText address={address} person={person} fallback={fallback} />}</>;
}

function PersonNameText({ address, person, fallback }: Props) {
  return <>{usePersonName(address, person, fallback)}</>;
}

function PersonHandleText({ address, person }: Props) {
  return <>{usePersonHandle(address, person)}</>;
}

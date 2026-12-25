import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { isAssistantHandle, profilePath } from '@/lib/profile-path';

interface FacePerson {
  address?: string | null;
  username?: string | null;
}

/**
 * Makes someone's picture open their profile. With nobody to open it is just
 * the picture. Not for rows where a click on the whole row already means
 * something else, such as picking that person.
 */
export function ProfileFaceLink({ person, name, className = '', children }: {
  person: FacePerson | null | undefined;
  /** Said by screen readers. */
  name: string;
  className?: string;
  children: ReactNode;
}) {
  const username = person?.username?.trim().replace(/^@+/, '');
  const address = person?.address?.trim();
  if (!username && !address) return <>{children}</>;
  const to = username
    ? profilePath(username)
    : isAssistantHandle(address) ? profilePath(address) : `/app/profile?id=${address}`;
  return (
    <Link to={to} aria-label={name} className={`shrink-0 rounded-avatar ${className}`}>
      {children}
    </Link>
  );
}

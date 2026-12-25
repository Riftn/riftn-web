import { useTranslation } from 'react-i18next';
import { NameBadgeStill } from '@/components/app/NameBadgeStill';
import { useNameBadgeUrl } from '@/hooks/use-name-badge-url';
import type { StoredProfile } from '@/lib/profiles';

export function SavedProfileName({ profile, rows, className }: {
  profile: StoredProfile;
  rows: readonly StoredProfile[];
  className?: string;
}) {
  const { t } = useTranslation();
  // Two Google accounts can carry the same saved name and handle. Keep
  // both selectable and distinguish them even if their photos match.
  const label = profile.name || profile.username || t('nav.profile');
  const ambiguous = rows.some(other =>
    other.id !== profile.id &&
    (other.username ?? '').trim().toLowerCase() === (profile.username ?? '').trim().toLowerCase() &&
    (other.name || other.username || t('nav.profile')).trim().toLowerCase() === label.trim().toLowerCase(),
  );
  const address = profile.team?.actor || profile.address;
  const badge = useNameBadgeUrl({
    address,
    hidden: profile.hideBadgeAndBalance !== false,
    badgeBalance: profile.badgeBalance,
    badgeLock: profile.badgeLock,
    username: profile.username,
  });
  return (
    <span className={`flex min-w-0 items-baseline gap-1 ${className ?? ''}`}>
      <span className="truncate">{label}</span>
      <NameBadgeStill src={badge} />
      {ambiguous && (
        <span className="shrink-0 text-xs font-normal text-zinc-400" dir="ltr">
          {address.slice(0, 6)}…{address.slice(-4)}
        </span>
      )}
    </span>
  );
}

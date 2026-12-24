import { useTranslation } from 'react-i18next';
import { useBadgeVisual } from '@/hooks/use-badge-balance';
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
  const { url, name } = useBadgeVisual({
    badgeBalance: profile.badgeBalance,
    badgeLock: profile.badgeLock,
    username: profile.username,
  });
  return (
    <span className={`flex min-w-0 items-center gap-1 ${className ?? ''}`}>
      <span className="truncate">{label}</span>
      {profile.hideBadgeAndBalance === false && url && (
        <img src={url} alt={name ?? ''} className="size-[1em] shrink-0 object-contain" />
      )}
      {ambiguous && (
        <span className="shrink-0 text-xs font-normal text-zinc-400" dir="ltr">
          {address.slice(0, 6)}…{address.slice(-4)}
        </span>
      )}
    </span>
  );
}

import { useQuery } from '@tanstack/react-query';
import { ChevronRight } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import VolumeX from '@/components/ui/cut-icons/mute';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { BadgedName } from '@/components/app/BadgedName';
import { LoadFailed } from '@/components/app/LoadFailed';
import { ProfileFaceLink } from '@/components/app/ProfileFaceLink';
import { PageRowsLoading } from '@/components/app/page-kit/PageRowsLoading';
import { useAuth } from '@/contexts/AuthContext';
import { HIDDEN_PEOPLE_KEY } from '@/hooks/use-person-view';
import { getHiddenPeople } from '@/lib/api/dehub/person-view';
import { openHidePerson } from '@/lib/hide-person';
import { buildAvatarUrl } from '@/lib/media-url';
import { personName } from '@/lib/person-name';
import { SETTINGS_HEADING_CLASS } from './SettingsRow';

/**
 * Settings > Privacy: everyone you hide something of, or something from, muted
 * people included. Each opens the same sheet as the Hide row in the menus.
 * Notification-only mutes live under Notifications (MutedNotificationAccounts).
 */
export function MutedUsersSection() {
  const { t } = useTranslation();
  const { isAuthenticated, walletAddress } = useAuth();
  const { data: people = [], isLoading, isLoadingError, refetch } = useQuery({
    queryKey: [HIDDEN_PEOPLE_KEY, walletAddress?.toLowerCase()],
    queryFn: getHiddenPeople,
    enabled: isAuthenticated,
    staleTime: 60_000,
  });
  if (!isAuthenticated) return null;

  return (
    <div>
      <h3 className={SETTINGS_HEADING_CLASS}>
        <VolumeX className="size-4" />
        {t('hidePerson.list', { defaultValue: 'Hidden and muted' })}
      </h3>
      {isLoading ? (
        <PageRowsLoading rows={2} />
      ) : isLoadingError ? (
        <LoadFailed onRetry={refetch} />
      ) : people.length === 0 ? (
        <p className="py-2 text-sm text-zinc-500">{t('hidePerson.nobody', { defaultValue: 'Nobody' })}</p>
      ) : (
        <div className="divide-y divide-white/10">
          {people.map((person) => {
            const name = personName(person);
            return (
              <div key={person.address} className="flex items-center">
                <ProfileFaceLink person={person} name={name}>
                  <Avatar className="size-9">
                    <AvatarImage src={person.avatarImageUrl ? buildAvatarUrl(person.address, person.avatarImageUrl, 80) : undefined} />
                    <AvatarFallback className="bg-zinc-700 text-xs text-white">{name[0]?.toUpperCase() || '?'}</AvatarFallback>
                  </Avatar>
                </ProfileFaceLink>
                <button
                  type="button"
                  aria-label={`${t('hidePerson.change', { defaultValue: 'Change' })} ${name}`}
                  onClick={() => openHidePerson({ address: person.address, name })}
                  className="flex min-w-0 flex-1 items-center gap-3 py-3 pl-3 text-left"
                >
                  <div className="min-w-0 flex-1">
                    <BadgedName address={person.address} lookupId={person.address} username={person.username} className="text-sm font-medium text-white">{name}</BadgedName>
                    {person.username && <p className="truncate text-xs text-zinc-500">@{person.username.replace(/^@+/, '')}</p>}
                  </div>
                  <ChevronRight className="size-4 shrink-0 text-zinc-500 rtl:rotate-180" />
                </button>
              </div>
            );
          })}
        </div>
      )}
      <p className="mt-3 text-xs text-zinc-500">{t('mutedPosts.alertsLink', 'Muted notifications are under Notifications.')}</p>
    </div>
  );
}

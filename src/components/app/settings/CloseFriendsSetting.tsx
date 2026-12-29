import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { ChevronRight, Star } from 'lucide-react';
import { toast } from 'sonner';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle } from '@/components/ui/drawer';
import { Input } from '@/components/ui/input';
import { BadgedName } from '@/components/app/BadgedName';
import { PageRowsLoading } from '@/components/app/page-kit/PageRowsLoading';
import { ProfileFaceLink } from '@/components/app/ProfileFaceLink';
import { useCloseFriends } from '@/components/app/stories/useCloseFriends';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import type { DeHubUser } from '@/lib/api/dehub';
import { searchUsersForDM } from '@/lib/api/dehub/dm';
import { buildAvatarUrl } from '@/lib/media-url';
import { personName } from '@/lib/person-name';
import { cn } from '@/lib/utils';
import { SETTINGS_FIELD_CLASS, SettingsButton, SettingsRow } from './SettingsRow';

const MOST = 500;
const NOBODY: DeHubUser[] = [];
const sameWallet = (a: DeHubUser, b: DeHubUser) => a.address?.toLowerCase() === b.address?.toLowerCase();

/**
 * Settings > Privacy > Close friends: the same list a story's audience uses,
 * so it can be kept without starting a story. Typing finds people to add.
 */
export function CloseFriendsSetting() {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const { closeFriends, changeCloseFriends } = useCloseFriends(open, () =>
    toast.error(t('common.somethingWentWrong', { defaultValue: 'Something went wrong' })),
  );
  const query = input.trim().replace(/^@/, '');
  const debounced = useDebouncedValue(query, 250);
  const searching = query.length > 1;
  const { data: found = NOBODY, isFetching } = useQuery({
    queryKey: ['close-friends-search', debounced],
    queryFn: () => searchUsersForDM(debounced, 0, 12).then((result) => result.items),
    enabled: open && searching && query === debounced,
    staleTime: 30_000,
  });
  const friends = closeFriends ?? NOBODY;
  const loading = searching ? query !== debounced || isFetching : closeFriends === null;
  const people = searching ? found.filter((person) => person.address && person.username) : friends;

  return (
    <>
      <SettingsRow
        as="button"
        anchor="close-friends"
        icon={<Star />}
        title={t('stories.closeFriends', { defaultValue: 'Close friends' })}
        onClick={() => setOpen(true)}
        action={<ChevronRight className="size-5 text-zinc-500" />}
      />
      <Drawer open={open} onOpenChange={(next) => { setOpen(next); if (!next) setInput(''); }}>
        <DrawerContent column glass className="max-h-[90vh] max-h-[90dvh]">
          <DrawerHeader>
            <DrawerTitle className="flex items-center gap-2">
              <Star className="size-4" />
              {t('stories.closeFriends', { defaultValue: 'Close friends' })}
            </DrawerTitle>
          </DrawerHeader>
          <div className="px-4 pb-3">
            <Input
              value={input}
              onChange={(event) => setInput(event.target.value)}
              placeholder={t('common.search', { defaultValue: 'Search' })}
              aria-label={t('common.search', { defaultValue: 'Search' })}
              className={cn(SETTINGS_FIELD_CLASS, 'text-base')}
            />
          </div>
          <div className="h-[50vh] overflow-y-auto px-4 pb-8">
            {loading ? (
              <PageRowsLoading rows={4} />
            ) : people.length === 0 && searching ? (
              <p className="py-2 text-sm text-zinc-500">{t('follow.noResults', { defaultValue: 'No results found' })}</p>
            ) : people.map((person) => {
              const name = personName(person);
              const added = friends.some((friend) => sameWallet(friend, person));
              const action = added ? t('common.remove', { defaultValue: 'Remove' }) : t('callList.add', { defaultValue: 'Add' });
              return (
                <div key={person.address} className="flex items-center justify-between gap-3 py-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <ProfileFaceLink person={person} name={name}>
                      <Avatar className="size-9">
                        <AvatarImage src={person.avatarImageUrl ? buildAvatarUrl(person.address!, person.avatarImageUrl, 80) : undefined} />
                        <AvatarFallback className="bg-zinc-700 text-xs text-white">{name[0]?.toUpperCase() || '?'}</AvatarFallback>
                      </Avatar>
                    </ProfileFaceLink>
                    <div className="min-w-0">
                      <BadgedName address={person.address} username={person.username} className="text-sm font-medium text-white">{name}</BadgedName>
                      <p className="truncate text-xs text-zinc-500">@{person.username}</p>
                    </div>
                  </div>
                  <SettingsButton
                    aria-label={`${action} ${name}`}
                    disabled={closeFriends === null || (!added && friends.length >= MOST)}
                    onClick={() => changeCloseFriends(added ? friends.filter((friend) => !sameWallet(friend, person)) : [...friends, person])}
                  >{action}</SettingsButton>
                </div>
              );
            })}
          </div>
        </DrawerContent>
      </Drawer>
    </>
  );
}

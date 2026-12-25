import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronDown, Loader2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import Close from '@/components/ui/cut-icons/close';
import Search from '@/components/ui/cut-icons/search';
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle, DrawerTrigger } from '@/components/ui/drawer';
import { Input } from '@/components/ui/input';
import { useAuth } from '@/contexts/AuthContext';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { useDmSettings, type WhoCanCall } from '@/hooks/use-dm-settings';
import { changeCallList, getCallList, type CallListPerson } from '@/lib/api/dehub/call-privacy';
import { personName } from '@/lib/person-name';
import { cn } from '@/lib/utils';
import { ChoiceDot } from './ChoiceDot';
import { SETTINGS_CONTROL_CLASS, SETTINGS_FIELD_CLASS } from './SettingsRow';
import { ProfileFaceLink } from '@/components/app/ProfileFaceLink';

/** "Who can call me": the value on the row, and the sheet that changes it. */
export function CallAccessSetting() {
  const { t } = useTranslation();
  const { whoCanCall, updateWhoCanCall, isUpdating } = useDmSettings();
  const { walletAddress, isAuthenticated } = useAuth();
  const [open, setOpen] = useState(false);
  const list = useQuery({
    queryKey: ['call-list', walletAddress],
    queryFn: getCallList,
    enabled: isAuthenticated && !!walletAddress && whoCanCall === 'chosen',
  });
  const options: { value: WhoCanCall; label: string; help: string }[] = [
    { value: 'everyone', label: t('settings.everyone', 'Everyone'), help: t('settings.callsEveryoneHelp', 'Anyone can call you') },
    { value: 'following', label: t('settings.callsFollowing', 'People I follow'), help: t('settings.callsFollowingHelp', 'Only people you follow can call you') },
    { value: 'chosen', label: t('callList.chosen', 'Only people I choose'),
      help: list.data?.length ? t('callList.total', { defaultValue: '{{total}} chosen', total: list.data.length }) : t('callList.chosenHelp', 'Only the people on your list can call you') },
    { value: 'nobody', label: t('settings.callsNobody', 'Nobody'), help: t('settings.callsNobodyHelp', 'Nobody can call you') },
  ];
  const title = t('settings.whoCanCall', 'Who can call me');

  return (
    <Drawer open={open} onOpenChange={setOpen}>
      <DrawerTrigger asChild>
        <button type="button" className={cn(SETTINGS_CONTROL_CLASS, 'flex min-w-[6.5rem] max-w-[10rem] items-center justify-between gap-2 sm:max-w-[14rem]')}>
          {/* The full option name is too long for the pill on a phone. */}
          <span className="min-w-0 truncate">{whoCanCall === 'chosen' ? t('callList.heading', 'People I chose') : options.find(option => option.value === whoCanCall)?.label}</span>
          <ChevronDown className="size-4 shrink-0 text-zinc-500" aria-hidden="true" />
        </button>
      </DrawerTrigger>
      <DrawerContent column glass className="max-h-[90dvh] border-t border-white/10">
        <DrawerHeader className="pb-2 text-start"><DrawerTitle className="text-white">{title}</DrawerTitle></DrawerHeader>
        <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-6 scrollbar-hide">
          <div role="radiogroup" aria-label={title} className="divide-y divide-white/10">
            {options.map(option => (
              <button key={option.value} type="button" role="radio" aria-checked={whoCanCall === option.value}
                disabled={isUpdating} onClick={() => { if (option.value !== whoCanCall) updateWhoCanCall(option.value); }}
                className="flex min-h-14 w-full items-center gap-3 py-2.5 text-start">
                <span className="min-w-0 flex-1">
                  <span className="block font-medium leading-5 text-white">{option.label}</span>
                  <span className="mt-0.5 block text-sm leading-5 text-zinc-400">{option.help}</span>
                </span>
                <ChoiceDot on={whoCanCall === option.value} />
              </button>
            ))}
          </div>
          {whoCanCall === 'chosen' && <CallList people={list.data ?? []} loading={list.isLoading} failed={list.isError} retry={() => void list.refetch()} />}
        </div>
      </DrawerContent>
    </Drawer>
  );
}

function CallList({ people, loading, failed, retry }: { people: CallListPerson[]; loading: boolean; failed: boolean; retry: () => void }) {
  const { t } = useTranslation();
  const { walletAddress } = useAuth();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const term = search.trim().replace(/^@/, '').toLowerCase();
  const settled = useDebouncedValue(term, 250);
  const searching = term.length >= 2;
  const matches = useQuery({
    queryKey: ['call-list-search', walletAddress, settled],
    queryFn: async (): Promise<CallListPerson[]> => {
      const { searchUsers } = await import('@/lib/api/dehub');
      const { data } = await searchUsers({ q: settled, limit: 20 });
      return (data ?? []).flatMap(({ address, username, displayName, avatarImageUrl }) =>
        address && address.toLowerCase() !== walletAddress?.toLowerCase() ? [{ address, username, displayName, avatarImageUrl }] : []);
    },
    enabled: searching && settled === term,
  });
  const change = useMutation({
    mutationFn: async ({ person, add }: { person: CallListPerson; add: boolean }) => {
      await changeCallList(person.address, add);
      const key = ['call-list', walletAddress];
      await queryClient.cancelQueries({ queryKey: key });
      queryClient.setQueryData<CallListPerson[]>(key, previous => {
        const rest = (previous ?? []).filter(item => item.address.toLowerCase() !== person.address.toLowerCase());
        return add ? [person, ...rest] : rest;
      });
    },
    onSuccess: (_, { add }) => { if (add) setSearch(''); },
    onError: () => toast.error(t('callList.failed', "Couldn't update your list. Try again.")),
  });

  const chosen = new Set(people.map(person => person.address.toLowerCase()));
  const rows = searching ? matches.data ?? [] : people;
  const label = t('callList.search', 'Search people to add');
  const waiting = searching ? !matches.data && !matches.isError : loading;
  const broken = searching ? matches.isError : failed;

  return (
    <section className="mt-5">
      <h3 className="mb-2 text-sm font-medium text-zinc-400">{t('callList.heading', 'People I chose')}</h3>
      <div className="relative mb-2">
        <Search className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-zinc-400" aria-hidden="true" />
        <Input type="search" value={search} onChange={event => setSearch(event.target.value)} aria-label={label} placeholder={label}
          autoComplete="off" className={cn(SETTINGS_FIELD_CLASS, 'w-full ps-9')} />
      </div>
      {waiting ? (
        <div className="flex justify-center py-6"><Loader2 className="size-5 animate-spin text-zinc-500" /></div>
      ) : broken ? (
        <div className="flex flex-col items-center gap-2 py-6 text-sm text-zinc-400">
          {t('common.failedToLoad', 'Failed to load')}
          <Button type="button" variant="outline" size="sm" className={SETTINGS_CONTROL_CLASS} onClick={() => { if (searching) void matches.refetch(); else retry(); }}>
            {t('common.retry', 'Retry')}
          </Button>
        </div>
      ) : rows.length === 0 ? (
        <p role="status" className="py-6 text-center text-sm text-zinc-400">
          {searching ? t('settings.freeDmNoMatches', 'No matching users.') : t('callList.empty', 'Nobody can call you yet. Search for someone to add.')}
        </p>
      ) : (
        <ul className="divide-y divide-white/10">
          {rows.map(person => {
            const name = personName(person);
            const on = chosen.has(person.address.toLowerCase());
            const picture = person.avatarImageUrl && (person.avatarImageUrl.startsWith('http') ? person.avatarImageUrl : `https://cdn.dehub.io/${person.avatarImageUrl}`);
            const busy = change.isPending && change.variables?.person.address === person.address;
            return (
              <li key={person.address} className="flex min-h-14 items-center gap-3 py-2">
                <ProfileFaceLink person={person} name={name}>
                  <Avatar className="size-9">
                    {picture && <AvatarImage src={picture} />}
                    <AvatarFallback className="bg-zinc-700 text-sm text-white">{name.charAt(0).toUpperCase()}</AvatarFallback>
                  </Avatar>
                </ProfileFaceLink>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-white">{name}</p>
                  {person.username && <p className="truncate text-xs text-zinc-400">@{person.username}</p>}
                </div>
                {searching && !on ? (
                  <Button type="button" variant="outline" size="sm" className={SETTINGS_CONTROL_CLASS} loading={busy} disabled={change.isPending}
                    onClick={() => change.mutate({ person, add: true })}>{t('callList.add', 'Add')}</Button>
                ) : (
                  <button type="button" disabled={change.isPending} onClick={() => change.mutate({ person, add: false })}
                    aria-label={t('callList.remove', { defaultValue: 'Remove {{name}}', name })}
                    className="-me-2 grid size-11 shrink-0 place-items-center text-zinc-400 disabled:opacity-45 [@media(hover:hover)]:hover:text-white">
                    {busy ? <Loader2 className="size-4 animate-spin" /> : <Close className="size-4" />}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

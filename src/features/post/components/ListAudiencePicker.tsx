import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import Plus from '@/components/ui/cut-icons/add';
import Search from '@/components/ui/cut-icons/search';
import X from '@/components/ui/cut-icons/close';
import { AppState } from '@/components/app/AppState';
import { LoadFailed } from '@/components/app/LoadFailed';
import { MessagePickTick } from '@/components/app/chat/MessageSelectBar';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Drawer, DrawerContent, DrawerTitle } from '@/components/ui/drawer';
import { Skeleton } from '@/components/ui/skeleton';
import { useAuth } from '@/contexts/AuthContext';
import { FAVORITES_GROUP_ID } from '@/hooks/use-follow-groups';
import { useListPeople } from '@/hooks/use-network-people';
import { useFollowGroupList } from '@/lib/follow-groups';
import { formatCount } from '@/lib/format-count';
import { listReach, toggleList, type ListAudience } from '@/lib/post-lists';
import { cn } from '@/lib/utils';

const CHIP = 'inline-flex max-w-full items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium transition-colors';

/** "247 people": how many the post reaches. */
export function useListReach(audience: ListAudience): string {
  const { t } = useTranslation();
  const { walletAddress } = useAuth();
  const groups = useFollowGroupList();
  const picked = useMemo(() => groups.filter(g => audience.lists.includes(g.id)), [groups, audience.lists]);
  const people = useListPeople(walletAddress, picked);
  const out = new Set(audience.except.map(p => p.address));
  // The lists as saved answer at once; their rows leave out people you no longer follow.
  const n = people.complete
    ? people.users.filter(u => !out.has(u.address.toLowerCase())).length
    : listReach(audience, groups, walletAddress).length;
  return t('network.peopleCount', { count: n, n: formatCount(n) });
}

/** Under "Who can see this": which lists the post goes to, and who is left out. */
export function ListAudiencePicker({ value, onChange }: { value: ListAudience; onChange: (value: ListAudience) => void }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const groups = useFollowGroupList();
  const [excepting, setExcepting] = useState(false);

  if (!groups.length) {
    return (
      <div className="flex flex-wrap items-center gap-2 text-xs text-white/70">
        <span>{t('postVisibility.noLists', 'You have no lists yet')}</span>
        <button type="button" onClick={() => navigate('/app/friends?tab=lists')} className={cn(CHIP, 'bg-white/10 text-white hover:bg-white/15')}>
          {t('postVisibility.makeList', 'Make a list')}
        </button>
      </div>
    );
  }

  return (
    <div data-list-audience className="space-y-2">
      <div role="group" aria-label={t('network.lists', 'Lists')} className="flex flex-wrap gap-1.5">
        {groups.map(group => {
          const on = value.lists.includes(group.id);
          return (
            <button key={group.id} type="button" role="checkbox" aria-checked={on} onClick={() => onChange(toggleList(value, group.id))}
              className={cn(CHIP, on ? 'bg-white text-black' : 'bg-white/10 text-white hover:bg-white/15')}>
              {group.id === FAVORITES_GROUP_ID ? t('network.favorites', 'Favorites') : group.name}
            </button>
          );
        })}
      </div>
      {value.lists.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs text-white/70">{t('postVisibility.except', 'Except')}</span>
          {value.except.map(person => (
            <button key={person.address} type="button" aria-label={t('postVisibility.letBackIn', { name: person.name, defaultValue: 'Stop leaving out {{name}}' })}
              onClick={() => onChange({ ...value, except: value.except.filter(p => p.address !== person.address) })}
              className={cn(CHIP, 'bg-white/10 text-white hover:bg-white/15')}>
              <span className="truncate">{person.name}</span>
              <X className="h-3 w-3 shrink-0" />
            </button>
          ))}
          <button type="button" aria-haspopup="dialog" onClick={() => setExcepting(true)} className={cn(CHIP, 'bg-white/10 text-white hover:bg-white/15')}>
            <Plus className="h-3 w-3 shrink-0" />
            {t('postVisibility.add', 'Add')}
          </button>
        </div>
      )}
      <ExceptSheet open={excepting} onOpenChange={setExcepting} value={value} onChange={onChange} />
    </div>
  );
}

function ExceptSheet({ open, onOpenChange, value, onChange }: {
  open: boolean; onOpenChange: (open: boolean) => void; value: ListAudience; onChange: (value: ListAudience) => void;
}) {
  const { t } = useTranslation();
  const { walletAddress } = useAuth();
  const groups = useFollowGroupList();
  const [query, setQuery] = useState('');
  const picked = useMemo(() => (open ? groups.filter(g => value.lists.includes(g.id)) : []), [open, groups, value.lists]);
  const people = useListPeople(walletAddress, picked);
  const q = query.trim().toLowerCase();
  const shown = people.users.filter(u => !q || u.displayName?.toLowerCase().includes(q) || u.username?.toLowerCase().includes(q));
  const out = new Set(value.except.map(p => p.address));

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent column glass hideHandle hideClose className="max-h-[90dvh]">
        <div className="flex items-center justify-between gap-3 px-4 pb-2 pt-4">
          <DrawerTitle className="text-base font-medium text-white">{t('postVisibility.exceptTitle', 'Who should not see it?')}</DrawerTitle>
          <button type="button" onClick={() => onOpenChange(false)} className="min-h-10 text-sm text-white/80 transition-colors hover:text-white">{t('common.done', 'Done')}</button>
        </div>
        <div className="relative mx-4 mb-2">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-white/60" />
          <input value={query} onChange={e => setQuery(e.target.value)} placeholder={t('network.searchPlaceholder', 'Search people')} aria-label={t('network.searchPlaceholder', 'Search people')}
            className="h-11 w-full rounded-xl border border-white/10 bg-white/5 pl-9 pr-3 text-base text-white outline-none placeholder:text-white/60" />
        </div>
        <div className="h-[50dvh] overflow-y-auto px-2 pb-6">
          {people.isLoading ? Array.from({ length: 6 }, (_, i) => (
            <div key={i} className="flex items-center gap-3 px-2 py-2">
              <Skeleton className="h-10 w-10 rounded-[20%]" />
              <div className="flex-1 space-y-1.5"><Skeleton className="h-3.5 w-32" /><Skeleton className="h-3 w-24" /></div>
            </div>
          )) : people.failed ? <LoadFailed icon="accounts" size="drawer" onRetry={people.retry} />
            : !shown.length ? <AppState icon="search" kind="search-empty" size="drawer" title={t('follow.noResults')} />
              : shown.map(person => {
                const address = person.address.toLowerCase();
                const name = person.displayName || person.username || t('follow.someone', 'this person');
                const ticked = out.has(address);
                return (
                  <button key={address} type="button" role="checkbox" aria-checked={ticked}
                    onClick={() => onChange({
                      ...value,
                      except: ticked ? value.except.filter(p => p.address !== address) : [...value.except, { address, name }],
                    })}
                    className="flex w-full items-center gap-3 rounded-xl px-2 py-2 text-start transition-colors aria-checked:bg-foreground/[0.07]">
                    <Avatar className="h-10 w-10">
                      <AvatarImage src={person.avatarUrl} alt="" />
                      <AvatarFallback>{name.charAt(0).toUpperCase()}</AvatarFallback>
                    </Avatar>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold text-white">{name}</span>
                      {person.username && <span className="block truncate text-xs text-white/60">@{person.username}</span>}
                    </span>
                    <MessagePickTick checked={ticked} />
                  </button>
                );
              })}
        </div>
      </DrawerContent>
    </Drawer>
  );
}

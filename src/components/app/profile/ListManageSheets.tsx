import { useRef, useState, type ComponentType } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import CameraIcon from '@/components/ui/cut-icons/camera';
import Check from '@/components/ui/cut-icons/check';
import CoinsIcon from '@/components/ui/cut-icons/coins';
import GameIcon from '@/components/ui/cut-icons/arcade';
import GemIcon from '@/components/ui/cut-icons/diamond';
import GiftIcon from '@/components/ui/cut-icons/gifts';
import HomeIcon from '@/components/ui/cut-icons/home';
import ImageIcon from '@/components/ui/cut-icons/images';
import LikeIcon from '@/components/ui/cut-icons/like';
import MusicIcon from '@/components/ui/cut-icons/music';
import PeopleIcon from '@/components/ui/cut-icons/communities';
import SaveIcon from '@/components/ui/cut-icons/save';
import Search from '@/components/ui/cut-icons/search';
import StarIcon from '@/components/ui/cut-icons/new-members';
import TrophyIcon from '@/components/ui/cut-icons/leaderboard';
import VideoIcon from '@/components/ui/cut-icons/video';
import WorkIcon from '@/components/ui/cut-icons/bounties';
import X from '@/components/ui/cut-icons/close';
import { AppState } from '@/components/app/AppState';
import { ButtonLoader } from '@/components/app/DeHubLoader';
import { BadgedName } from '@/components/app/BadgedName';
import { LoadFailed } from '@/components/app/LoadFailed';
import { PanelSheet } from '@/components/app/page-kit/PanelSheet';
import { PageRowsLoading } from '@/components/app/page-kit/PageRowsLoading';
import { uploadEventCover } from '@/components/app/events/event-cover';
import { FAVORITES_GROUP_ID, type FollowGroup } from '@/hooks/use-follow-groups';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { useNetworkPeople } from '@/hooks/use-network-people';
import { LIST_COLORS, LIST_ICONS, type ListColor, type ListIcon, type ListLook } from '@/lib/follow-group-looks';
import { formatCount } from '@/lib/format-count';
import { storageImage } from '@/lib/media-url';
import { personHandle, personName } from '@/lib/person-name';
import { cn } from '@/lib/utils';

const ICONS: Record<ListIcon, ComponentType<{ className?: string; style?: React.CSSProperties }>> = {
  people: PeopleIcon, star: StarIcon, music: MusicIcon, game: GameIcon, video: VideoIcon, camera: CameraIcon,
  work: WorkIcon, coins: CoinsIcon, gem: GemIcon, trophy: TrophyIcon, home: HomeIcon, gift: GiftIcon,
};

/** The square in front of a list: its cover, or its icon on its colour. */
export function ListTile({ id, look }: { id: string; look?: ListLook }) {
  const Icon = look?.icon ? ICONS[look.icon] : id === FAVORITES_GROUP_ID ? LikeIcon : SaveIcon;
  if (look?.cover) {
    return <img src={storageImage(look.cover, 120)} alt="" loading="lazy" className="h-9 w-9 shrink-0 rounded-[10px] object-cover" />;
  }
  if (!look?.color) {
    return <span className="flex h-9 w-9 shrink-0 items-center justify-center text-white"><Icon className="h-5 w-5" /></span>;
  }
  return (
    <span data-keep-dark data-list-tile className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px]" style={{ backgroundColor: LIST_COLORS[look.color] }}>
      <Icon className="h-5 w-5" style={{ color: '#fff' }} />
    </span>
  );
}

interface LookProps {
  group: FollowGroup;
  name: string;
  look?: ListLook;
  onChange: (patch: ListLook) => void;
  onClose: () => void;
}

/** Colour, icon and cover of a list. Each tap is saved at once. */
export function ListLookSheet({ group, name, look, onChange, onClose }: LookProps) {
  const { t } = useTranslation();
  const file = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const pick = async (picked?: File) => {
    if (!picked) return;
    setUploading(true);
    try {
      onChange({ cover: await uploadEventCover(picked, 'list-covers') });
    } catch {
      toast.error(t('events.coverUploadFailed'));
    } finally {
      setUploading(false);
    }
  };
  const heading = 'px-2 pb-2 pt-3 text-[13px] font-semibold text-zinc-400';
  const icons: (ListIcon | undefined)[] = [undefined, ...LIST_ICONS];
  const colors: (ListColor | undefined)[] = [undefined, ...(Object.keys(LIST_COLORS) as ListColor[])];
  return (
    <PanelSheet data-network-sheet="" title={name} onClose={onClose}>
      <p className={cn(heading, 'pt-1')}>{t('network.listCover')}</p>
      <div className="relative mx-2">
        <button
          type="button"
          disabled={uploading}
          onClick={() => file.current?.click()}
          aria-label={look?.cover ? t('events.changeCover') : t('events.addCoverPhoto')}
          className="flex h-24 w-full items-center justify-center overflow-hidden rounded-xl border border-white/10 text-white disabled:opacity-45 [@media(hover:hover)]:hover:bg-white/[0.04]"
        >
          {look?.cover
            ? <img src={storageImage(look.cover, 720)} alt="" className="h-full w-full object-cover" />
            : <span className="flex items-center gap-2 text-[14px] font-medium">{uploading ? <ButtonLoader /> : <ImageIcon className="h-5 w-5" />}{t('events.addCoverPhoto')}</span>}
        </button>
        {look?.cover && (
          <button
            type="button"
            data-on-media
            data-keep-dark
            disabled={uploading}
            onClick={() => onChange({ cover: undefined })}
            aria-label={t('events.removeCover')}
            title={t('events.removeCover')}
            className="absolute right-2 top-2 flex h-8 w-8 items-center justify-center rounded-lg text-white"
          >
            <X data-item-x className="h-4 w-4" />
          </button>
        )}
        <input ref={file} type="file" accept="image/*" className="hidden" onChange={(e) => { const [first] = e.target.files ?? []; e.target.value = ''; void pick(first); }} />
      </div>
      <p className={heading}>{t('network.listColor')}</p>
      <div role="radiogroup" aria-label={t('network.listColor')} className="grid grid-cols-9 gap-1 px-1">
        {colors.map((color, index) => {
          const on = look?.color === color;
          return (
            <button
              key={color ?? 'none'}
              type="button"
              role="radio"
              aria-checked={on}
              aria-label={color ? `${t('network.listColor')} ${index}` : t('network.noColor')}
              title={color ? undefined : t('network.noColor')}
              data-list-color={color ?? 'none'}
              onClick={() => onChange({ color })}
              className="flex h-10 items-center justify-center"
            >
              <span
                data-keep-dark={color ? '' : undefined}
                className={cn('flex h-8 w-8 items-center justify-center rounded-[10px]', !color && 'border border-white/20 text-white')}
                style={color ? { backgroundColor: LIST_COLORS[color] } : undefined}
              >
                {on && <Check className="h-4 w-4" style={color ? { color: '#fff' } : undefined} />}
              </span>
            </button>
          );
        })}
      </div>
      <p className={heading}>{t('network.listIcon')}</p>
      <div role="radiogroup" aria-label={t('network.listIcon')} className="grid grid-cols-7 gap-1 px-1 pb-2">
        {icons.map((icon, index) => {
          const Icon = icon ? ICONS[icon] : group.id === FAVORITES_GROUP_ID ? LikeIcon : SaveIcon;
          const on = look?.icon === icon;
          return (
            <button
              key={icon ?? 'usual'}
              type="button"
              role="radio"
              aria-checked={on}
              aria-label={`${t('network.listIcon')} ${index + 1}`}
              data-list-icon={icon ?? 'usual'}
              onClick={() => onChange({ icon })}
              className={cn('flex h-11 items-center justify-center rounded-[10px] border text-white [@media(hover:hover)]:hover:bg-white/[0.06]', on ? 'border-white/40 bg-white/[0.12]' : 'border-transparent')}
            >
              <Icon className="h-5 w-5" />
            </button>
          );
        })}
      </div>
    </PanelSheet>
  );
}

interface MergeProps {
  group: FollowGroup;
  groups: FollowGroup[];
  nameOf: (group: FollowGroup) => string;
  onMerge: (others: string[], removeOthers: boolean) => void;
  onClose: () => void;
}

/** Bring the people of other lists onto this one. */
export function MergeListsSheet({ group, groups, nameOf, onMerge, onClose }: MergeProps) {
  const { t } = useTranslation();
  const [picked, setPicked] = useState<string[]>([]);
  const [remove, setRemove] = useState(false);
  const others = groups.filter(g => g.id !== group.id);
  const row = 'flex min-h-[44px] w-full items-center gap-3 rounded-xl px-2 text-left text-[14px] font-medium text-white [@media(hover:hover)]:hover:bg-white/[0.06]';
  return (
    <PanelSheet
      data-network-sheet=""
      title={t('network.mergeTitle', { name: nameOf(group) })}
      onClose={onClose}
      footer={(
        <Button disabled={!picked.length} onClick={() => onMerge(picked, remove)} className="h-[42px] w-full text-[14px]">
          {t('network.mergeButton', { count: picked.length })}
        </Button>
      )}
    >
      <p className="px-2 pb-2 text-[13px] leading-[18px] text-zinc-400">{t('network.mergeHint', { name: nameOf(group) })}</p>
      <div role="group" className="flex flex-col">
        {others.map(other => {
          const on = picked.includes(other.id);
          return (
            <button key={other.id} type="button" role="checkbox" aria-checked={on} onClick={() => setPicked(on ? picked.filter(id => id !== other.id) : [...picked, other.id])} className={row}>
              <span aria-hidden data-tick data-state={on ? 'checked' : 'unchecked'} />
              <span className="min-w-0 flex-1 truncate">{nameOf(other)}</span>
              <span className="shrink-0 text-[12px] tabular-nums text-zinc-400">{formatCount(other.members.length)}</span>
            </button>
          );
        })}
      </div>
      <div className="mt-1 border-t border-white/10 pt-1">
        <button type="button" role="checkbox" aria-checked={remove} onClick={() => setRemove(v => !v)} className={row}>
          <span aria-hidden data-tick data-state={remove ? 'checked' : 'unchecked'} />
          <span className="min-w-0 flex-1">{t('network.mergeRemove')}</span>
        </button>
      </div>
    </PanelSheet>
  );
}

interface PeopleProps {
  group: FollowGroup;
  name: string;
  me: string;
  onSave: (add: string[], remove: string[]) => void;
  onClose: () => void;
}

/** Everyone you follow with a tick for who is on the list: change many, save once. */
export function ListPeopleSheet({ group, name, me, onSave, onClose }: PeopleProps) {
  const { t } = useTranslation();
  const [search, setSearch] = useState('');
  const query = useDebouncedValue(search.trim(), 250);
  const [changes, setChanges] = useState<Record<string, boolean>>({});
  const people = useNetworkPeople(me, me, { tab: 'following', sort: 'az', search: query }, true);
  const edits = Object.entries(changes);
  const toggle = (address: string) => setChanges(({ [address]: was, ...rest }) =>
    (was === undefined ? { ...rest, [address]: !group.members.includes(address) } : rest));
  return (
    <PanelSheet
      data-network-sheet=""
      title={name}
      onClose={onClose}
      className="h-[80%] md:h-[70%]"
      bodyClassName="flex-1"
      footer={(
        <Button
          disabled={!edits.length}
          onClick={() => onSave(edits.filter(([, on]) => on).map(([a]) => a), edits.filter(([, on]) => !on).map(([a]) => a))}
          className="h-[42px] w-full text-[14px]"
        >
          {edits.length ? t('network.saveChanges', { count: edits.length }) : t('common.save')}
        </Button>
      )}
    >
      <div className="sticky top-0 z-10 px-2 pb-2">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t('network.searchPlaceholder')}
            aria-label={t('network.searchPlaceholder')}
            className="h-10 w-full rounded-xl border border-white/10 bg-zinc-900 pl-9 pr-3 text-[16px] text-white placeholder:text-zinc-500 focus:outline-none focus-visible:ring-1 focus-visible:ring-white/30 md:text-sm"
          />
        </div>
      </div>
      {people.isLoading ? <PageRowsLoading rows={6} />
        : people.failed ? <LoadFailed icon="accounts" size="drawer" onRetry={() => void people.retry()} />
        : people.users.length === 0 ? <AppState icon="accounts" kind="empty" size="drawer" title={query ? t('follow.noResults') : t('network.followNobody')} />
        : (
          <div role="group" className="flex flex-col">
            {people.users.map(user => {
              const address = user.address.toLowerCase();
              const on = changes[address] ?? group.members.includes(address);
              return (
                <button key={address} type="button" role="checkbox" aria-checked={on} aria-label={personName(user)} data-list-person onClick={() => toggle(address)} className="flex min-h-[52px] items-center gap-3 rounded-xl px-2 text-left [@media(hover:hover)]:hover:bg-white/[0.05]">
                  <span aria-hidden data-tick data-state={on ? 'checked' : 'unchecked'} className="text-white" />
                  <Avatar className="h-9 w-9 shrink-0">
                    {user.avatarUrl ? <AvatarImage src={user.avatarUrl} alt="" /> : null}
                    <AvatarFallback className="bg-zinc-800 text-sm text-white">{(personName(user) || '?')[0].toUpperCase()}</AvatarFallback>
                  </Avatar>
                  <span className="min-w-0 flex-1">
                    <BadgedName address={user.address} verified={user.isVerified} badgeBalance={user.badgeBalance} badgeLock={user.badgeLock} username={user.username} className="block truncate text-[14px] font-semibold leading-5 text-white">{personName(user)}</BadgedName>
                    <span className="block truncate text-[13px] leading-5 text-zinc-400">{personHandle(user)}</span>
                  </span>
                </button>
              );
            })}
            {people.hasMore && (
              <Button variant="ghost" loading={people.isLoadingMore} onClick={() => void people.loadMore()} className="mt-1 h-10 text-[13px]">{t('common.loadMore')}</Button>
            )}
          </div>
        )}
    </PanelSheet>
  );
}

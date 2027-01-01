import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Lock } from 'lucide-react';
import { toast } from 'sonner';
import { AppState } from '@/components/app/AppState';
import { GameList, arcadePane, gameRow } from '@/components/app/arcade/GameList';
import { LoadFailed } from '@/components/app/LoadFailed';
import { KitButton } from '@/components/app/page-kit/PageKit';
import { PageRowsLoading } from '@/components/app/page-kit/PageRowsLoading';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useAuth } from '@/contexts/AuthContext';
import { pokerClosedHere, pokerCreate, pokerRooms, type PokerCreate, type PokerRoom, type PokerRooms } from '@/lib/api/dehub/poker';
import { buildAvatarUrl } from '@/lib/media-url';
import { pollLoaded } from '@/lib/poll-loaded';
import { badgeImage } from '@/lib/staking-badges';
import { cn } from '@/lib/utils';
import { blindsText, gameName } from './words';

export function useRooms(wallet: string | null) {
  return useQuery({
    queryKey: ['poker-rooms', wallet], queryFn: () => pokerRooms(!!wallet), refetchInterval: pollLoaded(5000),
    retry: (count, error) => !pokerClosedHere(error) && count < 2,
  });
}

/** Where the law keeps card games like this one closed. */
export function PokerClosedHere() {
  const { t } = useTranslation();
  return <div data-empty-panes><AppState icon="arcade" title={t('games.poker.closedHere', { defaultValue: 'Poker is not open in your country' })} /></div>;
}

export function RoomRow({ room, here, faces = true }: { room: PokerRoom; here?: boolean; faces?: boolean }) {
  const { t } = useTranslation();
  const [, setSearchParams] = useSearchParams();
  const badge = room.badge ? badgeImage(room.badge) : null;
  return (
    <button type="button" aria-current={here || undefined} onClick={() => { if (!here) setSearchParams({ table: room.id }); }} className={gameRow}>
      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-1.5 text-sm font-semibold text-white">
          <span className="truncate">{room.name}</span>
          {room.locked ? <Lock aria-label={t('games.poker.locked', { defaultValue: 'Password needed' })} className="h-3.5 w-3.5 shrink-0" /> : null}
          {badge ? <img src={badge} alt={room.badge!} title={room.badge!} className="h-4 w-4 shrink-0" /> : null}
        </p>
        <p className="truncate text-xs text-zinc-400">
          {gameName(t, room.game)}, {blindsText(room.small, room.big)}{room.format === 'tournament' ? `, ${t('games.poker.tournament', { defaultValue: 'Tournament' }).toLowerCase()}` : ''}
        </p>
      </div>
      {faces ? (
        <div className="hidden shrink-0 -space-x-1.5 min-[380px]:flex">
          {room.players.slice(0, 4).map((person) => (
            <Avatar key={person.address} className="size-7 rounded-[20%]">
              {person.avatarImageUrl ? <AvatarImage src={buildAvatarUrl(person.address, person.avatarImageUrl)} alt="" className="rounded-[20%] object-cover" /> : null}
              <AvatarFallback aria-hidden className="rounded-[20%] text-xs">{(person.displayName || person.username || '').charAt(0).toUpperCase()}</AvatarFallback>
            </Avatar>
          ))}
        </div>
      ) : null}
      <span className="shrink-0 text-xs font-semibold tabular-nums text-zinc-400">
        {here ? t('games.poker.youAreHere', { defaultValue: 'You are here' }) : t('games.poker.seatsOf', { defaultValue: '{{n}} of {{all}}', n: room.seated, all: room.seats })}
      </span>
    </button>
  );
}

const field = 'min-h-11 w-full rounded-xl border border-white/10 bg-white/[0.06] px-3 text-base text-white placeholder:text-zinc-400 focus:outline-none sm:text-sm';
const FREE = 'none';

/** Two or more choices beside each other, the picked one solid. */
function Pick<T extends string | number>({ label, value, options, onChange }: { label: string; value: T; options: { id: T; label: string }[]; onChange: (id: T) => void }) {
  return (
    <div role="group" aria-label={label} className="flex flex-col gap-1.5">
      <span className="text-sm font-semibold text-white">{label}</span>
      <div className="grid auto-cols-fr grid-flow-col gap-2">
        {options.map((option) => (
          <button key={option.id} type="button" data-kit-chip data-active={value === option.id} aria-pressed={value === option.id} onClick={() => onChange(option.id)} className="!min-h-11 justify-center">{option.label}</button>
        ))}
      </div>
    </div>
  );
}

function OpenRoom({ rooms, busy, onCreate }: { rooms: PokerRooms; busy: boolean; onCreate: (body: PokerCreate) => void }) {
  const { t } = useTranslation();
  const [room, setRoom] = useState<PokerCreate>({ name: '', game: 'holdem', format: 'open', small: 50, seats: 7, reentries: 2, badge: null, password: '' });
  const set = (part: Partial<PokerCreate>) => setRoom((now) => ({ ...now, ...part }));
  return (
    <form className="flex flex-col gap-4" onSubmit={(event) => { event.preventDefault(); onCreate({ ...room, name: room.name?.trim() || undefined, password: room.password?.trim() || undefined }); }}>
      <input value={room.name} onChange={(event) => set({ name: event.target.value })} maxLength={30} aria-label={t('games.poker.roomName', { defaultValue: 'Room name' })} placeholder={t('games.poker.roomName', { defaultValue: 'Room name' })} className={field} />
      <Pick label={t('games.poker.game', { defaultValue: 'Game' })} value={room.game!} onChange={(game) => set({ game })}
        options={[{ id: 'holdem', label: gameName(t, 'holdem') }, { id: 'omaha', label: gameName(t, 'omaha') }]} />
      <Pick label={t('games.poker.kind', { defaultValue: 'Kind' })} value={room.format!} onChange={(format) => set({ format })}
        options={[{ id: 'open', label: t('games.poker.openTable', { defaultValue: 'Open table' }) }, { id: 'tournament', label: t('games.poker.tournament', { defaultValue: 'Tournament' }) }]} />
      {rooms.sizes ? (
        <Pick label={t('games.poker.seats', { defaultValue: 'Seats' })} value={room.seats!} onChange={(seats) => set({ seats })} options={rooms.sizes.map((n) => ({ id: n, label: String(n) }))} />
      ) : null}
      {room.format === 'tournament' ? (
        <Pick label={t('games.poker.reentries', { defaultValue: 'Re-entries' })} value={room.reentries!} onChange={(reentries) => set({ reentries })}
          options={[0, 1, 2, 3].map((n) => ({ id: n, label: String(n) }))} />
      ) : null}
      <div className="grid grid-cols-2 gap-2">
        <label className="flex min-w-0 flex-col gap-1.5 text-sm font-semibold text-white">
          {t('games.poker.blinds', { defaultValue: 'Blinds' })}
          <Select value={String(room.small)} onValueChange={(small) => set({ small: Number(small) })}>
            <SelectTrigger className="min-h-11 rounded-xl"><SelectValue /></SelectTrigger>
            <SelectContent>{rooms.blinds.map((small) => <SelectItem key={small} value={String(small)}>{blindsText(small, small * 2)}</SelectItem>)}</SelectContent>
          </Select>
        </label>
        <label className="flex min-w-0 flex-col gap-1.5 text-sm font-semibold text-white">
          {t('games.poker.badge', { defaultValue: 'Badge needed' })}
          <Select value={room.badge ?? FREE} onValueChange={(badge) => set({ badge: badge === FREE ? null : badge })}>
            <SelectTrigger className="min-h-11 rounded-xl"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value={FREE}>{t('games.poker.anyone', { defaultValue: 'Anyone' })}</SelectItem>
              {rooms.badges.map((tier) => (
                <SelectItem key={tier} value={tier}>
                  <span className="flex items-center gap-2">{badgeImage(tier) ? <img src={badgeImage(tier)!} alt="" className="h-4 w-4" /> : null}{tier}</span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </label>
      </div>
      <input value={room.password} onChange={(event) => set({ password: event.target.value })} maxLength={40} type="password" autoComplete="new-password"
        aria-label={t('games.poker.passwordOptional', { defaultValue: 'Password, if you want one' })} placeholder={t('games.poker.passwordOptional', { defaultValue: 'Password, if you want one' })} className={field} />
      <KitButton type="submit" disabled={busy} className="w-full">{t('games.poker.openRoom', { defaultValue: 'Open a room' })}</KitButton>
    </form>
  );
}

export function PokerLobby({ wallet }: { wallet: string | null }) {
  const { t } = useTranslation();
  const { connect } = useAuth();
  const [, setSearchParams] = useSearchParams();
  const [opening, setOpening] = useState(false);
  const { data, error, isLoadingError, refetch } = useRooms(wallet);
  const create = useMutation({
    mutationFn: (body: PokerCreate) => pokerCreate(body),
    onSuccess: ({ table }) => setSearchParams({ table: table.id }),
    onError: (problem) => { toast.error(problem instanceof Error ? problem.message : String(problem)); void refetch(); },
  });
  const signedIn = (work: () => void) => (wallet ? work() : void connect());
  if (pokerClosedHere(error)) return <PokerClosedHere />;

  const full = !!data && data.rooms.length >= data.limit;
  const mine = data?.mine;
  return (
    <div data-edge-sections className="flex flex-col gap-4">
      <GameList title={t('games.poker.rooms', { defaultValue: 'Rooms' })}>
        {!data ? (isLoadingError ? <LoadFailed onRetry={refetch} /> : <PageRowsLoading rows={3} className="py-2" />) : null}
        {data?.rooms.map((room) => <RoomRow key={room.id} room={room} />)}
        {data && !data.rooms.length ? <p className="py-4 text-sm text-zinc-400">{t('games.poker.noRooms', { defaultValue: 'No rooms open yet' })}</p> : null}
        {full ? <p className="py-4 text-sm text-zinc-400">{t('games.poker.full', { defaultValue: 'All three rooms are taken. Take a free seat in one of them.' })}</p> : null}
      </GameList>
      <div className={cn('grid gap-2', !full && !mine && 'sm:grid-cols-2')}>
        {mine ? <KitButton className="h-12" onClick={() => setSearchParams({ table: mine })}>{t('games.poker.backToTable', { defaultValue: 'Back to your table' })}</KitButton> : (
          <>
            {full ? null : <KitButton className="h-12" disabled={!data} onClick={() => signedIn(() => setOpening(true))}>{t('games.poker.openRoom', { defaultValue: 'Open a room' })}</KitButton>}
            <KitButton variant="quiet" className="h-12" disabled={create.isPending} onClick={() => signedIn(() => create.mutate({ practice: true }))}>{t('games.poker.practice', { defaultValue: 'Practice with bots' })}</KitButton>
          </>
        )}
      </div>
      <details {...arcadePane} className="rounded-xl bg-zinc-900 p-4 text-sm leading-relaxed text-zinc-400">
        <summary className="cursor-pointer text-sm font-semibold text-white">{t('games.poker.rulesTitle', { defaultValue: 'How it works' })}</summary>
        <p className="mt-2">{t('games.poker.rules1', { defaultValue: "Chips are free and only for fun. They can't be bought, sold or cashed out, and you get new ones when you run out." })}</p>
        <p className="mt-2">{t('games.poker.rules2', { defaultValue: 'In Hold\'em you get 2 cards and make the best 5 with the 5 on the table. In Omaha you get 4 and must use exactly 2 of them.' })}</p>
        <p className="mt-2">{t('games.poker.rules3', { defaultValue: 'In a tournament the blinds go up every 6 minutes and the last one with chips wins.' })} {t('games.poker.splitRule', { defaultValue: 'First place takes 70% of all the chips, second place 30%.' })}</p>
        <p className="mt-2">{t('games.poker.rules4', { defaultValue: 'The deck is locked before the players\' devices each add a random number, so nobody can pick the cards, not even Riftn. Tap Shuffle at a table to check a hand yourself.' })}</p>
      </details>
      {data ? (
        <Dialog open={opening} onOpenChange={setOpening}>
          <DialogContent className="max-w-md" aria-describedby={undefined}>
            <DialogTitle className="text-lg font-bold">{t('games.poker.openRoom', { defaultValue: 'Open a room' })}</DialogTitle>
            <OpenRoom rooms={data} busy={create.isPending} onCreate={(body) => create.mutate(body)} />
          </DialogContent>
        </Dialog>
      ) : null}
    </div>
  );
}

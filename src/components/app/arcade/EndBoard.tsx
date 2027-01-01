import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { BadgedName } from '@/components/app/BadgedName';
import { useAuth } from '@/contexts/AuthContext';
import { endBoard } from '@/lib/after-run';
import { cn } from '@/lib/utils';

/** The leaderboard under a finished game. `match` asks again when another one ends. */
export function EndBoard({ game, match, className }: { game: string; match: string; className?: string }) {
  const { t } = useTranslation();
  const wallet = useAuth().walletAddress?.toLowerCase() ?? null;
  const { data } = useQuery({ queryKey: ['arcade-end-board', game, match, wallet], queryFn: () => endBoard(t, game, wallet), retry: 1 });
  if (!data) return null;
  return (
    <div className={cn('text-sm text-white', className)}>
      <p className="mb-2 font-semibold">{data.title}</p>
      {data.rows.map(row => (
        <div key={row.rank} className={cn('flex min-h-10 items-center gap-2 rounded-lg px-2', row.you && 'bg-white/10', row.apart && 'mt-1.5')}>
          <span className="w-5 shrink-0 text-center tabular-nums text-zinc-400">{row.rank}</span>
          <Avatar className="size-7 shrink-0">
            <AvatarImage src={row.avatar} alt="" className="object-cover" />
            <AvatarFallback aria-hidden="true" className="text-xs">{row.name.slice(0, 1).toUpperCase()}</AvatarFallback>
          </Avatar>
          <BadgedName wrapperClassName="flex-1" className="font-semibold" address={row.address} username={row.username} badgeBalance={row.badgeBalance} badgeLock={row.badgeLock}>{row.name}</BadgedName>
          <bdi className="shrink-0 font-semibold tabular-nums">{row.value}</bdi>
        </div>
      ))}
    </div>
  );
}

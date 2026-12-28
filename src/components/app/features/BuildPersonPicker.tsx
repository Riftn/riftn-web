import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import Profile from '@/components/ui/cut-icons/profile';
import X from '@/components/ui/cut-icons/close';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { formatCount } from '@/lib/format-count';
import type { FeatureRequest } from '@/hooks/use-feature-requests';
import { personHandle, someone } from '@/lib/person-name';

type Person = { wallet: string; username: string | null };

/**
 * Build page "By person" chip: pick one poster and every tab shows only their
 * prompts. People come from the board's rows (Queued and Shipped hold nearly
 * all of it), most prompts first, with a search box.
 */
export function BuildPersonPicker({ person, onPick, onOpen, rows, loading = false }: {
  person: Person | null;
  onPick: (person: Person | null) => void;
  /** The rows of the whole board are wanted now. */
  onOpen?: () => void;
  rows: FeatureRequest[];
  /** Part of the board is still on its way: the counts and their order would change. */
  loading?: boolean;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const people = useMemo(() => {
    const byWallet = new Map<string, { wallet: string; username: string | null; count: number }>();
    const seen = new Set<string>();
    for (const row of rows) {
      if (!row?.author_wallet_address || seen.has(row.id)) continue;
      seen.add(row.id);
      const wallet = row.author_wallet_address.toLowerCase();
      const entry = byWallet.get(wallet) ?? { wallet, username: null, count: 0 };
      entry.count += 1;
      if (row.author_username && row.author_username.toLowerCase() !== wallet) entry.username = row.author_username;
      byWallet.set(wallet, entry);
    }
    return [...byWallet.values()].sort((a, b) => b.count - a.count);
  }, [rows]);
  const q = query.trim().replace(/^@/, '').toLowerCase();
  const shown = (q ? people.filter(p => (p.username || p.wallet).toLowerCase().includes(q)) : people).slice(0, 60);
  const label = (p: { wallet: string; username: string | null }) => personHandle(p, someone());

  if (person) {
    return (
      <button
        type="button"
        data-chip="by-person"
        onClick={() => onPick(null)}
        aria-label={t('features.clearPerson', 'Show everyone')}
        className="relative z-40 flex min-h-[34px] max-w-[36vw] shrink-0 items-center gap-1 whitespace-nowrap rounded-lg bg-white/[0.1] px-3 py-1.5 text-sm font-medium text-white"
      >
        <span className="truncate">{label(person)}</span>
        <X className="size-3.5 shrink-0" aria-hidden="true" />
      </button>
    );
  }

  return (
    <Popover open={open} onOpenChange={(next) => { setOpen(next); if (next) onOpen?.(); else setQuery(''); }}>
      <PopoverTrigger asChild>
        <button
          type="button"
          data-chip="by-person"
          className="relative z-40 flex min-h-[34px] max-w-[36vw] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-sm font-medium text-foreground transition-colors duration-200 hover:bg-accent hover:text-accent-foreground"
        >
          <Profile className="size-3.5" aria-hidden="true" />
          <span className="truncate">{t('features.byPerson', 'By person')}</span>
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-[min(300px,calc(100vw-32px))] p-2">
        <Input
          autoFocus
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t('features.findPerson', 'Find a person…')}
          aria-label={t('features.findPerson', 'Find a person…')}
          className="mb-2 h-9 rounded-xl text-foreground"
        />
        <ul className="max-h-72 overflow-y-auto">
          {loading && ['w-28', 'w-20', 'w-32', 'w-24', 'w-28', 'w-16'].map((width, index) => (
            <li key={index} className="flex h-9 items-center justify-between px-2" aria-hidden="true">
              <Skeleton className={`h-3.5 ${width}`} />
              <Skeleton className="h-3 w-6" />
            </li>
          ))}
          {!loading && shown.map(p => (
            <li key={p.wallet}>
              <button
                type="button"
                onClick={() => { onPick({ wallet: p.wallet, username: p.username }); setOpen(false); setQuery(''); }}
                className="flex w-full items-center justify-between gap-3 rounded-lg px-2 py-2 text-left text-sm text-popover-foreground transition-colors hover:bg-accent hover:text-accent-foreground"
              >
                <span className="min-w-0 truncate">{label(p)}</span>
                <span className="shrink-0 text-xs text-muted-foreground">{formatCount(p.count)}</span>
              </button>
            </li>
          ))}
          {!loading && shown.length === 0 && (
            <li className="px-2 py-3 text-sm text-muted-foreground">{t('features.noPeople', 'Nobody found')}</li>
          )}
        </ul>
      </PopoverContent>
    </Popover>
  );
}

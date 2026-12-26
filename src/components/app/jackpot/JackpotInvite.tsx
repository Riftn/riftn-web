/**
 * "Invite friends" on /jackpot: pick up to ten people who follow you and
 * whom you follow back; each gets a bell + push that opens the Jackpot.
 * Same as app components/Jackpot/JackpotInvite.tsx.
 */
import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { Check, Search } from 'lucide-react';
import { KitButton, PageSection } from '@/components/app/page-kit/PageKit';
import { PageRowsLoading } from '@/components/app/page-kit/PageRowsLoading';
import { LoadFailed } from '@/components/app/LoadFailed';
import { PersonAvatar } from '@/components/app/jackpot/JackpotParts';
import { personName, personUsername } from '@/lib/person-name';
import { useInviteToJackpot, useJackpotCopy, useJackpotFriends } from '@/lib/jackpot';

const CHIP_STYLE = { background: 'var(--kit-chip-bg)', boxShadow: 'inset 0 0 0 1px var(--kit-hairline)' };

export function JackpotInvite({ onClose }: { onClose: () => void }) {
  const { tx } = useJackpotCopy();
  const friends = useJackpotFriends(true);
  const invite = useInviteToJackpot();
  const [picked, setPicked] = useState<string[]>([]);
  const [query, setQuery] = useState('');
  const left = friends.data?.invitesLeft ?? 10;
  const max = friends.data?.max ?? 10;
  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    const all = friends.data?.people ?? [];
    return q ? all.filter((p) => `${p.username ?? ''} ${p.displayName ?? ''}`.toLowerCase().includes(q)) : all;
  }, [friends.data, query]);

  const toggle = (address: string) => {
    setPicked((cur) => {
      if (cur.includes(address)) return cur.filter((a) => a !== address);
      if (cur.length >= left) {
        toast.message(left ? tx('inviteMax', { n: left }) : tx('inviteUsedUp'));
        return cur;
      }
      return [...cur, address];
    });
  };

  const send = () => {
    invite.mutate(picked, {
      onSuccess: () => { toast.success(tx('inviteSent')); setPicked([]); onClose(); },
      onError: (err) => toast.error((err as Error)?.message || tx('inviteFailed')),
    });
  };

  return (
    <PageSection title={tx('inviteTitle')} className="mt-3" data-jackpot-invite>
      <p className="text-[13px] leading-snug opacity-75">{tx('inviteBody')}</p>
      <p className="mt-1 text-[12px] font-semibold opacity-70">{tx('inviteLeft', { n: Math.max(0, left - picked.length), max })}</p>
      {(friends.data?.people.length ?? 0) > 8 ? (
        <label className="mt-3 flex items-center gap-2 rounded-[10px] px-3" style={CHIP_STYLE}>
          <Search className="h-4 w-4 shrink-0 opacity-60" />
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={tx('search')} className="h-10 min-w-0 flex-1 bg-transparent text-[16px] outline-none sm:text-[14px]" />
        </label>
      ) : null}
      {friends.isLoading ? <PageRowsLoading rows={4} round oneLine className="py-4" /> : null}
      {friends.isLoadingError ? <LoadFailed onRetry={friends.refetch} /> : null}
      {friends.data && !friends.data.people.length ? <p className="py-4 text-[13px] opacity-75">{tx('inviteNone')}</p> : null}
      <div className="mt-2 max-h-[360px] divide-y divide-[var(--kit-hairline)] overflow-y-auto">
        {list.map((p) => {
          const locked = p.entered || p.invited;
          const on = picked.includes(p.address);
          return (
            <button
              key={p.address}
              type="button"
              disabled={locked}
              onClick={() => toggle(p.address)}
              className="flex w-full items-center gap-3 py-2 text-left disabled:opacity-55"
              aria-pressed={on}
              data-invite-row
            >
              <PersonAvatar person={p} size={36} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[14px] font-semibold">{personName(p)}</span>
                {personUsername(p) ? <span className="block truncate text-[12px] opacity-65">@{personUsername(p)}</span> : null}
              </span>
              {locked ? (
                <span className="text-[12px] font-semibold opacity-70">{p.entered ? tx('inviteAlreadyIn') : tx('inviteAsked')}</span>
              ) : (
                <span
                  className="flex h-6 w-6 shrink-0 items-center justify-center rounded-[6px]"
                  style={on ? { background: '#f3c969', color: '#1a1206' } : { boxShadow: 'inset 0 0 0 1.5px var(--kit-hairline-strong, rgba(255,255,255,0.35))' }}
                >
                  {on ? <Check className="h-4 w-4" strokeWidth={3} /> : null}
                </span>
              )}
            </button>
          );
        })}
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <KitButton variant="quiet" onClick={onClose}>{tx('cancel')}</KitButton>
        <KitButton onClick={send} disabled={!picked.length || invite.isPending} data-invite-send>
          {invite.isPending ? tx('inviteSending') : picked.length ? `${tx('inviteSend')} · ${picked.length}` : tx('inviteSend')}
        </KitButton>
      </div>
    </PageSection>
  );
}

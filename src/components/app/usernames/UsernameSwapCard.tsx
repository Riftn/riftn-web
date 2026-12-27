import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Loader2 } from 'lucide-react';
import { PageSection } from '@/components/app/page-kit/PageKit';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useAuth } from '@/contexts/AuthContext';
import {
  acceptUsernameSwap,
  cancelUsernameSwap,
  getUsernameSwaps,
  requestUsernameSwap,
} from '@/lib/api/dehub/username-market';

/**
 * Swap usernames with another account you own, in one step. Start it here,
 * then switch to the other account and accept: the names change places at
 * the same moment, so neither is ever free for someone else to take.
 */
export function UsernameSwapCard() {
  const { t } = useTranslation();
  const { isAuthenticated, user, refreshUser } = useAuth();
  const client = useQueryClient();
  const [other, setOther] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const swaps = useQuery({ queryKey: ['username-swaps', user?.username], queryFn: getUsernameSwaps, enabled: isAuthenticated, refetchInterval: 15_000 });
  if (!isAuthenticated) return null;

  const run = async (key: string, fn: () => Promise<unknown>, done?: string) => {
    setBusy(key);
    try {
      await fn();
      if (done) toast.success(done);
      await swaps.refetch();
    } catch (err: any) {
      toast.error(err?.message || t('common.tryAgain'));
    } finally {
      setBusy(null);
    }
  };

  const incoming = swaps.data?.incoming ?? [];
  const outgoing = swaps.data?.outgoing ?? [];

  return (
    <PageSection as="div" title={t('usernames.swap.title', 'Swap with your other account')} className="space-y-3">
      <p className="text-xs text-zinc-400">{t('usernames.swap.body', 'Own two accounts? Start here, then switch to the other one and accept. Nobody can take either name.')}</p>

      {incoming.map((s) => (
        <div key={s.id} className="space-y-2 border-t border-white/10 pt-3">
          <p className="text-sm text-white">
            {t('usernames.swap.incoming', '@{{from}} wants to swap: this account becomes @{{from}}, and that one becomes @{{to}}.', { from: s.fromUsername, to: s.toUsername })}
          </p>
          <div className="flex gap-2">
            <Button
              size="sm"
              disabled={!!busy}
              onClick={() => run(`a${s.id}`, async () => { await acceptUsernameSwap(s.id); await refreshUser().catch(() => {}); client.invalidateQueries(); }, t('usernames.swap.done', 'Swapped. You are now @{{name}}.', { name: s.fromUsername }))}
            >
              {busy === `a${s.id}` ? <Loader2 className="w-4 h-4 animate-spin" /> : t('usernames.swap.accept', 'Swap now')}
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={!!busy}
              onClick={() => run(`d${s.id}`, () => cancelUsernameSwap(s.id))}
            >
              {t('usernames.swap.decline', 'Decline')}
            </Button>
          </div>
        </div>
      ))}

      {outgoing.map((s) => (
        <div key={s.id} className="flex items-center justify-between gap-3 border-t border-white/10 pt-3">
          <p className="text-sm text-white">
            {t('usernames.swap.waiting', 'Waiting for @{{to}} to accept. Switch to that account to finish.', { to: s.toUsername })}
          </p>
          <Button
            size="sm"
            variant="outline"
            disabled={!!busy}
            onClick={() => run(`c${s.id}`, () => cancelUsernameSwap(s.id))}
            className="shrink-0"
          >
            {t('common.cancel', 'Cancel')}
          </Button>
        </div>
      ))}

      {!outgoing.length && (
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            const name = other.trim();
            if (!name) return;
            void run('req', async () => { await requestUsernameSwap(name); setOther(''); }, t('usernames.swap.sent', 'Sent. Switch to @{{name}} and accept.', { name: name.replace(/^@/, '') }));
          }}
        >
          <Input
            value={other}
            onChange={(e) => setOther(e.target.value)}
            placeholder={t('usernames.swap.placeholder', '@your_other_account')}
            className="min-w-0 flex-1 bg-black/60 border-white/10 rounded-xl text-white"
            autoCapitalize="none"
            autoCorrect="off"
          />
          <Button type="submit" disabled={!!busy || !other.trim()}>
            {busy === 'req' ? <Loader2 className="w-4 h-4 animate-spin" /> : t('usernames.swap.start', 'Start swap')}
          </Button>
        </form>
      )}
    </PageSection>
  );
}

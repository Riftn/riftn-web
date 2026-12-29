import { useContext, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { AuthContext } from '@/contexts/AuthContext';
import { APP_TOKENS_QUERY_KEY } from '@/hooks/use-app-tokens';
import { getStorageBill, payStorageBill, type StorageBill } from '@/lib/api/dehub/content';

/**
 * Another year of storage for minted lives and videos. Shows from 30 days
 * before the year ends, and until it is paid.
 */
export function StorageBillRow({ bill: preview }: { bill?: StorageBill }) {
  const { t, i18n } = useTranslation();
  const queryClient = useQueryClient();
  const [paying, setPaying] = useState(false);
  const address = useContext(AuthContext)?.walletAddress?.toLowerCase();
  const key = ['mint-storage-bill', address];
  const { data } = useQuery({ queryKey: key, queryFn: getStorageBill, enabled: !preview && !!address, staleTime: 60_000, retry: 1 });
  const bill = preview ?? data;
  if (!bill?.tokens || !bill.dueAt) return null;
  const amount = bill.tokens.toLocaleString();

  async function renew() {
    if (!bill!.enough) {
      toast.error(t('mintStorage.short', { defaultValue: 'You need {{amount}} tokens to renew.', amount }));
      return;
    }
    setPaying(true);
    try {
      queryClient.setQueryData(key, await payStorageBill(bill!.tokens));
      void queryClient.invalidateQueries({ queryKey: [APP_TOKENS_QUERY_KEY] });
      toast.success(t('mintStorage.renewed', { defaultValue: 'Storage renewed for 1 year' }));
    } catch (error) {
      void queryClient.invalidateQueries({ queryKey: key });
      toast.error(error instanceof Error && error.message ? error.message : t('mintStorage.failed', { defaultValue: "Couldn't renew. Try again." }));
    } finally {
      setPaying(false);
    }
  }

  return (
    <div role="status" className="flex items-center justify-between gap-3 px-4 py-3">
      <p className="min-w-0 flex-1 text-sm font-medium text-white">
        {bill.paused
          ? t('mintStorage.paused', { defaultValue: 'Posting is paused until you renew your storage' })
          : t('mintStorage.ends', { defaultValue: 'Storage ends {{date}}', date: new Date(bill.dueAt).toLocaleDateString(i18n.language, { day: 'numeric', month: 'short' }).replace(/ /g, '\u00a0') })}
      </p>
      {bill.premium ? (
        <Button size="sm" className="shrink-0" loading={paying} onClick={renew}>{t('mintStorage.renew', { defaultValue: 'Renew for {{amount}} tokens', amount })}</Button>
      ) : (
        <Button size="sm" className="shrink-0" asChild><Link to="/premium">{t('mintStorage.getPremium', { defaultValue: 'Get Premium to renew' })}</Link></Button>
      )}
    </div>
  );
}

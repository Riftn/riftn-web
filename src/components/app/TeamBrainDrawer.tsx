import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Check } from 'lucide-react';
import { toast } from 'sonner';
import { AppState } from '@/components/app/AppState';
import { Button } from '@/components/ui/button';
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle } from '@/components/ui/drawer';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { GLASS_STYLES } from '@/constants/app.constants';
import { apiCall } from '@/lib/api/dehub/core';
import { PageRowsLoading } from '@/components/app/page-kit/PageRowsLoading';

/** What the server says about the team in HQ. Only the owner gets an answer, and its wording comes along. Amounts are in cents. */
interface TeamBrain {
  page: { title: string; switch: string; key: string; today: string; month: string; steps: { text: string; href?: string; open?: string }[] };
  on: boolean;
  key: { saved: boolean };
  accounts: { label: string; today: number; dayLimit: number; month: number; monthLimit: number }[];
}

type Change = { path: '/key' | '/switch'; method: 'PUT' | 'POST' | 'DELETE'; body?: Record<string, unknown> };

const PATH = '/api/hq/brain';
const QUERY = ['team-brain'];
// White on white can't be seen on Minimal Light.
const field = 'bg-white/5 border-white/10 text-white [[data-theme=light]_&]:bg-black/[0.04] [[data-theme=light]_&]:border-black/25';
const usd = (cents: number) => `$${(cents / 100).toFixed(2)}`;

export default function TeamBrainDrawer({ close }: { close: () => void }) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const [secret, setSecret] = useState('');
  const { data, error, isFetching, refetch } = useQuery({
    queryKey: QUERY, queryFn: () => apiCall<TeamBrain>(PATH, { requiresAuth: true }), retry: false, gcTime: 0,
  });
  const change = useMutation({
    mutationFn: ({ path, method, body }: Change) => apiCall<TeamBrain>(PATH + path, { method, body, requiresAuth: true, timeoutMs: 45_000 }),
    onSuccess: (next) => {
      setSecret('');
      qc.setQueryData(QUERY, next);
    },
    onError: (problem) => toast.error(problem.message),
  });

  return (
    <Drawer open onOpenChange={(open) => { if (!open) close(); }}>
      <DrawerContent column className={GLASS_STYLES.drawer}>
        <DrawerHeader className="text-left">
          <DrawerTitle className="text-white">{data?.page.title ?? t('hq.enter')}</DrawerTitle>
        </DrawerHeader>
        <div className="px-4 pb-6 space-y-6 max-h-[75vh] overflow-y-auto">
          {!data && (error
            ? <AppState kind="error" size="section" title={error.message} primaryAction={{ label: t('common.retry'), onClick: () => void refetch(), loading: isFetching }} />
            : <PageRowsLoading rows={4} bare label={t('common.loading')} />)}
          {data && (
            <>
              <div className="flex min-h-11 items-center justify-between gap-4">
                <Label htmlFor="team-brain-on" className="text-sm font-semibold text-white">{data.page.switch}</Label>
                <Switch
                  id="team-brain-on" checked={data.on} disabled={change.isPending}
                  onCheckedChange={(on) => change.mutate({ path: '/switch', method: 'POST', body: { on } })}
                />
              </div>
              <table className="w-full text-sm text-white tabular-nums">
                <thead className="text-xs text-zinc-300">
                  <tr>
                    <td />
                    <th scope="col" className="pb-1 text-right font-normal">{data.page.today}</th>
                    <th scope="col" className="pb-1 text-right font-normal">{data.page.month}</th>
                  </tr>
                </thead>
                <tbody>
                  {data.accounts.map((account) => (
                    <tr key={account.label} className="border-t border-white/10">
                      <th scope="row" className="py-2.5 pr-2 text-left font-normal">{account.label}</th>
                      <td className="whitespace-nowrap py-2.5 text-right">{usd(account.today)} / {usd(account.dayLimit)}</td>
                      <td className="whitespace-nowrap py-2.5 pl-3 text-right">{usd(account.month)} / {usd(account.monthLimit)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {data.key.saved ? (
                <div className="flex min-h-11 items-center justify-between gap-4">
                  <span className="flex items-center gap-2 text-sm font-semibold text-white">
                    <Check className="h-4 w-4" aria-hidden />
                    {data.page.key}
                  </span>
                  <Button variant="outline" size="sm" loading={change.isPending} onClick={() => change.mutate({ path: '/key', method: 'DELETE' })}>
                    {t('common.remove')}
                  </Button>
                </div>
              ) : (
                <form
                  className="space-y-4"
                  onSubmit={(event) => {
                    event.preventDefault();
                    if (secret.trim() && !change.isPending) change.mutate({ path: '/key', method: 'PUT', body: { secret: secret.trim() } });
                  }}
                >
                  <ol className="space-y-4">
                    {data.page.steps.map((step, i) => (
                      <li key={step.text} className="flex gap-3 text-sm text-white">
                        <span className="w-4 shrink-0 font-semibold text-zinc-300 tabular-nums">{i + 1}</span>
                        <span className="min-w-0 space-y-1.5">
                          <span className="block">{step.text}</span>
                          {step.href && (
                            <a href={step.href} target="_blank" rel="noopener noreferrer" className="text-sm font-semibold text-white underline underline-offset-4">
                              {step.open}
                            </a>
                          )}
                        </span>
                      </li>
                    ))}
                  </ol>
                  <div>
                    <Label htmlFor="team-brain-key" className="mb-1.5 block text-xs text-zinc-300">{data.page.key}</Label>
                    <Input
                      id="team-brain-key" type="text" autoComplete="off" autoCapitalize="none" data-1p-ignore data-lpignore="true" spellCheck={false}
                      value={secret} onChange={(event) => setSecret(event.target.value)} className={`${field} [-webkit-text-security:disc]`}
                    />
                  </div>
                  <Button type="submit" className="w-full" disabled={!secret.trim()} loading={change.isPending}>{t('common.save')}</Button>
                </form>
              )}
            </>
          )}
        </div>
      </DrawerContent>
    </Drawer>
  );
}

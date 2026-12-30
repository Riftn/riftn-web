import { useRef, useState } from 'react';
import { toast } from 'sonner';
import { LoadFailed } from '@/components/app/LoadFailed';
import { KitButton, PageTabs } from '@/components/app/page-kit/PageKit';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { ThemedIcon } from '@/components/app/war/WarHudIcon';
import { useGpuAction, useGpuOffers, useGpuText } from '@/hooks/use-gpu';
import { rentGpu, type GpuLink, type GpuOffer, type MachineKind } from '@/lib/api/dehub/gpu';
import { askConfirm } from '@/lib/ask';
import { PLACES } from './GpuAccounts';

const SHOWN = 8;
/** A price can move a little between looking and renting. More than this and Riftn asks again. */
const ROOM = 1.05;

export function GpuRent({ links }: { links: GpuLink[] }) {
  const tx = useGpuText();
  const [kind, setKind] = useState<MachineKind>('unreal');
  const [hours, setHours] = useState(2);
  const network = links.some((l) => l.connected && l.id !== 'epic');
  const blocked = !network ? tx('needNetwork') : kind === 'unreal' && !links.some((l) => l.connected && l.id === 'epic') ? tx('needUnreal') : '';
  const { data, isPending, isLoadingError, refetch, isFetching } = useGpuOffers(kind, network);
  const rent = useGpuAction(rentGpu);
  // One ID per choice: a second tap after a lost answer can't rent twice.
  const ids = useRef(new Map<string, string>());

  const take = async (offer: GpuOffer) => {
    const max = Math.round(offer.pricePerHour * ROOM * 1000) / 1000, name = PLACES[offer.network].name;
    if (!(await askConfirm(tx('rentAsk', { hours, total: (max * hours + offer.setupUsd).toFixed(2) }), { action: tx('rent'), body: tx('rentBody', { name }) }))) return;
    const choice = `${offer.network}:${offer.id}:${kind}:${hours}`;
    if (!ids.current.has(choice)) ids.current.set(choice, crypto.randomUUID());
    rent.mutate({ requestId: ids.current.get(choice)!, network: offer.network, offer: offer.id, kind, hours, maxPricePerHour: max }, {
      onSuccess: () => {
        ids.current.delete(choice);
        document.getElementById('gpu-machines')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      },
      onError: (err) => { toast.error(err.message); void refetch(); },
    });
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <PageTabs value={kind} onChange={setKind} tabs={[{ id: 'unreal', label: tx('kindUnreal') }, { id: 'open', label: tx('kindOpen') }]} />
        <div className="flex items-center gap-2">
          <Label htmlFor="gpu-hours" className="text-[13px]">{tx('hours')}</Label>
          <Select value={String(hours)} onValueChange={(v) => setHours(Number(v))}>
            <SelectTrigger id="gpu-hours" className="h-10 w-20 text-white"><SelectValue /></SelectTrigger>
            <SelectContent>{[1, 2, 4, 8, 12].map((h) => <SelectItem key={h} value={String(h)}>{h}</SelectItem>)}</SelectContent>
          </Select>
        </div>
      </div>
      {blocked && <p className="text-[14px] leading-snug opacity-80">{blocked}</p>}
      {!network ? null : isPending ? (
        <div data-page-loading aria-hidden className="space-y-3">{[0, 1, 2].map((i) => <div key={i} className="theme-skeleton h-11 rounded-lg" />)}</div>
      ) : isLoadingError ? (
        <LoadFailed onRetry={refetch} busy={isFetching} />
      ) : (
        <>
          {data.problems.map((p) => <p key={p.network} role="alert" className="text-[13px] leading-snug opacity-80">{p.message}</p>)}
          {!data.offers.length && !data.problems.length && <Retry text={tx('noOffers')} onClick={() => void refetch()} loading={isFetching} />}
          <ul className="divide-y divide-white/10">
            {data.offers.slice(0, SHOWN).map((o) => {
              const bid = o.id === 'best-bid';
              return (
                <li key={`${o.network}-${o.id}`} className="flex min-h-14 items-center gap-3 py-2">
                  <ThemedIcon icon="gpu" alt="" className="h-8 w-8 shrink-0 object-contain" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[14px] font-semibold text-white">{bid ? tx('bestBid') : o.gpu.replace(/_/g, ' ')}</span>
                    <span className="block truncate text-[13px] opacity-80">
                      {bid ? tx('upTo', { price: o.pricePerHour.toFixed(2) }) : [`${o.vramGb} GB`, PLACES[o.network].name, o.place].filter(Boolean).join(' · ')}
                    </span>
                  </span>
                  {!bid && <span className="shrink-0 text-[14px] font-bold tabular-nums text-white">{tx('perHourShort', { price: o.pricePerHour.toFixed(2) })}</span>}
                  <Button variant="secondary" className="shrink-0" disabled={!!blocked || rent.isPending} loading={rent.isPending && rent.variables?.offer === o.id && rent.variables.network === o.network} onClick={() => void take(o)}>{tx('rent')}</Button>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </div>
  );
}

export function Retry({ text, onClick, loading }: { text: string; onClick: () => void; loading: boolean }) {
  const tx = useGpuText();
  return (
    <div role="alert">
      <p className="text-[14px] leading-snug opacity-80">{text}</p>
      <KitButton variant="quiet" className="mt-3" disabled={loading} onClick={onClick}>{tx('tryAgain')}</KitButton>
    </div>
  );
}

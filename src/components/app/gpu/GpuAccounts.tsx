import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { ChevronRight } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle } from '@/components/ui/drawer';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { GLASS_STYLES } from '@/constants/app.constants';
import { useGpuText, useSetLinks } from '@/hooks/use-gpu';
import { connectGpu, disconnectGpu, setGpuLimit, type GpuLink, type GpuPlace } from '@/lib/api/dehub/gpu';
import { askConfirm } from '@/lib/ask';
import type { GpuCopyKey } from '@/lib/gpu-copy';

// White on white can't be seen on Minimal Light.
export const FIELD = 'bg-white/5 border-white/10 text-white [[data-theme=light]_&]:bg-black/[0.04] [[data-theme=light]_&]:border-black/25';
const LINK = 'text-sm font-semibold text-white underline underline-offset-4';

export const PLACES: Record<GpuPlace, { name: string; steps: { text: GpuCopyKey; href?: string; site?: string }[] }> = {
  vast: { name: 'Vast.ai', steps: [{ text: 'stepVast1', href: 'https://cloud.vast.ai/', site: 'Vast.ai' }, { text: 'stepVast2' }] },
  runpod: { name: 'RunPod', steps: [{ text: 'stepRunpod1', href: 'https://console.runpod.io/', site: 'RunPod' }, { text: 'stepRunpod2', href: 'https://console.runpod.io/user/credentials', site: 'Credentials' }] },
  akash: { name: 'Akash', steps: [{ text: 'stepAkash1', href: 'https://console.akash.network/', site: 'Akash' }, { text: 'stepAkash2' }] },
  epic: {
    name: 'Unreal Engine',
    steps: [
      { text: 'stepEpic1', href: 'https://www.epicgames.com/account/connections', site: 'Epic Games' },
      { text: 'stepEpic2' },
      { text: 'stepEpic3', href: 'https://github.com/settings/tokens/new?scopes=read:packages&description=Riftn', site: 'GitHub' },
    ],
  },
};

/** The networks and the Unreal access, each opening its own drawer. */
export function GpuAccounts({ links }: { links: GpuLink[] }) {
  const tx = useGpuText();
  const [picked, setPicked] = useState<GpuPlace | null>(null);
  const [open, setOpen] = useState(false);
  const link = links.find((l) => l.id === picked);
  return (
    <>
      <ul className="divide-y divide-white/10">
        {links.map((l) => (
          <li key={l.id}>
            <button type="button" data-gpu-place={l.id} onClick={() => { setPicked(l.id); setOpen(true); }} className="flex min-h-14 w-full items-center gap-3 text-start">
              <span className="min-w-0 flex-1 truncate text-[15px] font-semibold text-white">{PLACES[l.id].name}</span>
              <span className="shrink-0 text-[13px] opacity-80">
                {!l.connected ? tx('connect') : l.dailyLimitUsd && l.plannedTodayUsd ? tx('spent', { used: l.plannedTodayUsd.toFixed(2), limit: l.dailyLimitUsd }) : tx('connected')}
              </span>
              <ChevronRight className="h-4 w-4 shrink-0 opacity-60 rtl:rotate-180" aria-hidden />
            </button>
          </li>
        ))}
      </ul>
      <Drawer open={open} onOpenChange={setOpen}>
        <DrawerContent column className={GLASS_STYLES.drawer}>
          {link && (
            <>
              <DrawerHeader className="text-start">
                <DrawerTitle className="text-white">{link.connected ? PLACES[link.id].name : tx('connectTo', { name: PLACES[link.id].name })}</DrawerTitle>
              </DrawerHeader>
              <div key={`${link.id}-${link.connected}`} className="max-h-[75vh] space-y-5 overflow-y-auto px-4 pb-6">
                {link.connected ? <Connected link={link} onGone={() => setOpen(false)} /> : <Connect id={link.id} />}
              </div>
            </>
          )}
        </DrawerContent>
      </Drawer>
    </>
  );
}

function Connect({ id }: { id: GpuPlace }) {
  const tx = useGpuText();
  const setLinks = useSetLinks();
  const [key, setKey] = useState('');
  const [username, setUsername] = useState('');
  const connect = useMutation({
    mutationFn: () => connectGpu(id, { key: key.trim(), ...(id === 'epic' ? { username: username.trim() } : {}) }),
    onSuccess: setLinks, onError: (err) => toast.error(err.message),
  });
  const ready = !!key.trim() && (id !== 'epic' || !!username.trim());
  return (
    <form className="space-y-5" onSubmit={(e) => { e.preventDefault(); if (ready && !connect.isPending) connect.mutate(); }}>
      <ol className="space-y-4">
        {PLACES[id].steps.map((step, i) => (
          <li key={step.text} className="flex gap-3 text-sm text-white">
            <span className="w-4 shrink-0 font-semibold tabular-nums text-zinc-300">{i + 1}</span>
            <span className="min-w-0 space-y-1.5">
              <span className="block">{tx(step.text)}</span>
              {step.href && <a href={step.href} target="_blank" rel="noopener noreferrer" className={LINK}>{tx('open', { name: step.site })}</a>}
            </span>
          </li>
        ))}
      </ol>
      {id === 'akash' && <p className="text-sm text-zinc-300">{tx('trial')}</p>}
      {id === 'epic' && (
        <div>
          <Label htmlFor="gpu-username" className="mb-1.5 block text-xs text-zinc-300">{tx('username')}</Label>
          <Input id="gpu-username" autoComplete="off" autoCapitalize="none" spellCheck={false} value={username} onChange={(e) => setUsername(e.target.value)} className={FIELD} />
        </div>
      )}
      <div>
        <Label htmlFor="gpu-key" className="mb-1.5 block text-xs text-zinc-300">{tx(id === 'epic' ? 'token' : 'key')}</Label>
        <Input id="gpu-key" type="password" autoComplete="off" data-1p-ignore data-lpignore="true" spellCheck={false} value={key} onChange={(e) => setKey(e.target.value)} className={FIELD} />
      </div>
      <p className="text-sm text-zinc-300">{tx(id === 'epic' ? 'tokenSafe' : 'keySafe')}</p>
      <Button type="submit" className="w-full" disabled={!ready} loading={connect.isPending}>{tx('connect')}</Button>
    </form>
  );
}

function Connected({ link, onGone }: { link: GpuLink; onGone: () => void }) {
  const tx = useGpuText();
  const setLinks = useSetLinks();
  const [limit, setLimit] = useState(String(link.dailyLimitUsd ?? ''));
  const onError = (err: Error) => toast.error(err.message);
  const save = useMutation({ mutationFn: () => setGpuLimit(link.id, Number(limit)), onSuccess: (links) => { setLinks(links); toast.success(tx('saved')); }, onError });
  const gone = useMutation({ mutationFn: () => disconnectGpu(link.id), onSuccess: (links) => { onGone(); setLinks(links); }, onError });
  const name = PLACES[link.id].name;
  return (
    <>
      <div>
        <p className="text-sm font-semibold text-white [overflow-wrap:anywhere]">{link.name}</p>
        <p className="text-xs text-zinc-300">{tx('keyEnding', { hint: link.keyHint })}</p>
      </div>
      {link.dailyLimitUsd !== undefined && (
        <div>
          <Label htmlFor="gpu-limit" className="mb-1.5 block text-xs text-zinc-300">{tx('limit')}</Label>
          <div className="flex gap-2">
            <Input id="gpu-limit" inputMode="numeric" value={limit} onChange={(e) => setLimit(e.target.value.replace(/\D/g, ''))} className={FIELD} />
            <Button variant="secondary" disabled={!limit || limit === String(link.dailyLimitUsd)} loading={save.isPending} onClick={() => save.mutate()}>{tx('save')}</Button>
          </div>
        </div>
      )}
      <Button
        variant="secondary" className="w-full" loading={gone.isPending}
        onClick={async () => { if (await askConfirm(tx('disconnectAsk', { name }), { action: tx('disconnect'), danger: true })) gone.mutate(); }}
      >
        {tx('disconnect')}
      </Button>
    </>
  );
}

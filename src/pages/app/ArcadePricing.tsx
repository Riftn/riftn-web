import { useState } from 'react';
import { PRICED } from '@/components/app/arcade/arcade-places';
import { playQuote, savePlayPrice, type PlayRule } from '@/lib/api/dehub/games';

export function ArcadePricing({ slug }: { slug: string }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [mode, setMode] = useState<PlayRule['mode']>('daily');
  const [free, setFree] = useState('');
  const [price, setPrice] = useState('');
  const [message, setMessage] = useState('');
  if (!PRICED.includes(slug)) return null;

  async function change(save: boolean) {
    if (busy) return;
    setBusy(true);
    setMessage('');
    try {
      if (save) {
        if (![price, free].every(value => /^\d+$/.test(value)) || Number(price) > 10000 || Number(free) > 100000000) {
          throw new Error('Enter whole numbers up to 10,000 RIFT and 100 million plays.');
        }
        await savePlayPrice(slug, { mode, free: Number(free), price: Number(price) });
        setMessage(Number(price) ? 'Pricing saved.' : 'All games are free.');
        setOpen(false);
      } else {
        const rule = await playQuote(slug);
        setMode(rule.mode);
        setPrice(String(rule.price));
        setFree(String(rule.free));
        setOpen(true);
      }
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not update pricing.');
    } finally {
      setBusy(false);
    }
  }
  const label = mode === 'daily' ? 'Free starts per player per UTC day' : 'Free starts across all players';
  const hint = 'Only new games count. Zero RIFT keeps play free. You get 90% and Riftn gets 10%.';
  return <div className="space-y-2 text-sm">
    <button className="min-h-11 font-semibold underline" disabled={busy} onClick={() => open ? setOpen(false) : void change(false)}>
      {open ? 'Cancel' : 'Set play price'}
    </button>
    {open && <div className="space-y-3 rounded-xl border border-border p-3">
      <select aria-label="Free play rule" className="w-full rounded-lg bg-background p-2" value={mode}
        onChange={event => setMode(event.target.value === 'daily' ? 'daily' : 'total')}>
        <option value="daily">Daily allowance</option><option value="total">Game total</option>
      </select>
      <label className="block">{label}<input className="w-full rounded-lg border bg-background p-2" inputMode="numeric"
        value={free} onChange={event => setFree(event.target.value)} /></label>
      <label className="block">In-app RIFT per start<input className="w-full rounded-lg border bg-background p-2"
        inputMode="numeric" value={price} onChange={event => setPrice(event.target.value)} /></label>
      <p>{hint}</p>
      <button disabled={busy} onClick={() => void change(true)} className="min-h-11 rounded-lg bg-primary px-4 text-primary-foreground">Save pricing</button>
    </div>}
    <p role="status">{message}</p>
  </div>;
}

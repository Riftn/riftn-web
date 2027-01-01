import { useState } from 'react';
import { PRICED } from '@/components/app/arcade/arcade-places';
import { playQuote, savePlayPrice, type PlayRule } from '@/lib/api/dehub/games';
import { errorLine } from '@/lib/error-line';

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
        if (![price, free].every(value => /^\d+$/.test(value)) || (Number(price) !== 0 && (Number(price) < 100 || Number(price) > 1000)) || Number(free) > 100000000) {
          throw new Error('Enter 0 for free, or 100 to 1,000 tokens, and up to 100 million free plays.');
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
      setMessage(errorLine(error, 'Could not update pricing.'));
    } finally {
      setBusy(false);
    }
  }
  const label = mode === 'daily' ? 'Free starts per player per UTC day' : 'Free starts across all players';
  const hint = 'Only new games count. A price is 100 to 1,000 tokens, and 0 keeps play free. You get 90% and Riftn gets 10%.';
  return <div className="space-y-2 text-sm">
    <button className="min-h-11 font-semibold underline" disabled={busy} onClick={() => open ? setOpen(false) : void change(false)}>
      {open ? 'Cancel' : 'Set play price'}
    </button>
    {open && <div className="space-y-3 rounded-xl border border-border p-3">
      <select aria-label="Free play rule" className="w-full" value={mode}
        onChange={event => setMode(event.target.value === 'daily' ? 'daily' : 'total')}>
        <option value="daily">Daily allowance</option><option value="total">Game total</option>
      </select>
      <label className="block">{label}<input className="w-full rounded-lg border bg-background p-2" inputMode="numeric"
        value={free} onChange={event => setFree(event.target.value)} /></label>
      <label className="block">Tokens per start<input className="w-full rounded-lg border bg-background p-2"
        inputMode="numeric" value={price} onChange={event => setPrice(event.target.value)} /></label>
      <p>{hint}</p>
      <button disabled={busy} onClick={() => void change(true)} className="min-h-11 rounded-lg bg-primary px-4 text-primary-foreground">Save pricing</button>
    </div>}
    <p role="status">{message}</p>
  </div>;
}

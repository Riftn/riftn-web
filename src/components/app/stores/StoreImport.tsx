import { Button } from '@/components/ui/button';
import { useState } from 'react';
import { readProducts } from '@/lib/store-csv';
import { useStoreImport } from '@/hooks/use-stores';

export function StoreImport({ store, listings }: {
  store: { id: string; name: string; wallet_address: string };
  listings: { title: string }[];
}) {
  const [open, setOpen] = useState(false);
  const [csv, setCsv] = useState('');
  const [message, setMessage] = useState('');
  const [preview, setPreview] = useState<ReturnType<typeof readProducts>>([]);
  const importer = useStoreImport();
  const change = (value: string) => {
    setCsv(value);
    setPreview([]);
    setMessage('');
  };
  const review = () => {
    try {
      const products = readProducts(csv);
      const existing = new Set(listings.map(row => row.title.trim().toLowerCase()));
      const duplicate = products.find(product => existing.has(product.title.toLowerCase()));
      if (duplicate) throw new Error('Already listed in this store — ' + duplicate.title);
      setPreview(products);
      setMessage('');
    } catch (error) {
      setMessage((error as Error).message);
    }
  };
  const publish = () => {
    if (!preview.length || importer.isPending) return;
    importer.mutate({ store, csv }, {
      onSuccess: count => {
        change('');
        setMessage('Published ' + count + ' products in ' + store.name + '.');
      },
      onError: error => setMessage(error.message),
    });
  };
  const help = 'New physical products only. Use USD prices. Leave stock blank for unlimited availability. Up to 100 rows.';
  const template = 'title,price,stock,description\nT-shirt,25.00,10,Blue cotton shirt';
  const action = preview.length ? 'Publish ' + preview.length + ' in ' + store.name : 'Review products';
  const [reading, setReading] = useState(false);
  return (
    <section className="space-y-3 text-sm text-foreground">
      <Button variant="outline" disabled={importer.isPending || reading} onClick={() => setOpen(!open)} aria-expanded={open}>
        {open ? 'Close import' : 'Import products (CSV)'}
      </Button>
      {open && <>
        <p>{help}</p>
        <input aria-label="Choose product CSV" type="file" accept=".csv,text/csv" disabled={reading || importer.isPending}
          onChange={async event => {
            const file = event.target.files?.[0];
            event.target.value = '';
            if (!file) return;
            change('');
            if (file.size > 500000) return setMessage('Use a CSV under 500 KB.');
            setReading(true);
            try { change(await file.text()); }
            catch { setMessage('Could not read the file. Paste the CSV instead.'); }
            finally { setReading(false); }
          }} />
        <textarea aria-label="Paste product CSV" rows={4} value={csv} placeholder={template}
          disabled={reading || importer.isPending} onChange={event => change(event.target.value)}
          className="w-full rounded-xl bg-background p-3 border border-border text-foreground" />
        {preview.length > 0 && <ul className="max-h-60 overflow-y-auto">
          {preview.map(row => <li className="py-1 break-words" key={row.title}>{row.title} · ${row.price.toFixed(2)} · {row.stock_quantity ?? '∞'}</li>)}
        </ul>}
        {message && <p role="status">{message}</p>}
        <Button disabled={!csv || importer.isPending || reading} onClick={preview.length ? publish : review}>
          {importer.isPending ? 'Publishing…' : action}
        </Button>
      </>}
    </section>
  );
}

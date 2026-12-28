import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useFreePicture, useGpuText } from '@/hooks/use-gpu';
import { drawFreePicture } from '@/lib/api/dehub/gpu';
import { FIELD } from './GpuAccounts';

/** A picture from the volunteers of AI Horde. */
export function GpuFreePicture() {
  const tx = useGpuText();
  const [prompt, setPrompt] = useState('');
  const [id, setId] = useState<string | null>(null);
  const draw = useMutation({ mutationFn: () => drawFreePicture(prompt.trim()), onSuccess: (made) => setId(made.id), onError: (err) => toast.error(err.message) });
  const { data, error } = useFreePicture(id);
  const waiting = !!id && !error && (!data || data.state === 'waiting');
  return (
    <>
      <p className="text-[13px] leading-snug opacity-80">{tx('freeBody')}</p>
      <form className="mt-3 flex gap-2" onSubmit={(e) => { e.preventDefault(); if (prompt.trim().length > 2 && !waiting && !draw.isPending) draw.mutate(); }}>
        <Input aria-label={tx('freeTitle')} placeholder={tx('freePrompt')} maxLength={1000} value={prompt} onChange={(e) => setPrompt(e.target.value)} className={FIELD} />
        <Button type="submit" variant="secondary" disabled={prompt.trim().length < 3 || waiting} loading={draw.isPending}>{tx('draw')}</Button>
      </form>
      <div aria-live="polite">
        {waiting && <p className="mt-3 text-[13px] opacity-80">{tx('drawing', { place: Math.max(1, data?.place ?? 1) })}</p>}
        {(error || data?.state === 'failed') && <p className="mt-3 text-[13px] opacity-80">{error?.message ?? tx('drawFailed')}</p>}
        {data?.url && <img src={data.url} alt={prompt} width={768} height={768} className="mt-3 aspect-square w-full max-w-sm rounded-xl object-cover" />}
        {data?.url && <a href={data.url} target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex min-h-11 items-center text-[14px] font-semibold text-white underline underline-offset-4">{tx('download')}</a>}
      </div>
    </>
  );
}

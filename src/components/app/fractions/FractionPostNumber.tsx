import { fractionPostNumber } from '@/lib/fraction-post-number';

export function FractionPostNumber({ title, tokenId }: { title?: string | null; tokenId: string | number }) {
  const number = fractionPostNumber(title, tokenId);
  return number ? <span className="block text-xs text-zinc-400">{number}</span> : null;
}

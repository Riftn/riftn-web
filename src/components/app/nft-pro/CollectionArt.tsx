import { NftArt } from '@/components/app/nft-market/NftCard';
import riftnMark from '@/assets/dehub-mark-tight.png';
import { cn } from '@/lib/utils';
import { deviceWidth } from '@/lib/media-url';

/** A collection's picture. Riftn posts wear our own mark: the newest mint stood in for it, and that is often a black frame. */
export function CollectionArt({ image, riftn, className }: { image: string | null; riftn?: boolean; className: string }) {
  if (!riftn) return <NftArt width={deviceWidth(48)} src={image} alt="" className={className} />;
  return (
    <span data-keep-dark className={cn('grid place-items-center bg-black', className)}>
      <img src={riftnMark} alt="" width={123} height={160} className="h-3/5 w-auto" />
    </span>
  );
}

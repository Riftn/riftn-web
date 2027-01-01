import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { KitButton, PageSection } from '@/components/app/page-kit/PageKit';
import { TipModalLazy } from '@/components/app/modals/TipModalLazy';
import { useAuth } from '@/contexts/AuthContext';
import { getTvNowPlaying, tellTvAboutTip, type TvNowPlaying } from '@/lib/api/dehub/tv-pair';

/**
 * What is on this account's TV right now, with a Tip button beside it, so
 * nobody needs the remote. The tip is an ordinary one from this browser; the
 * TV is only told about it afterwards. Nothing playing, nothing shown.
 */
export function NowOnTv() {
  const { t } = useTranslation();
  const { isAuthenticated, walletAddress } = useAuth();
  // Held from the moment Tip was pressed: if the TV moves on to another post,
  // the money still goes to the creator named in the sheet.
  const [tipping, setTipping] = useState<TvNowPlaying | null>(null);
  const [open, setOpen] = useState(false);
  const { data: playing = [] } = useQuery({
    queryKey: ['tv-now', walletAddress],
    queryFn: getTvNowPlaying,
    enabled: isAuthenticated,
    // The TV reports every 10 seconds, so asking more often learns nothing.
    refetchInterval: 10_000,
    staleTime: 0,
    retry: false,
  });

  return (
    <>
      {playing.map((item) => (
        <PageSection key={item.id}>
          <div className="flex items-center gap-3" data-now-on-tv>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[13px] text-zinc-400">
                {t('linkTv.nowOn', { defaultValue: 'Now on {{device}}', device: item.deviceName })}
              </p>
              {item.title && <p className="mt-0.5 line-clamp-2 text-[15px] font-semibold text-white">{item.title}</p>}
              {item.creatorName && <p className="mt-0.5 truncate text-[13px] text-zinc-400">{item.creatorName}</p>}
            </div>
            <KitButton onClick={() => { setTipping(item); setOpen(true); }} className="shrink-0">
              {t('linkTv.tipNow', { defaultValue: 'Tip' })}
            </KitButton>
          </div>
        </PageSection>
      ))}
      {tipping && (
        <TipModalLazy
          key={`${tipping.id}:${tipping.tokenId}`}
          open={open}
          onOpenChange={setOpen}
          creatorAddress={tipping.creatorAddress}
          creatorName={tipping.creatorName ?? undefined}
          tokenId={String(tipping.tokenId)}
          onTipped={(amount) => { void tellTvAboutTip(tipping.id, amount, tipping.creatorName).catch(() => {}); }}
        />
      )}
    </>
  );
}

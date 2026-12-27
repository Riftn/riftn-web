import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

import Play from '@/components/ui/cut-icons/play';
import { Card, CardContent } from '@/components/ui/card';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { useOnboarding } from '@/contexts/OnboardingChecklistContext';
import { trackEvent } from '@/lib/analytics';

/**
 * The beginner guide on the affiliate page: where the invite link is, how to
 * copy and share it, and what it earns. Phones get the upright cut (it is the
 * phone screen you just used), wider screens the landscape one.
 */
export const AFFILIATE_GUIDE = {
  tall: '/videos/affiliate-guide-9x16.mp4',
  wide: '/videos/affiliate-guide-16x9.mp4',
  poster: '/videos/affiliate-guide-poster.jpg',
  tallPoster: '/videos/affiliate-guide-poster-9x16.jpg',
  minutes: 2,
} as const;

function isPhoneWidth(): boolean {
  return typeof window !== 'undefined' && window.matchMedia?.('(max-width: 767px)').matches === true;
}

export function AffiliateGuideCard({ autoOpen = false }: { autoOpen?: boolean }) {
  const { t } = useTranslation();
  const onboarding = useOnboarding();
  const [open, setOpen] = useState(false);
  const [tall, setTall] = useState(isPhoneWidth);

  const play = (source: 'card' | 'onboarding') => {
    setTall(isPhoneWidth());
    setOpen(true);
    trackEvent('affiliate_guide_play', { source });
    onboarding?.markDone('invite');
  };

  // Getting started > "Invite friends and earn" lands here with ?guide=1.
  useEffect(() => {
    if (autoOpen) play('onboarding');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoOpen]);

  const label = t('affiliateGuide.videoLabel', { defaultValue: 'How to share your invite link' });

  return (
    <>
      <Card data-kit-section className="border-white/10 bg-white/[0.03] backdrop-blur">
        <CardContent className="p-3 md:p-4">
          <button
            type="button"
            onClick={() => play('card')}
            className="flex w-full items-center gap-3 rounded-xl text-left transition-transform active:scale-[0.97]"
          >
            <span data-on-media className="relative flex aspect-video w-24 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-black">
              <img src={AFFILIATE_GUIDE.poster} alt="" aria-hidden="true" loading="lazy" className="absolute inset-0 h-full w-full object-cover" />
              {/* Inline colours: light themes repaint bg-black / text-white, but this sits on the dark poster. */}
              <span className="relative flex h-8 w-8 items-center justify-center rounded-full backdrop-blur" style={{ backgroundColor: 'rgba(0,0,0,0.55)' }}>
                <Play className="h-3.5 w-3.5" style={{ color: '#ffffff' }} />
              </span>
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-semibold text-white">
                {t('affiliateGuide.title', { defaultValue: 'New here? Watch the 2-minute guide' })}
              </span>
              <span className="mt-0.5 block text-xs leading-snug text-white/60">
                {t('affiliateGuide.body', { defaultValue: 'Where your invite link is, how to copy and share it, and what you earn.' })}
              </span>
            </span>
            <span className="hidden shrink-0 rounded-[10px] border border-white/10 bg-white/[0.06] px-3.5 py-2 text-sm font-semibold text-white sm:inline-flex">
              {t('affiliateGuide.watch', { defaultValue: 'Watch' })}
            </span>
          </button>
        </CardContent>
      </Card>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent
          data-keep-dark
          className={tall ? 'max-w-sm border-white/15 bg-zinc-950 p-3 pt-4 text-white' : 'max-w-4xl border-white/15 bg-zinc-950 text-white sm:max-w-4xl'}
        >
          <DialogTitle className="pr-8 text-base">{label}</DialogTitle>
          {open && (
            <video
              key={tall ? 'tall' : 'wide'}
              src={tall ? AFFILIATE_GUIDE.tall : AFFILIATE_GUIDE.wide}
              poster={tall ? AFFILIATE_GUIDE.tallPoster : AFFILIATE_GUIDE.poster}
              controls
              autoPlay
              playsInline
              preload="auto"
              aria-label={label}
              className={tall ? 'mx-auto max-h-[72dvh] w-auto rounded-xl bg-black' : 'max-h-[75dvh] w-full rounded-xl bg-black'}
            />
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}

export default AffiliateGuideCard;

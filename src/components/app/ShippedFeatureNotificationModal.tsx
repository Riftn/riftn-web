import { useTranslation as _useCopy } from 'react-i18next';
/**
 * Shipped Feature Notification Modal
 * ===================================
 * Thanks a user for their feedback once their feature request or bug
 * report ships. Shown once per item on their next login — including
 * items that were already marked shipped before this existed, since
 * eligibility is DB-tracked ("shipped" + "not yet notified"), not based
 * on when it shipped.
 */

import { useEffect, useState } from 'react';
import { ChevronRight } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { KitButton } from '@/components/app/page-kit/PageKit';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { useUnnotifiedShippedFeatures, useMarkShippedNotified } from '@/hooks/use-feature-requests';
import { getShippedFeatureDestination } from '@/lib/feature-shipped-destination';
import { SHIPPED_POINTS } from '@/lib/top-builders';
import { formatCount } from '@/lib/format-count';
import { useAnyOverlayOpen } from '@/lib/overlay-open';

export function ShippedFeatureNotificationModal() {
  const { t: _copy } = _useCopy();
  const { isAuthenticated, walletAddress, requiresUsername } = useAuth();
  const navigate = useNavigate();
  const { data: shippedItems } = useUnnotifiedShippedFeatures();
  const markNotified = useMarkShippedNotified();
  const otherOpen = useAnyOverlayOpen();
  // Held from the moment it opens, so the list stays while it slides away.
  const [shown, setShown] = useState<typeof shippedItems>();
  const [show, setShow] = useState(false);

  const fresh = !!shippedItems?.some((f) => !shown?.some((seen) => seen.id === f.id));
  const ready = fresh && isAuthenticated && !!walletAddress && !requiresUsername && !otherOpen;

  useEffect(() => {
    if (show || !ready) return;
    // Small delay so the login flow (and the mandatory username modal, if any) settles first.
    const timer = setTimeout(() => { setShown(shippedItems); setShow(true); }, 2500);
    return () => clearTimeout(timer);
  }, [show, ready, shippedItems]);

  if (!shown?.length) return null;

  const handleDismiss = () => {
    setShow(false);
    markNotified.mutate(shown.map((f) => f.id));
  };

  const handleViewShipped = (destination: string) => {
    handleDismiss();
    navigate(destination);
  };

  const isPlural = shown.length > 1;

  return (
    <Dialog open={show && isAuthenticated} onOpenChange={(open) => { if (!open) handleDismiss(); }}>
      <DialogContent aria-describedby={undefined} className="gap-0 px-4 pb-[calc(1rem+env(safe-area-inset-bottom))] pt-4 sm:max-w-md sm:pb-4">
        <DialogTitle className="mt-4 pr-8 text-lg font-bold leading-snug text-white sm:mt-0">{_copy("copy.8f3dc69e83c4", { defaultValue: "Your feedback shipped!" })}</DialogTitle>
        <p className="mt-1 text-sm leading-relaxed text-zinc-400">{isPlural ? _copy("copy.905392fbed15", { defaultValue: "Thanks for helping make Riftn better. {{value1}} things you asked for are now live:", value1: shown.length }) : _copy("copy.2971f9103f78", { defaultValue: "Thanks for helping make Riftn better. Something you asked for is now live:" })}</p>

        <div className="mt-2 max-h-64 divide-y divide-white/10 overflow-y-auto">
          {shown.map((item) => (
            <button
              type="button"
              key={item.id}
              onClick={() => handleViewShipped(getShippedFeatureDestination(item))}
              className="group flex min-h-11 w-full items-center gap-3 py-2.5 text-left"
            >
              <span className="min-w-0 flex-1 text-sm font-medium leading-snug text-white">{item.title}</span>
              <ChevronRight className="h-4 w-4 shrink-0 text-zinc-500 transition-colors group-hover:text-white" aria-hidden="true" />
            </button>
          ))}
        </div>

        <p className="mt-3 text-sm font-semibold text-white">{_copy("copy.f0c8bb34335b", { defaultValue: "You earned +{{value1}} points", value1: formatCount(shown.length * SHIPPED_POINTS) })}</p>

        <KitButton variant="primary" className="mt-4 w-full" onClick={() => handleViewShipped(isPlural ? '/build?tab=shipped' : getShippedFeatureDestination(shown[0]))}>
          {isPlural ? _copy("copy.20d4214b9d4b", { defaultValue: "View shipped requests" }) : _copy("copy.da4c7c208cf4", { defaultValue: "Check it out" })}
        </KitButton>
      </DialogContent>
    </Dialog>
  );
}

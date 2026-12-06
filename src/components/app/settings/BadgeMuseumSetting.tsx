import { lazy, Suspense, useContext, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { useIsMutating, useMutation, useQueryClient } from '@tanstack/react-query';
import { ChevronRight } from 'lucide-react';
import { AuthContext } from '@/contexts/AuthContext';
import { getAccountInfo, updateProfile } from '@/lib/api/dehub';
import { useEarlySupporter } from '@/hooks/use-early-access';
import { readEarlySupporterPref, type EarlySupporterPref } from '@/lib/early-supporter-pref';
import { Switch } from '@/components/ui/switch';
import { Button } from '@/components/ui/button';
import { ThemedIcon } from '@/components/app/war/WarHudIcon';
import { earnedByRarity, useMilestones } from '@/hooks/use-milestones';
import { BadgeMuseumSheet, MedalPodium } from '@/components/app/profile/BadgeMuseum';
import { formatCount } from '@/lib/format-count';
import { cn } from '@/lib/utils';
import { getBadgeUrl } from '@/lib/staking-badges';
import { preferLiveBalance, useSelfBadge } from '@/hooks/use-self-badge-balance';

const BadgeOrderSheet = lazy(() => import('@/components/app/profile/BadgeOrderSheet').then((m) => ({ default: m.BadgeOrderSheet })));
import { SETTINGS_LABEL_CLASS } from './SettingsRow';

const FOCUS_RING_CLASS = 'focus-visible:ring-[color:var(--control-ink,white)] focus-visible:ring-offset-transparent';

/**
 * Settings > Profile > Badge Museum: the museum's home. It is off by default,
 * so it shows here and nowhere else until "Show Badge Museum on my profile"
 * is switched on. "View my Badge Museum" opens the full museum (earned and
 * locked, with progress) for yourself either way.
 */
export function BadgeMuseumSetting({ previewAddress }: { /** State gallery: draw for this address, switch saves nothing. */ previewAddress?: string } = {}) {
  const { t } = useTranslation();
  const auth = useContext(AuthContext);
  const address = previewAddress ?? auth?.user?.address;
  const queryClient = useQueryClient();
  const [previewShown, setPreviewShown] = useState(false);
  const [open, setOpen] = useState(false);
  const { data, isFetching, isError } = useMilestones(address, { refreshOnMount: !previewAddress });
  const mutationKey = ['badge-museum-visibility', address?.toLowerCase()];
  const saving = useIsMutating({ mutationKey }) > 0;
  const busy = !previewAddress && (isFetching || saving);
  const disabled = !previewAddress && (busy || isError || typeof data?.hidden !== 'boolean');
  const shown = previewAddress ? previewShown : data?.hidden === false;
  const { mutate } = useMutation({
    mutationKey,
    mutationFn: async ({ viewer, show }: { viewer: string; show: boolean }) => {
      const response = await updateProfile({
        badgeMuseumVisibility: show ? 'public' : 'hidden',
        badgeMuseumViewer: viewer,
      });
      if (response?.result !== true) throw new Error('Badge Museum update failed');
    },
    onError: () => toast.error(t('badgeMuseum.saveFailed', 'Could not save. Try again.')),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['profile-milestones'] }),
  });

  if (!address) return null;

  const toggle = (next: boolean) => {
    if (previewAddress) {
      setPreviewShown(next);
    } else if (!disabled && !queryClient.isMutating({ mutationKey })) {
      mutate({ viewer: address, show: next });
    }
  };

  const earned = data ? earnedByRarity(data.milestones) : [];
  const title = t('badgeMuseum.title', 'Badge Museum');

  return (
    <div data-setting-anchor="badge-museum" data-badge-museum-setting className="space-y-3">
      <div className="flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <span className={cn(SETTINGS_LABEL_CLASS, 'mb-0.5')}>{title}</span>
          <p className="text-sm text-zinc-400">
            {data
              ? t('badgeMuseum.summary', {
                  defaultValue: '{{earned}} of {{total}} badges earned',
                  earned: formatCount(data.earned),
                  total: formatCount(data.total),
                })
              : t('badgeMuseum.loading', 'Loading badges…')}
          </p>
        </div>
        {earned.length > 0 && (
          <Button
            type="button"
            variant="ghost"
            onClick={() => setOpen(true)}
            aria-label={t('badgeMuseum.viewMine', 'View my Badge Museum')}
            className={cn('h-auto min-h-11 flex-none p-1', FOCUS_RING_CLASS)}
          >
            <MedalPodium medals={earned.slice(0, 3)} sizes={[28, 36]} />
          </Button>
        )}
      </div>

      <div className="flex items-center justify-between gap-4">
        <div>
          <label htmlFor="settings-badge-museum" className={cn(SETTINGS_LABEL_CLASS, 'mb-0')}>
            {t('badgeMuseum.showSetting', 'Show Badge Museum on my profile')}
          </label>
          <p id="settings-badge-museum-hint" className="mt-0.5 text-sm text-zinc-400">{t('badgeMuseum.showSettingHint', 'Off: only you can see it here.')}</p>
        </div>
        <Switch
          id="settings-badge-museum"
          aria-describedby="settings-badge-museum-hint"
          aria-busy={busy}
          checked={shown}
          disabled={disabled}
          className={FOCUS_RING_CLASS}
          onCheckedChange={toggle}
        />
      </div>

      {!previewAddress && <EarlySupporterSwitch address={address} museumShown={shown} />}

      <Button
        type="button"
        variant="ghost"
        data-badge-museum-view
        onClick={() => setOpen(true)}
        className={cn('-mx-2 h-auto min-h-11 w-[calc(100%+1rem)] justify-start gap-2.5 whitespace-normal px-2 py-2.5 text-left', FOCUS_RING_CLASS)}
      >
        <ThemedIcon icon="dao" aria-hidden className="size-[18px] flex-none text-zinc-400" />
        {t('badgeMuseum.viewMine', 'View my Badge Museum')}
        <ChevronRight aria-hidden className="ml-auto flex-none text-zinc-400" />
      </Button>

      {!previewAddress && <ArrangeBadgesRow address={address} />}

      <BadgeMuseumSheet address={address} open={open} onOpenChange={setOpen} />
    </div>
  );
}

/**
 * "Arrange badges by my name" (Requests 0c38db9c): opens the drag list that
 * puts the badges beside and under the name in your own order.
 */
function ArrangeBadgesRow({ address }: { address: string }) {
  const { t } = useTranslation();
  const auth = useContext(AuthContext);
  const selfBadge = useSelfBadge();
  const [open, setOpen] = useState(false);
  const user = auth?.user;
  const badgeUrl = getBadgeUrl(
    preferLiveBalance(user?.badgeBalance as number | string | undefined, selfBadge.balance),
    user?.username,
    { lock: selfBadge.lock },
  );
  return (
    <>
      <Button
        type="button"
        variant="ghost"
        data-badge-order-open
        onClick={() => setOpen(true)}
        className={cn('-mx-2 h-auto min-h-11 w-[calc(100%+1rem)] justify-start gap-2.5 whitespace-normal px-2 py-2.5 text-left', FOCUS_RING_CLASS)}
      >
        <ThemedIcon icon="trophy" aria-hidden className="size-[18px] flex-none text-zinc-400" />
        {t('badgeOrder.open', 'Arrange badges by my name')}
        <ChevronRight aria-hidden className="ml-auto flex-none text-zinc-400" />
      </Button>
      {open && (
        <Suspense fallback={null}>
          <BadgeOrderSheet open={open} onOpenChange={setOpen} address={address} username={user?.username} badgeUrl={badgeUrl} />
        </Suspense>
      )}
    </>
  );
}

/**
 * The Early supporter badge's own switch, shown only to early supporters. It
 * follows the museum switch until it is flipped, then keeps its own choice.
 */
function EarlySupporterSwitch({ address, museumShown }: { address: string; museumShown: boolean }) {
  const { t } = useTranslation();
  const auth = useContext(AuthContext);
  const queryClient = useQueryClient();
  const { data: supporter } = useEarlySupporter(address, auth?.user?.username ?? null);
  const [customs, setCustoms] = useState<Record<string, unknown> | null>(null);
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    let cancelled = false;
    getAccountInfo(address)
      .then((info) => { if (!cancelled) setCustoms((info?.customs as Record<string, unknown> | undefined) ?? {}); })
      .catch(() => { if (!cancelled) setCustoms(null); });
    return () => { cancelled = true; };
  }, [address]);
  if (!supporter || supporter.shipped < 1 || !customs) return null;
  const pref = readEarlySupporterPref(customs);
  const checked = pref ? pref === 'shown' : museumShown;

  const toggle = async (next: boolean) => {
    if (saving) return;
    setSaving(true);
    // Merged onto what is stored: the server replaces the whole blob.
    const merged: Record<string, string | number | boolean> = {};
    for (const [key, value] of Object.entries(customs)) {
      if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') merged[key] = value;
    }
    merged.earlySupporterBadge = (next ? 'shown' : 'hidden') satisfies EarlySupporterPref;
    try {
      await updateProfile({ customs: merged });
      setCustoms(merged);
      auth?.patchUser?.({ customs: merged } as never);
      queryClient.invalidateQueries({ queryKey: ['profile'] });
    } catch {
      toast.error(t('badgeMuseum.saveFailed', 'Could not save. Try again.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex items-center justify-between gap-4">
      <div>
        <label htmlFor="settings-early-supporter" className={cn(SETTINGS_LABEL_CLASS, 'mb-0')}>
          {t('badgeMuseum.earlySupporterSetting', 'Show my Early supporter badge')}
        </label>
        <p id="settings-early-supporter-hint" className="mt-0.5 text-sm text-zinc-400">
          {t('badgeMuseum.earlySupporterSettingHint', 'Beside your name, even when the Badge Museum is off.')}
        </p>
      </div>
      <Switch
        id="settings-early-supporter"
        aria-describedby="settings-early-supporter-hint"
        aria-busy={saving}
        checked={checked}
        disabled={saving}
        className={FOCUS_RING_CLASS}
        onCheckedChange={(next) => void toggle(next)}
      />
    </div>
  );
}

import { lazy, Suspense, useContext, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { useIsMutating, useMutation, useQueryClient } from '@tanstack/react-query';
import { BadgeCheck, ChevronRight } from 'lucide-react';
import Eye from '@/components/ui/cut-icons/visibility';
import { AuthContext } from '@/contexts/AuthContext';
import { getAccountInfo, updateProfile } from '@/lib/api/dehub';
import { useEarlySupporter } from '@/hooks/use-early-access';
import { readEarlySupporterPref, type EarlySupporterPref } from '@/lib/early-supporter-pref';
import { Switch } from '@/components/ui/switch';
import { ThemedIcon } from '@/components/app/war/WarHudIcon';
import { earnedByRarity, useMilestones } from '@/hooks/use-milestones';
import { BadgeMuseumSheet, MedalPodium } from '@/components/app/profile/BadgeMuseum';
import { formatCount } from '@/lib/format-count';
import { getBadgeUrl } from '@/lib/staking-badges';
import { preferLiveBalance, useSelfBadge } from '@/hooks/use-self-badge-balance';

const BadgeOrderSheet = lazy(() => import('@/components/app/profile/BadgeOrderSheet').then((m) => ({ default: m.BadgeOrderSheet })));
import { SettingsRow } from './SettingsRow';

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

  return (
    <div data-setting-anchor="badge-museum" data-badge-museum-setting className="space-y-2">
      <SettingsRow
        icon={<ThemedIcon icon="dao" aria-hidden />}
        title={t('badgeMuseum.title', 'Badge Museum')}
        htmlFor="settings-badge-museum"
        info={<><p>{t('badgeMuseum.showSetting', 'Show Badge Museum on my profile')}</p><p>{t('badgeMuseum.showSettingHint', 'Off: only you can see it here.')}</p></>}
        action={
          <Switch
            id="settings-badge-museum"
            aria-label={t('badgeMuseum.showSetting', 'Show Badge Museum on my profile')}
            aria-busy={busy}
            checked={shown}
            disabled={disabled}
            className={FOCUS_RING_CLASS}
            onCheckedChange={toggle}
          />
        }
      />

      {!previewAddress && <EarlySupporterSwitch address={address} museumShown={shown} />}

      <div data-badge-museum-view>
        <SettingsRow
          as="button"
          icon={<Eye />}
          title={t('badgeMuseum.viewMine', 'View my Badge Museum')}
          description={data
            ? t('badgeMuseum.summary', {
                defaultValue: '{{earned}} of {{total}} badges earned',
                earned: formatCount(data.earned),
                total: formatCount(data.total),
              })
            : t('badgeMuseum.loading', 'Loading badges…')}
          onClick={() => setOpen(true)}
          action={
            <span className="flex items-center gap-2">
              {earned.length > 0 && <span className="hidden sm:block"><MedalPodium medals={earned.slice(0, 3)} sizes={[24, 30]} /></span>}
              <ChevronRight aria-hidden className="size-4 text-zinc-400" />
            </span>
          }
        />
      </div>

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
      <div data-badge-order-open>
        <SettingsRow
          as="button"
          icon={<ThemedIcon icon="trophy" aria-hidden />}
          title={t('badgeOrder.open', 'Arrange badges by my name')}
          onClick={() => setOpen(true)}
          action={<ChevronRight aria-hidden className="size-4 text-zinc-400" />}
        />
      </div>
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
    <SettingsRow
      icon={<BadgeCheck />}
      title={t('badgeMuseum.earlySupporterSetting', 'Show my Early supporter badge')}
      htmlFor="settings-early-supporter"
      info={<p>{t('badgeMuseum.earlySupporterSettingHint', 'Beside your name, even when the Badge Museum is off.')}</p>}
      action={
        <Switch
          id="settings-early-supporter"
          aria-busy={saving}
          checked={checked}
          disabled={saving}
          className={FOCUS_RING_CLASS}
          onCheckedChange={(next) => void toggle(next)}
        />
      }
    />
  );
}

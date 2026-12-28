/**
 * Arrange your badges (Requests 0c38db9c)
 * =======================================
 * People drag the badges by their name into any order they like, with the
 * same hold, lift and slide as rearranging the menu (hooks/use-drag-reorder).
 * The "Under your name" line is in the list too: badges dragged below it sit
 * under the name, next to the @handle, instead of beside it.
 *
 * Saves on its own after every drop, into the public profile
 * (`customs.badgeOrder`, lib/badge-order), so everyone sees this order.
 * A drawer on phones and a dialog on computers. Same in the app
 * (components/Profile/BadgeOrderSheet.tsx).
 *
 * @module components/app/profile/BadgeOrderSheet
 */

import { usePremiumLook } from '@/hooks/use-premium-status';
import { PremiumArt } from '@/components/premium/PremiumArt';
import { useCallback, useContext, useEffect, useId, useMemo, useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Grip } from 'lucide-react';
import { Drawer, DrawerContent, DrawerDescription, DrawerHeader, DrawerTitle } from '@/components/ui/drawer';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { AuthContext } from '@/contexts/AuthContext';
import { useIsMobile } from '@/hooks/use-mobile';
import { useDragReorder } from '@/hooks/use-drag-reorder';
import { useAutoSave } from '@/hooks/use-auto-save';
import { useStreamerProgress } from '@/hooks/use-streamer-progress';
import { useEarlyAccess, useEarlySupporter } from '@/hooks/use-early-access';
import { useMilestones } from '@/hooks/use-milestones';
import { getAccountInfo, updateProfile } from '@/lib/api/dehub';
import { EARLY_SUPPORTER_OPEN_BY, EARLY_SUPPORTER_REQUEST_ID } from '@/lib/early-access';
import { showEarlySupporterBadge } from '@/lib/early-supporter-pref';
import {
  DEFAULT_BADGE_LAYOUT,
  UNDER_NAME_MARK,
  customsWithBadgeLayout,
  isDefaultBadgeLayout,
  layoutForCategoryWord,
  readCategoryAsWord,
  layoutToList,
  listToLayout,
  readBadgeLayout,
  writeBadgeLayout,
  type BadgeLayout,
  type NameBadgeId,
} from '@/lib/badge-order';
import { BadgeIcon } from '@/components/app/BadgeIcon';
import { useAppTheme } from '@/contexts/ThemeContext';
import { streamerBadgeBounds, streamerBadgeSvg, type StreamerBadgeId } from '@/lib/streamer-badge-art';
import { EarlySupporterBadgeArt } from '@/components/app/EarlySupporterChip';
import { AutoSaveStatus } from '@/components/app/settings/AutoSaveStatus';
import { CategoryBadge, categoryBadgeFor } from './ProfileNameBadges';
import { Switch } from '@/components/ui/switch';
import { cn } from '@/lib/utils';
import { PageRowsLoading } from '@/components/app/page-kit/PageRowsLoading';
import './badge-order.css';

const ART = 28;

interface BadgeOrderSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Your wallet address. */
  address: string;
  username?: string | null;
  /** Your holder badge's picture, when you have one. */
  badgeUrl?: string | null;
  /** State gallery: start from these customs, show every badge and save nothing. */
  preview?: Record<string, unknown>;
  /** State gallery: the customs a save would send. */
  onPreviewSave?: (customs: Record<string, unknown>) => void;
}

/** The streamer badge you wear, drawn without its showcase button. */
function StreamerArt({ id, size }: { id: StreamerBadgeId; size: number }) {
  const { theme } = useAppTheme();
  const instance = useId();
  const bounds = streamerBadgeBounds(id, theme);
  const height = bounds.bottom - bounds.top;
  const scale = size / height;
  return (
    <span style={{ position: 'relative', display: 'inline-block', width: (bounds.right - bounds.left) * scale, height: size, lineHeight: 0 }}>
      <span
        style={{ position: 'absolute', width: 120 * scale, height: 120 * scale, left: -bounds.left * scale, top: -bounds.top * scale }}
        className="[&>svg]:h-full [&>svg]:w-full"
        dangerouslySetInnerHTML={{ __html: streamerBadgeSvg(id, theme, true, instance, 'compact') }}
      />
    </span>
  );
}

export function BadgeOrderSheet({ open, onOpenChange, address, username, badgeUrl, preview, onPreviewSave }: BadgeOrderSheetProps) {
  const { t } = useTranslation();
  const isMobile = useIsMobile();
  const auth = useContext(AuthContext);
  const queryClient = useQueryClient();
  const [customs, setCustoms] = useState<Record<string, unknown> | null>(preview ?? null);
  const [layout, setLayout] = useState<BadgeLayout>(() => readBadgeLayout(preview));
  const [asWord, setAsWord] = useState<boolean>(() => readCategoryAsWord(preview));
  const [saved, setSaved] = useState<string>(() => `${writeBadgeLayout(readBadgeLayout(preview))}#${readCategoryAsWord(preview) ? 'word' : 'badge'}`);

  useEffect(() => {
    if (!open || preview || !address) return;
    let cancelled = false;
    getAccountInfo(address)
      .then((info) => {
        if (cancelled) return;
        const loaded = (info?.customs as Record<string, unknown> | undefined) ?? {};
        const stored = readBadgeLayout(loaded);
        setCustoms(loaded);
        setLayout(stored);
        setAsWord(readCategoryAsWord(loaded));
        setSaved(`${writeBadgeLayout(stored)}#${readCategoryAsWord(loaded) ? 'word' : 'badge'}`);
      })
      .catch(() => { if (!cancelled) setCustoms({}); });
    return () => { cancelled = true; };
  }, [open, address, preview]);

  // Which badges you wear right now; only those are listed.
  const streamer = useStreamerProgress(open ? address : null).data;
  const streamerCard = streamer?.cards.find((card) => card.id === streamer.selectedBadgeId && card.earnedAt);
  const earlyOpen = useEarlyAccess(EARLY_SUPPORTER_REQUEST_ID, EARLY_SUPPORTER_OPEN_BY);
  const early = useEarlySupporter(address, username ?? null, open && earlyOpen).data;
  const museum = useMilestones(open ? address : undefined).data;
  const category = categoryBadgeFor(customs);
  const mark = usePremiumLook(address);
  const has = useCallback((id: NameBadgeId): boolean => {
    if (preview) return true;
    switch (id) {
      case 'nft': return !!badgeUrl || !!mark;
      case 'streamer': return !!(streamer && streamer.totalStreams > 0 && streamerCard);
      case 'early': return earlyOpen && !!early && early.shipped >= 1 && showEarlySupporterBadge(customs, !!museum && !museum.hidden);
      case 'category': return !!category;
      default: return false;
    }
  }, [preview, badgeUrl, mark, streamer, streamerCard, earlyOpen, early, customs, museum, category]);

  const ids = useMemo(() => layoutToList(layout, has), [layout, has]);
  const onCommit = useCallback((next: string[]) => setLayout((prev) => listToLayout(next, prev)), []);
  const { order, draggingId, itemProps } = useDragReorder({ ids, onCommit, disabled: !customs, liftScale: 1.02 });

  const key = `${writeBadgeLayout(layout)}#${asWord ? 'word' : 'badge'}`;
  const save = async (): Promise<boolean> => {
    if (!customs) return false;
    const next = customsWithBadgeLayout(customs, layout, asWord);
    if (preview) { setCustoms(next); setSaved(key); onPreviewSave?.(next); return true; }
    try {
      await updateProfile({ customs: next });
      setCustoms(next);
      setSaved(key);
      auth?.patchUser?.({ customs: next } as never);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['profile'] }),
        queryClient.invalidateQueries({ queryKey: ['dehub-profile'] }),
      ]);
      return true;
    } catch {
      return false;
    }
  };
  const autoSave = useAutoSave({ pendingKey: customs && key !== saved ? key : null, delay: 0, save });

  const art = (id: NameBadgeId): ReactNode => {
    switch (id) {
      case 'nft': return mark ? <PremiumArt look={mark} style={{ width: ART, height: ART }} /> : <BadgeIcon src={badgeUrl ?? null} artworkSize={`${ART}px`} />;
      case 'streamer': {
        const id = (streamerCard?.id ?? (preview ? 'crowd' : null)) as StreamerBadgeId | null;
        return id ? <StreamerArt id={id} size={ART} /> : null;
      }
      case 'early': return <EarlySupporterBadgeArt size={ART} />;
      case 'category': return <CategoryBadge customs={customs} as="badge" />;
      default: return null;
    }
  };
  const label = (id: NameBadgeId): string => {
    switch (id) {
      case 'nft': return mark === 'crown' ? t('premium.crownLabel', 'Crown') : mark ? t('premium.markLabel', 'Blue tick') : t('badgeOrder.nft', 'Holder badge');
      case 'streamer': return streamerCard ? t(`live.progress.card.${streamerCard.id}.name`, t('badgeOrder.streamer', 'Streamer badge')) : t('badgeOrder.streamer', 'Streamer badge');
      case 'early': return t('badgeOrder.early', 'Early supporter');
      case 'category': return category ? t(category.labelKey) : t('badgeOrder.category', 'Creator or business');
      default: return '';
    }
  };

  const title = t('badgeOrder.title', 'Arrange your badges');
  const hint = t('badgeOrder.hint', 'Hold a badge and drag it. Drop it below the line to show it under your name.');
  const empty = ids.length <= 1;

  const body = (
    <>
      <div data-vaul-no-drag className="bo-scroll">
        {!customs && <PageRowsLoading rows={5} label={t('common.loading', 'Loading...')} className="py-3" />}
        {customs && empty && <p className="bo-note">{t('badgeOrder.empty', 'No badges by your name yet.')}</p>}
        {customs && !empty && (
          <>
            <p className="bo-lane">{t('badgeOrder.beside', 'Beside your name')}</p>
            <ul className="bo-list" data-badge-order-dragging={draggingId ? 'true' : undefined}>
              {order.map((id) => {
                const lifted = draggingId === id;
                if (id === UNDER_NAME_MARK) {
                  return (
                    <li key={id} {...itemProps(id)} data-badge-order-line className={cn('bo-row bo-row--line', lifted && 'bo-row--lifted')}>
                      <span className="bo-line-label">{t('badgeOrder.under', 'Under your name')}</span>
                      <span aria-hidden className="bo-line-rule" />
                      <Grip aria-hidden className="bo-grip" />
                    </li>
                  );
                }
                const badge = id as NameBadgeId;
                return (
                  <li key={id} {...itemProps(id)} data-badge-order-row={id} aria-label={label(badge)} className={cn('bo-row', lifted && 'bo-row--lifted')}>
                    <span aria-hidden className="bo-art">{art(badge)}</span>
                    <span className="bo-label">{label(badge)}</span>
                    <Grip aria-hidden className="bo-grip" />
                  </li>
                );
              })}
            </ul>
            {category && (
              <label data-category-word-switch className="bo-switch">
                <span className="bo-switch-text">
                  <span className="bo-label">{t('badgeOrder.asWord', 'Show {{name}} as a word', { name: t(category.labelKey) })}</span>
                  <span className="bo-switch-hint">{t('badgeOrder.asWordHint', 'A small grey word after your name instead of the badge.')}</span>
                </span>
                <Switch
                  checked={asWord}
                  disabled={!customs}
                  onCheckedChange={(on) => {
                    setAsWord(on);
                    if (on) setLayout((prev) => layoutForCategoryWord(prev));
                  }}
                />
              </label>
            )}
          </>
        )}
      </div>
      <div className="bo-actions">
        <button
          type="button"
          className="bo-chip"
          disabled={!customs || isDefaultBadgeLayout(layout)}
          onClick={() => setLayout({ beside: [...DEFAULT_BADGE_LAYOUT.beside], under: [...DEFAULT_BADGE_LAYOUT.under] })}
        >
          {t('badgeOrder.reset', 'Reset')}
        </button>
        <AutoSaveStatus status={autoSave.status} onRetry={autoSave.retry} />
      </div>
    </>
  );

  if (isMobile) {
    return (
      <Drawer open={open} onOpenChange={onOpenChange}>
        <DrawerContent glass hideHandle={false} data-badge-order className="flex max-h-[88dvh] flex-col px-3 text-white pb-[calc(12px_+_env(safe-area-inset-bottom))]">
          <DrawerHeader className="px-1 pb-2 pt-1 text-left">
            <DrawerTitle className="text-white">{title}</DrawerTitle>
            <DrawerDescription className="bo-hint">{hint}</DrawerDescription>
          </DrawerHeader>
          {body}
        </DrawerContent>
      </Drawer>
    );
  }
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent data-glass-menu data-badge-order className="flex max-h-[80vh] max-w-md flex-col rounded-2xl p-4 text-white">
        <DialogHeader className="text-left">
          <DialogTitle className="text-white">{title}</DialogTitle>
          <DialogDescription className="bo-hint">{hint}</DialogDescription>
        </DialogHeader>
        {body}
      </DialogContent>
    </Dialog>
  );
}

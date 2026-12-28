/**
 * Profile Select Sheet
 * ====================
 * Where a creator ticks several of their own posts and hides or deletes them in
 * one go.
 *
 * The same grid as "Arrange posts" beside it: tap a post to tick it, Select
 * all, or Shift-click for a range on a computer. Hide takes them off everyone
 * else's screen and can be undone here (Show), so it doesn't ask. Delete asks
 * once, then removes them. A post people own fractions of can't be deleted and
 * stays ticked, ready to be hidden instead.
 *
 * @module components/app/profile/ProfileSelectSheet
 */

import { useEffect, useMemo, useRef, useState, type MouseEvent } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Check, EyeOff } from 'lucide-react';
import { toast } from 'sonner';
import { Drawer, DrawerContent, DrawerDescription, DrawerHeader, DrawerTitle } from '@/components/ui/drawer';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useIsMobile } from '@/hooks/use-mobile';
import { deletePost, updateTokenVisibility } from '@/lib/api/dehub';
import { markPostDeleted } from '@/lib/deleted-posts-store';
import { runOnPosts, selectRange, togglePost, visibilityChange } from '@/lib/post-selection';
import { loadArrangeRows, type ArrangeRow } from './ProfileArrangeSheet';
import { PageRowsLoading } from '@/components/app/page-kit/PageRowsLoading';
import './profile-arrange.css';
import { LoadFailed } from '@/components/app/LoadFailed';
import { KitButton } from '@/components/app/page-kit/PageKit';

/** Far more than the arrange sheet: clearing out an old channel is the point here. */
const SELECT_LIMIT = 2000;
/** The confirm button lands where Delete was, so a double tap must not reach it. */
const DOUBLE_TAP_MS = 500;
/** Every list that shows the creator's own posts. */
const POST_LISTS = ['fraction-portfolio', 'unified-feed', 'dehub-user-content', 'dehub-profile'];

interface ProfileSelectSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The creator's wallet address. */
  address: string;
  /** State gallery: show these rows and change nothing. */
  preview?: ArrangeRow[];
}

export function ProfileSelectSheet({ open, onOpenChange, address, preview }: ProfileSelectSheetProps) {
  const { t } = useTranslation();
  const isMobile = useIsMobile();
  const queryClient = useQueryClient();
  const [rows, setRows] = useState<ArrangeRow[]>([]);
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [attempt, setAttempt] = useState(0);
  const [selected, setSelected] = useState<ReadonlySet<number>>(new Set());
  const [asking, setAsking] = useState(false);
  const [working, setWorking] = useState<{ on: 'hide' | 'show' | 'delete'; done: number; total: number } | null>(null);
  const lastTouched = useRef<number | null>(null);
  const askedAt = useRef(0);
  const busy = working !== null;

  useEffect(() => {
    if (!open) return;
    if (preview) { setRows(preview); setState('ready'); return; }
    if (!address) return;
    const abort = new AbortController();
    setState('loading');
    loadArrangeRows(address, abort.signal, { limit: SELECT_LIMIT, onPage: (loaded) => { if (!abort.signal.aborted) setRows(loaded); } })
      .then((loaded) => { if (!abort.signal.aborted) { setRows(loaded); setState('ready'); } })
      .catch(() => { if (!abort.signal.aborted) setState('failed'); });
    return () => abort.abort();
  }, [open, address, preview, attempt]);

  const order = useMemo(() => rows.map((row) => row.tokenId), [rows]);
  const chosen = selected.size;
  const allChosen = rows.length > 0 && chosen === rows.length;
  const change = useMemo(() => visibilityChange(rows, selected), [rows, selected]);

  const tap = (id: number, event: MouseEvent) => {
    if (busy) return;
    const range = event.shiftKey;
    const from = lastTouched.current;
    setSelected((current) => (range ? selectRange(order, current, from, id) : togglePost(current, id)));
    lastTouched.current = id;
    setAsking(false);
  };

  const toggleAll = () => {
    setSelected(allChosen ? new Set() : new Set(order));
    setAsking(false);
  };

  const ask = () => { askedAt.current = Date.now(); setAsking(true); };

  const refreshLists = () => {
    for (const key of POST_LISTS) void queryClient.invalidateQueries({ queryKey: [key] });
  };

  const setHidden = async () => {
    if (busy || change.ids.length === 0) return;
    if (preview) { onOpenChange(false); return; }
    const { hide, ids } = change;
    const on = hide ? 'hide' as const : 'show' as const;
    setWorking({ on, done: 0, total: ids.length });
    const result = await runOnPosts(
      ids,
      (id) => updateTokenVisibility(id, hide ? 'private' : 'public'),
      undefined,
      (done) => setWorking({ on, done, total: ids.length }),
    );
    if (result.done.length) {
      refreshLists();
      const changed = new Set(result.done);
      setRows((current) => current.map((row) => (changed.has(row.tokenId) ? { ...row, hidden: hide } : row)));
      toast.success(hide
        ? t('profile.select.hidden', 'Posts hidden. Only you can see them now.')
        : t('profile.select.shown', 'Everyone can see these posts again'));
    }
    if (result.failed.length) toast.error(t('profile.select.changeFailed', 'Some posts could not be changed. Try again.'));
    setWorking(null);
    lastTouched.current = null;
    setSelected(new Set(result.failed));
  };

  const remove = async () => {
    if (busy || Date.now() - askedAt.current < DOUBLE_TAP_MS) return;
    if (preview) { onOpenChange(false); return; }
    const ids = order.filter((id) => selected.has(id));
    setWorking({ on: 'delete', done: 0, total: ids.length });
    const result = await runOnPosts(
      ids,
      async (id) => {
        const answer = await deletePost(id);
        if (!answer.result) throw new Error('not deleted');
        markPostDeleted(id);
      },
      (error) => (error as { errorCode?: string })?.errorCode === 'FRACTION_HOLDERS',
      (done) => setWorking({ on: 'delete', done, total: ids.length }),
    );
    if (result.done.length) {
      refreshLists();
      const gone = new Set(result.done);
      setRows((current) => current.filter((row) => !gone.has(row.tokenId)));
      toast.success(t('profile.select.done', 'Posts deleted'));
    }
    if (result.held.length) toast.error(t('profile.select.held', "People own fractions of some posts, so those can't be deleted. You can hide them instead."));
    if (result.failed.length) toast.error(t('profile.select.failed', 'Some posts could not be deleted. Try again.'));
    setWorking(null);
    setAsking(false);
    lastTouched.current = null;
    setSelected(new Set([...result.held, ...result.failed]));
    if (!result.held.length && !result.failed.length) onOpenChange(false);
  };

  const untitled: Record<ArrangeRow['kind'], string> = {
    video: t('profile.tabs.videos', 'Video'),
    live: t('profile.tabs.live', 'Live'),
    image: t('profile.tabs.images', 'Image'),
    text: t('profile.tabs.posts', 'Post'),
  };
  const title = t('profile.select.title', 'Your posts');
  const hint = isMobile
    ? t('profile.select.hint', 'Tap posts to hide or delete them.')
    : t('profile.select.hintRange', 'Click posts to hide or delete them. Shift-click picks a range.');

  const body = (
    <>
      <div className="pa-select-row">
        <span aria-live="polite">{t('profile.select.chosen', { defaultValue: '{{total}} selected', total: chosen })}</span>
        <button type="button" className="pa-link" disabled={busy || state !== 'ready' || rows.length === 0} onClick={toggleAll}>
          {allChosen ? t('profile.select.none', 'Clear all') : t('profile.select.all', 'Select all')}
        </button>
      </div>
      <div data-vaul-no-drag className="pa-scroll">
        {state === 'loading' && rows.length === 0 && <PageRowsLoading rows={5} label={t('common.loading', 'Loading...')} className="py-3" />}
        {state === 'failed' && <LoadFailed onRetry={() => setAttempt((n) => n + 1)} />}
        {state === 'ready' && rows.length === 0 && <p className="pa-note">{t('profile.select.empty', 'You have no posts yet.')}</p>}
        {rows.length > 0 && (
          <ul className="pa-grid pa-grid--select">
            {rows.map((row) => {
              const label = row.title || untitled[row.kind];
              const on = selected.has(row.tokenId);
              return (
                <li key={row.tokenId} className={on ? 'pa-cell pa-cell--on' : 'pa-cell'}>
                  <button
                    type="button"
                    role="checkbox"
                    aria-checked={on}
                    aria-label={row.hidden ? `${label}, ${t('profile.select.hiddenTag', 'Hidden')}` : label}
                    disabled={busy}
                    onClick={(event) => tap(row.tokenId, event)}
                    className={on ? 'pa-tile pa-tile--pick pa-tile--on' : 'pa-tile pa-tile--pick'}
                  >
                    {row.image
                      ? <img src={row.image} alt="" loading="lazy" decoding="async" draggable={false} className="pa-tile-media" />
                      : <span className="pa-tile-text">{label}</span>}
                    {row.image && label && <span className="pa-tile-caption">{label}</span>}
                    {row.hidden && <span className="pa-hidden" aria-hidden><EyeOff size={13} strokeWidth={2.4} /></span>}
                    <span className="pa-tick" aria-hidden>{on && <Check size={14} strokeWidth={3} />}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
      {asking && !busy && <p className="pa-ask" role="alert">{t('profile.select.confirm', "Delete the selected posts? This can't be undone.")}</p>}
      <div className="pa-actions">
        <KitButton variant="quiet" className="whitespace-nowrap" disabled={busy} onClick={() => (asking ? setAsking(false) : onOpenChange(false))}>
          {asking ? t('profile.select.keep', 'Keep them') : t('common.cancel', 'Cancel')}
        </KitButton>
        {!asking && working?.on !== 'delete' && (
          <KitButton
            variant="quiet"
            className="flex-1 whitespace-nowrap tabular-nums md:flex-none md:min-w-[140px]"
            disabled={!busy && change.ids.length === 0}
            aria-busy={busy || undefined}
            onClick={setHidden}
          >
            {working
              ? working.on === 'hide'
                ? t('profile.select.hiding', { defaultValue: 'Hiding {{done}} of {{total}}', done: working.done, total: working.total })
                : t('profile.select.showing', { defaultValue: 'Showing {{done}} of {{total}}', done: working.done, total: working.total })
              : change.ids.length === 0
                ? t('profile.select.hide', 'Hide')
                : change.hide
                  ? t('profile.select.hideCount', { defaultValue: 'Hide {{total}}', total: change.ids.length })
                  : t('profile.select.showCount', { defaultValue: 'Show {{total}}', total: change.ids.length })}
          </KitButton>
        )}
        {(!working || working.on === 'delete') && <button
          type="button"
          data-keep-white
          className="pa-button pa-button--main pa-button--delete"
          disabled={!busy && chosen === 0}
          aria-busy={busy || undefined}
          onClick={asking ? remove : ask}
        >
          {working
            ? t('profile.select.deleting', { defaultValue: 'Deleting {{done}} of {{total}}', done: working.done, total: working.total })
            : chosen === 0
              ? t('common.delete', 'Delete')
              : t('profile.select.delete', { defaultValue: 'Delete {{total}}', total: chosen })}
        </button>}
      </div>
    </>
  );

  // Closing half way would hide which posts went and which stayed.
  const setOpen = (next: boolean) => { if (!busy) onOpenChange(next); };

  if (isMobile) {
    return (
      <Drawer open={open} onOpenChange={setOpen} dismissible={!busy}>
        <DrawerContent glass hideHandle={false} data-profile-arrange data-profile-select className="flex h-[88dvh] max-h-[88dvh] flex-col px-3 text-white pb-[calc(12px_+_env(safe-area-inset-bottom))]">
          <DrawerHeader className="px-0 pb-1 pt-1">
            <DrawerTitle className="text-white">{title}</DrawerTitle>
            <DrawerDescription className="pa-hint">{hint}</DrawerDescription>
          </DrawerHeader>
          {body}
        </DrawerContent>
      </Drawer>
    );
  }
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent data-glass-menu data-profile-arrange data-profile-select className="flex max-h-[84vh] max-w-3xl flex-col rounded-2xl p-4 text-white">
        <DialogHeader className="text-left">
          <DialogTitle className="text-white">{title}</DialogTitle>
          <DialogDescription className="pa-hint">{hint}</DialogDescription>
        </DialogHeader>
        {body}
      </DialogContent>
    </Dialog>
  );
}

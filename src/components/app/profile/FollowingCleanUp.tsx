import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useQueryClient } from '@tanstack/react-query';
import { AnimatePresence } from 'framer-motion';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { PanelSheet } from '@/components/app/page-kit/PanelSheet';
import { useReauthHandler } from '@/hooks/use-reauth-handler';
import { markUnfollowedFor } from '@/hooks/use-follow';
import { dropFromLists, dropPerson, readWholeView, refreshNetwork, waitOutBusy, type PeopleView, type UserListItem } from '@/hooks/use-network-people';
import { unfollowUsersBatch } from '@/lib/api/dehub';
import { formatCount } from '@/lib/format-count';
import { cn } from '@/lib/utils';

// 50 at a time: a list of thousands stays under the server's limit of 30 calls a minute.
const BATCH = 50;

interface CleanUp {
  picked: ReadonlySet<string>;
  toggle: (user: UserListItem) => void;
  clear: () => void;
  selectAll: () => Promise<void>;
  selecting: boolean;
  unfollow: () => Promise<void>;
  /** How far a running clean-up is, or null. */
  progress: { done: number; total: number } | null;
}

/** Picking people in your Following list and unfollowing them together. */
export function useFollowingCleanUp(viewer: string | null | undefined, profile: string, view: PeopleView, on: boolean): CleanUp {
  const { t } = useTranslation();
  const client = useQueryClient();
  const { handleApiError } = useReauthHandler();
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set());
  const [selecting, setSelecting] = useState(false);
  const [progress, setProgress] = useState<CleanUp['progress']>(null);
  const place = `${on}|${view.tab}|${view.filter ?? ''}`;
  const here = useRef(place);
  useEffect(() => { here.current = place; setPicked(new Set()); }, [place]);

  const toggle = useCallback((user: UserListItem) => {
    const address = user.address.toLowerCase();
    setPicked(old => {
      const next = new Set(old);
      if (!next.delete(address)) next.add(address);
      return next;
    });
  }, []);
  const clear = useCallback(() => setPicked(new Set()), []);

  const selectAll = useCallback(async () => {
    setSelecting(true);
    const asked = here.current;
    try {
      const all = await readWholeView(profile, view);
      if (here.current === asked) setPicked(new Set(all));
    } catch (err) {
      handleApiError(err, t('network.actionFailed', "That didn't work. Try again."));
    } finally {
      setSelecting(false);
    }
  }, [profile, view, handleApiError, t]);

  const unfollow = useCallback(async () => {
    const people = [...picked];
    let done = 0;
    let failed = 0;
    setProgress({ done, total: people.length });
    try {
      for (let i = 0; i < people.length; i += BATCH) {
        const some = people.slice(i, i + BATCH);
        const answer = await waitOutBusy(() => unfollowUsersBatch(some));
        const kept = new Set(answer.failed);
        const gone = some.filter(address => !kept.has(address));
        gone.forEach(address => {
          markUnfollowedFor(client, address);
          dropPerson(client, viewer, profile, address, ['following', 'friends']);
          dropFromLists(client, viewer, address);
        });
        setPicked(old => new Set([...old].filter(address => !gone.includes(address))));
        done += gone.length;
        failed += kept.size;
        setProgress({ done: done + failed, total: people.length });
      }
      if (failed) toast.warning(t('follow.nonFollowers.doneSome', { done, failed, defaultValue: 'Unfollowed {{done}} accounts. {{failed}} could not be unfollowed.' }));
      else toast.success(t('network.unfollowedMany', { count: done, defaultValue: 'Unfollowed {{count}} people' }));
    } catch (err) {
      handleApiError(err, t('network.actionFailed', "That didn't work. Try again."));
    } finally {
      setProgress(null);
      refreshNetwork(client, viewer);
    }
  }, [picked, client, viewer, profile, handleApiError, t]);

  return { picked, toggle, clear, selectAll, selecting, unfollow, progress };
}

/** Select all and Unfollow, under the list being cleaned up. */
export function CleanUpBar({ cleanUp, total, aboveNav }: { cleanUp: CleanUp; total: number; aboveNav: boolean }) {
  const { t } = useTranslation();
  const [asking, setAsking] = useState(false);
  const { picked, progress, selecting } = cleanUp;
  const count = picked.size;
  const everyone = count > 0 && count >= total;
  return (
    <>
      <div data-following-cleanup className={cn('flex shrink-0 gap-2 border-t border-white/10 px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3', aboveNav && 'max-md:pb-[calc(5.25rem+env(safe-area-inset-bottom))]')}>
        <Button
          variant="secondary"
          loading={selecting}
          disabled={!!progress}
          onClick={everyone ? cleanUp.clear : () => void cleanUp.selectAll()}
          className="h-[42px] min-w-0 flex-1 text-[14px]"
        >
          {everyone ? t('network.selectNone', 'None') : t('migrate.selectAll', 'Select all')}
        </Button>
        <Button
          disabled={!count || !!progress || selecting}
          onClick={() => setAsking(true)}
          aria-live="polite"
          className="h-[42px] min-w-0 flex-[1.4] text-[14px] tabular-nums"
        >
          {progress
            ? t('follow.nonFollowers.working', { ...progress, defaultValue: 'Unfollowing {{done}} of {{total}}…' })
            : count ? t('assistantCards.unfollow', { count, defaultValue: 'Unfollow {{count}}' }) : t('network.unfollow', 'Unfollow')}
        </Button>
      </div>
      <AnimatePresence>
        {asking && (
          <PanelSheet
            key="unfollow"
            data-network-sheet=""
            title={t('network.unfollowMany', { count, n: formatCount(count), defaultValue: 'Unfollow {{n}} people?' })}
            onClose={() => setAsking(false)}
          >
            <div className="flex flex-col gap-2 px-1 pb-1 pt-1">
              <Button onClick={() => { setAsking(false); void cleanUp.unfollow(); }} className="h-[42px] w-full text-[14px]">
                {t('network.unfollow', 'Unfollow')}
              </Button>
              <Button variant="ghost" onClick={() => setAsking(false)} className="h-[42px] w-full text-[14px]">{t('common.cancel', 'Cancel')}</Button>
            </div>
          </PanelSheet>
        )}
      </AnimatePresence>
    </>
  );
}

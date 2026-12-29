import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import i18n from '@/i18n';
import { useAuth } from '@/contexts/AuthContext';
import { formatCount } from '@/lib/format-count';
import { DONE_SNOOZE_MS, NOT_NOW_SNOOZE_MS, snoozeFollowAllOffer, subscribeFollowAllOffer } from '@/lib/follow-all-streak';
import type { BulkFollowAudience } from '@/lib/api/dehub/social';
import type { FollowAllOfferStage } from './FollowAllOfferSheet';

const FollowAllOfferSheet = lazy(() => import('./FollowAllOfferSheet'));

const POLL_MS = 1500;

/**
 * After ten follows in a row (or a tap on "Follow all" on the suggestions),
 * offers to follow a whole group at once. The server follows them in the
 * background, quietly; this polls its progress and shows the result.
 * Mounted at the App root next to <NonFollowerOffer />.
 */
export function FollowAllOffer() {
  const { isAuthenticated } = useAuth();
  const queryClient = useQueryClient();
  const [shown, setShown] = useState(false);
  const [open, setOpen] = useState(false);
  const [stage, setStage] = useState<FollowAllOfferStage>('loading');
  const [options, setOptions] = useState<Record<BulkFollowAudience, number> | null>(null);
  const [audience, setAudience] = useState<BulkFollowAudience | null>(null);
  const [total, setTotal] = useState(0);
  const [progress, setProgress] = useState({ done: 0, failed: 0 });
  const pollRef = useRef<number | null>(null);
  const openRef = useRef(false);
  openRef.current = open;
  const stageRef = useRef(stage);
  stageRef.current = stage;

  const stopPolling = () => {
    if (pollRef.current) window.clearTimeout(pollRef.current);
    pollRef.current = null;
  };
  useEffect(() => stopPolling, []);

  const finish = useCallback((done: number, failed: number) => {
    stopPolling();
    setProgress({ done, failed });
    setStage('done');
    snoozeFollowAllOffer(DONE_SNOOZE_MS);
    if (!openRef.current) toast.success(i18n.t('follow.followAll.doneToast', 'Followed {{done}} people', { done: formatCount(done) }));
    void queryClient.invalidateQueries({ queryKey: ['dehub-profile'] });
    void queryClient.invalidateQueries({ queryKey: ['user-follow-status'] });
    void queryClient.invalidateQueries({ predicate: q => String(q.queryKey[0] ?? '').toLowerCase().includes('follow') });
  }, [queryClient]);

  const poll = useCallback(async () => {
    try {
      const { getBulkFollowStatus } = await import('@/lib/api/dehub');
      const job = await getBulkFollowStatus();
      if (!job) { finish(0, 0); return; }
      if (job.total) setTotal(job.total);
      setProgress({ done: job.done, failed: job.failed });
      if (!job.running) { finish(job.done, job.failed); return; }
    } catch { /* keep polling; a blip should not end the job on screen */ }
    pollRef.current = window.setTimeout(() => void poll(), POLL_MS);
  }, [finish]);

  useEffect(() => {
    if (!isAuthenticated) return;
    return subscribeFollowAllOffer(async (manual) => {
      // Already running: the sheet is showing its progress, just bring it back.
      if (stageRef.current === 'working') { setOpen(true); return; }
      if (manual) {
        setStage('loading');
        setOptions(null);
        setShown(true);
        setOpen(true);
      }
      try {
        const { getBulkFollowOptions } = await import('@/lib/api/dehub');
        const { options: o, job } = await getBulkFollowOptions();
        if (job?.running) {
          setAudience(job.audience);
          setTotal(job.total);
          setProgress({ done: job.done, failed: job.failed });
          setStage('working');
          setShown(true);
          setOpen(true);
          pollRef.current = window.setTimeout(() => void poll(), POLL_MS);
          return;
        }
        // Raised by a run of follows: only worth showing when there is someone left to follow.
        if (!manual && o.everyone < 2) return;
        setOptions(o);
        setStage('offer');
        setProgress({ done: 0, failed: 0 });
        setShown(true);
        setOpen(true);
      } catch {
        if (manual) setStage('error');
      }
    });
  }, [isAuthenticated, poll]);

  const pick = (a: BulkFollowAudience) => {
    setAudience(a);
    setTotal(options?.[a] ?? 0);
    setStage('confirm');
  };

  const confirm = async () => {
    if (!audience) return;
    setStage('working');
    setProgress({ done: 0, failed: 0 });
    try {
      const { startBulkFollow } = await import('@/lib/api/dehub');
      const job = await startBulkFollow(audience);
      if (job.total) setTotal(job.total);
      if (!job.running) { finish(job.done, job.failed); return; }
      pollRef.current = window.setTimeout(() => void poll(), POLL_MS);
    } catch {
      setStage('error');
    }
  };

  const notNow = () => {
    snoozeFollowAllOffer(NOT_NOW_SNOOZE_MS);
    setOpen(false);
  };

  const onOpenChange = (next: boolean) => {
    // Swiping the offer away counts as Not now.
    if (!next && (stage === 'offer' || stage === 'confirm')) snoozeFollowAllOffer(NOT_NOW_SNOOZE_MS);
    setOpen(next);
  };

  if (!shown) return null;
  return (
    <Suspense fallback={null}>
      <FollowAllOfferSheet
        open={open}
        onOpenChange={onOpenChange}
        stage={stage}
        options={options}
        audience={audience}
        total={total}
        done={progress.done}
        failed={progress.failed}
        onPick={pick}
        onConfirm={() => void confirm()}
        onBack={() => setStage('offer')}
        onNotNow={notNow}
      />
    </Suspense>
  );
}

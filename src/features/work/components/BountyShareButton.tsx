import { lazy, Suspense, useState } from 'react';
import { useTranslation } from 'react-i18next';
import Share2 from "@/components/ui/cut-icons/feedshare";

import { bountyUrl } from '../seo';
import type { WorkJob } from '../types';

const ShareEntityDrawer = lazy(() =>
  import('@/components/app/ShareEntityDrawer').then((m) => ({ default: m.ShareEntityDrawer }))
);

export function BountyShareButton({ job, iconOnly = false }: { job: WorkJob; iconOnly?: boolean }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [activated, setActivated] = useState(false);

  return (
    <>
      <button
        type="button"
        data-no-navigate
        onClick={(event) => {
          event.preventDefault();
          event.stopPropagation();
          setActivated(true);
          setOpen(true);
        }}
        aria-label={t('comments.share')}
        className={iconOnly
          ? "shrink-0 inline-flex h-9 w-9 -mr-2 items-center justify-center rounded-lg text-white/70 hover:bg-white/10 hover:text-white transition-colors"
          : "shrink-0 inline-flex items-center gap-1.5 rounded-lg bg-white/10 px-3 py-1.5 text-xs font-medium text-white hover:bg-white/15 transition-colors"}
      >
        <Share2 className={iconOnly ? "w-4 h-4" : "w-3.5 h-3.5"} />{iconOnly ? null : <> {t('comments.share')}</>}
      </button>
      {activated && (
        <Suspense fallback={null}>
          <ShareEntityDrawer open={open} onOpenChange={setOpen} url={bountyUrl(job)} shareTitle={job.title} />
        </Suspense>
      )}
    </>
  );
}

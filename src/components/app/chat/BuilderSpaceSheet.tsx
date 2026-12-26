/**
 * Builder, inside the @assistant DM.
 *
 * Builds asked for in this chat start private: only their owner can open
 * them. This sheet lists them with where each one stands, opens one to try
 * it, and puts it on the Arcade ("Publish to Arcade") once its owner is happy.
 */
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { askConfirm } from '@/lib/ask';
import ArcadeIcon from '@/components/ui/cut-icons/arcade';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { useAuth } from '@/contexts/AuthContext';
import { builderApi, type BuilderProjectSummary } from '@/lib/builder/api';
import { fetchBuildListings, publishToArcade, setBuildOnArcade } from '@/lib/builder/arcade';
import { PageRowsLoading } from '@/components/app/page-kit/PageRowsLoading';

const BUSY = new Set(['queued', 'generating', 'publishing', 'updating']);

export function BuilderSpaceButton({ className, compact }: { className?: string; compact?: boolean }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button
        variant="ghost"
        size="icon"
        aria-label={t('builderSpace.open', 'Builder')}
        title={t('builderSpace.open', 'Builder')}
        data-builder-space-button
        className={className}
        onClick={() => setOpen(true)}
      >
        <ArcadeIcon className={compact ? 'w-4 h-4' : 'w-5 h-5'} />
      </Button>
      {open && <BuilderSpaceSheet open={open} onOpenChange={setOpen} />}
    </>
  );
}

function stateOf(project: BuilderProjectSummary, listing: { arcade: boolean } | undefined) {
  if (BUSY.has(project.status)) return 'building' as const;
  if (project.status === 'error' && project.version < 1) return 'failed' as const;
  if (listing?.arcade) return 'arcade' as const;
  if (listing) return 'store' as const;
  return project.is_public ? 'public' as const : 'private' as const;
}

export function BuilderSpaceSheet({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const { t } = useTranslation();
  const { walletAddress } = useAuth();
  const wallet = walletAddress?.toLowerCase() ?? null;
  const queryClient = useQueryClient();
  const [busyId, setBusyId] = useState<string | null>(null);

  const builds = useQuery({
    queryKey: ['builder-space', wallet],
    queryFn: async () => {
      const { projects } = await builderApi.list();
      const ids = projects.map((p) => p.miniapp_app_id).filter((id): id is string => !!id);
      const listings = await fetchBuildListings(ids).catch(() => ({}));
      return { projects, listings };
    },
    enabled: open && !!wallet,
    // A build in progress settles in a minute or two: keep the row honest.
    refetchInterval: (query) => (query.state.data?.projects.some((p) => BUSY.has(p.status)) ? 5_000 : false),
  });

  const run = async (id: string, fn: () => Promise<unknown>, done: string) => {
    setBusyId(id);
    try {
      await fn();
      toast.success(done);
      await queryClient.invalidateQueries({ queryKey: ['builder-space'] });
      await queryClient.invalidateQueries({ queryKey: ['arcade-builds'] });
      await queryClient.invalidateQueries({ queryKey: ['game-projects'] });
      await queryClient.invalidateQueries({ queryKey: ['builder-showcase'] });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : String(e));
    } finally {
      setBusyId(null);
    }
  };

  const labels = {
    building: t('builderSpace.state.building', 'Building…'),
    failed: t('builderSpace.state.failed', "Didn't build"),
    private: t('builderSpace.state.private', 'Private · only you'),
    public: t('builderSpace.state.public', 'Public link'),
    store: t('builderSpace.state.store', 'In the app store'),
    arcade: t('builderSpace.state.arcade', 'On the Arcade'),
  };

  const projects = builds.data?.projects ?? [];

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" data-builder-space className="w-full sm:max-w-md overflow-y-auto">
        <SheetHeader>
          <SheetTitle>{t('builderSpace.title', 'Builder')}</SheetTitle>
          <SheetDescription>
            {t('builderSpace.intro', 'Tell @assistant what to build in this chat. New builds stay private until you publish them.')}
          </SheetDescription>
        </SheetHeader>

        {!wallet ? (
          <p className="mt-6 text-sm text-muted-foreground">{t('builderSpace.signIn', 'Sign in to see your builds.')}</p>
        ) : builds.isLoading ? (
          <PageRowsLoading rows={4} label={t('builderSpace.loading', 'Loading your builds…')} className="mt-6" />
        ) : builds.isError ? (
          <div className="mt-6 space-y-2">
            <p className="text-sm text-muted-foreground">{t('builderSpace.loadError', "Couldn't load your builds.")}</p>
            <Button size="sm" variant="secondary" onClick={() => void builds.refetch()}>{t('common.retry', 'Retry')}</Button>
          </div>
        ) : projects.length === 0 ? (
          <div data-builder-space-empty className="mt-6 space-y-1">
            <p className="text-sm font-medium">{t('builderSpace.emptyTitle', 'No builds yet')}</p>
            <p className="text-sm text-muted-foreground">{t('builderSpace.emptyHint', 'Try "build me a snake game" in this chat.')}</p>
          </div>
        ) : (
          <ul className="mt-4 divide-y divide-white/10">
            {projects.map((project) => {
              const listing = project.miniapp_app_id ? builds.data?.listings[project.miniapp_app_id] : undefined;
              const state = stateOf(project, listing);
              const ready = project.version > 0 && !BUSY.has(project.status);
              const pending = busyId === project.id;
              return (
                <li key={project.id} data-builder-space-row className="flex items-center gap-3 py-3">
                  <span aria-hidden className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-white/[0.06] text-xl">
                    {project.emoji || '✨'}
                  </span>
                  <div className="min-w-0 flex-1">
                    <Link
                      to={`/builder/preview/${project.id}`}
                      onClick={() => onOpenChange(false)}
                      className="block truncate text-sm font-semibold hover:underline"
                    >
                      {project.name}
                    </Link>
                    <p className="truncate text-xs text-muted-foreground">{labels[state]}</p>
                  </div>
                  <div className="flex flex-col items-end">
                  {state === 'arcade' ? (
                    <Button
                      size="sm"
                      variant="secondary"
                      loading={pending}
                      disabled={busyId !== null}
                      onClick={() => void run(project.id, () => setBuildOnArcade(project.id, wallet, false), t('builderSpace.removed', 'Taken off the Arcade'))}
                    >
                      {t('builderSpace.unlist', 'Unlist')}
                    </Button>
                  ) : (
                    <Button
                      size="sm"
                      loading={pending}
                      disabled={!ready || busyId !== null}
                      data-publish-arcade
                      onClick={() => void run(project.id, () => publishToArcade(project.id, wallet), t('builderSpace.published', 'On the Arcade now'))}
                    >
                      {t('builderSpace.publish', 'Publish to Arcade')}
                    </Button>
                  )}
                  <Button size="sm" variant="ghost" className="text-red-500"
                    disabled={busyId !== null || state === 'building'}
                    onClick={async () => {
                      if (!(await askConfirm(t('builderSpace.deleteWarning', 'Permanently delete “{{name}}”, all versions, play counts and scores? This cannot be undone.', { name: project.name || project.id }), { action: t('common.delete', 'Delete'), danger: true }))) return;
                      void run(project.id, async () => {
                        const result = await builderApi.remove(project.id);
                        if (!result.ok || (await builderApi.list()).projects.some(row => row.id === project.id)) {
                          throw new Error(t('builderSpace.deleteFailed', 'Deletion could not be verified.'));
                        }
                      }, t('builderSpace.deleted', 'Project deleted'));
                    }}>
                    {t('common.delete', 'Delete')}
                  </Button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}

        <div className="mt-6">
          <Button asChild variant="secondary" size="sm">
            <Link to="/arcade" onClick={() => onOpenChange(false)}>{t('builderSpace.viewArcade', 'View the Arcade')}</Link>
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}

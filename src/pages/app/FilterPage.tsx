/**
 * One filter — /filter/:id
 *
 * The link people share. Anyone can see it on a sample picture, who made it
 * and how many people used it. "Use in a Moment" opens the Moment creator with
 * it picked. The maker can delete it; anyone else can report it.
 */
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { SEOHead } from '@/components/SEOHead';
import { DeHubPageLoader } from '@/components/app/DeHubLoader';
import { KitButton, PageBody, PageEmpty, PageIsland, PageSection } from '@/components/app/page-kit/PageKit';
import { ThemedIcon } from '@/components/app/war/WarHudIcon';
import { FilterPreviewCard } from '@/components/app/filters/FilterPreviewCard';
import { copyFilterLink } from '@/components/app/stories/MomentFilters';
import { useAuth } from '@/contexts/AuthContext';
import { CALL_FACE_FILTERS } from '@/lib/calls/call-background';
import { formatCount } from '@/lib/format-count';
import { askConfirm } from '@/lib/ask';
import { deleteFilter, filterLink, getFilter, isFilterId, reportFilter, setPendingFilter } from '@/lib/made-filters';
import { useStoriesStore } from '@/store/storiesStore';

const REPORT_REASONS = [
  ['spam_misleading', 'Spam'],
  ['infringes_rights', 'Uses someone else’s brand or art'],
  ['sexual_content', 'Nudity or sexual content'],
  ['hateful_content', 'Hate'],
  ['violent_content', 'Violence'],
  ['other', 'Something else'],
] as const;

export default function FilterPage() {
  const { id = '' } = useParams<{ id: string }>();
  const { t } = useTranslation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { isAuthenticated, openLoginModal } = useAuth();
  const openCreator = useStoriesStore(s => s.openCreator);
  const [reporting, setReporting] = useState(false);
  const [busy, setBusy] = useState(false);
  const valid = isFilterId(id);
  const query = useQuery({
    queryKey: ['made-filters', 'one', id, isAuthenticated],
    queryFn: () => getFilter(id, isAuthenticated),
    enabled: valid,
    retry: false,
  });
  const filter = query.data?.filter;

  if (valid && query.isLoading) return <DeHubPageLoader />;
  if (!filter) {
    return (
      <div className="min-h-screen">
        <SEOHead title={t('madeFilters.notFound', { defaultValue: 'Filter not found' })} noindex />
        <PageIsland className="max-w-2xl mx-auto" back backFallback="/filters" title={t('madeFilters.pageTitle', { defaultValue: 'Filters' })} icon={<ThemedIcon icon="wand" alt="" className="h-[18px] w-[18px] object-contain" />} />
        <PageBody measure className="mx-auto">
          <PageEmpty
            icon="wand"
            title={t('madeFilters.notFound', { defaultValue: 'Filter not found' })}
            body={t('madeFilters.notFoundBody', { defaultValue: 'It was deleted, or it is being looked at after reports.' })}
            action={<Link to="/filters" data-kit-button="quiet">{t('madeFilters.browse', { defaultValue: 'See filters people made' })}</Link>}
          />
        </PageBody>
      </div>
    );
  }

  const by = filter.author.username ? `@${filter.author.username}` : filter.author.displayName || t('madeFilters.someone', { defaultValue: 'someone' });
  const face = CALL_FACE_FILTERS.find(choice => choice.id === filter.face && choice.id !== 'none');
  const title = t('madeFilters.metaTitle', { name: filter.name, by, defaultValue: '{{name}}: a filter by {{by}} on Riftn' });
  const description = t('madeFilters.metaDescription', { name: filter.name, defaultValue: 'Try the {{name}} filter on your Stories, or make and share your own filter on Riftn.' });

  const useInMoment = () => {
    const go = () => { setPendingFilter(filter); openCreator(); };
    if (!isAuthenticated) return openLoginModal({ then: go });
    go();
  };

  const remove = async () => {
    if (!await askConfirm(t('madeFilters.deleteAsk', { defaultValue: 'Delete this filter?' }), { action: t('common.delete'), danger: true })) return;
    setBusy(true);
    try {
      await deleteFilter(filter.id);
      queryClient.invalidateQueries({ queryKey: ['made-filters'] });
      toast.success(t('madeFilters.deleted', { defaultValue: 'Filter deleted' }));
      navigate('/filters', { replace: true });
    } catch {
      toast.error(t('madeFilters.deleteFailed', { defaultValue: "Couldn't delete it. Try again." }));
      setBusy(false);
    }
  };

  const report = (reason: string) => {
    const send = () => {
      void reportFilter(filter.id, reason)
        .then(() => toast.success(t('stories.reported', { defaultValue: 'Thanks. We will take a look.' })))
        .catch(() => toast.error(t('stories.reportFailed', { defaultValue: "Couldn't send the report. Try again." })));
      setReporting(false);
    };
    if (!isAuthenticated) return openLoginModal({ then: send });
    send();
  };

  return (
    <div className="min-h-screen">
      <SEOHead
        title={title}
        description={description}
        url={filterLink(filter.id)}
        image="https://riftn.com/og/filters.jpg"
        jsonLd={{ '@context': 'https://schema.org', '@type': 'CreativeWork', name: filter.name, description, url: filterLink(filter.id), author: { '@type': 'Person', name: by } }}
      />
      <PageIsland
        className="max-w-2xl mx-auto"
        back
        backFallback="/filters"
        icon={<ThemedIcon icon="wand" alt="" className="h-[18px] w-[18px] object-contain" />}
        title={filter.name}
        subtitle={t('madeFilters.byAndUses', { by, count: formatCount(filter.uses), defaultValue: 'By {{by}} · Used by {{count}}' })}
      />
      <PageBody measure className="mx-auto">
        <PageSection>
          <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-start">
            <FilterPreviewCard filter={filter} className="w-[220px] shrink-0" />
            <div className="flex w-full flex-col gap-3">
              {filter.hidden && (
                <p className="text-[13px] text-red-300">{t('madeFilters.hiddenNote', { defaultValue: 'Hidden after reports while it is looked at. Only you can see it.' })}</p>
              )}
              <p className="text-[14px] leading-snug opacity-80">
                {t('madeFilters.pageBody', { defaultValue: 'Use it on a photo or video Story. Photos get the whole look; videos get the wash, edges and frame.' })}
              </p>
              {face && (
                <p className="text-[14px] leading-snug opacity-80">
                  {t('madeFilters.facePropNote', { prop: t(face.labelKey, face.label), defaultValue: 'Comes with a face prop ({{prop}}) that follows your face on video calls.' })}
                </p>
              )}
              <KitButton onClick={useInMoment}>{t('madeFilters.useInMoment', { defaultValue: 'Use in a Story' })}</KitButton>
              <KitButton variant="quiet" onClick={() => void copyFilterLink(filter, t)}>{t('madeFilters.share', { defaultValue: 'Share' })}</KitButton>
              {filter.mine ? (
                <button type="button" data-kit-button="quiet" className="text-red-300" disabled={busy} onClick={() => void remove()}>
                  {t('madeFilters.delete', { defaultValue: 'Delete filter' })}
                </button>
              ) : (
                <KitButton variant="quiet" onClick={() => setReporting(r => !r)}>{t('madeFilters.report', { defaultValue: 'Report' })}</KitButton>
              )}
              {reporting && (
                <div className="flex flex-col gap-2" role="group" aria-label={t('madeFilters.whyReport', { defaultValue: "What's wrong with this filter?" })}>
                  <p className="text-[14px] font-semibold">{t('madeFilters.whyReport', { defaultValue: "What's wrong with this filter?" })}</p>
                  {REPORT_REASONS.map(([key, label]) => (
                    <KitButton key={key} variant="quiet" onClick={() => report(key)}>{t(`madeFilters.reasons.${key}`, { defaultValue: label })}</KitButton>
                  ))}
                </div>
              )}
              <Link to="/filters" className="text-[14px] underline-offset-2 hover:underline opacity-80">
                {t('madeFilters.browse', { defaultValue: 'See filters people made' })}
              </Link>
            </div>
          </div>
        </PageSection>
      </PageBody>
    </div>
  );
}

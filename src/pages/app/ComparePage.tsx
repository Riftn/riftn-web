import { useImmersivePage } from '@/components/app/navigation/ImmersiveSearch';
import { ComparisonCells } from '@/components/app/ComparisonCells';
import { memo, useCallback, useDeferredValue, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { SEOHead } from '@/components/SEOHead';
import { PageBody, PageIsland, PageSection, PageEmpty, KitButton } from '@/components/app/page-kit/PageKit';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { CATEGORIES, FEATURES, PLATFORMS, COMPETITOR_REVIEWED_ON, UPDATES_REVIEWED_ON, SOURCES, COMPARISON_FALLBACK_NOTES, STATUS_LABELS, entryFor, featureTotals, filterFeatures, isReviewNote, markFor, type ComparisonFeature, type Mark, type PlatformId } from '@/data/platform-comparison';
import { comparisonSorts, sortFeatures, supportCount, type ComparisonSort } from '@/data/platform-comparison-sort';
import { BRAND_MARKS } from '@/data/platform-comparison-marks';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useFilledList } from '@/hooks/use-filled-list';
import { cn } from '@/lib/utils';
import { shortDay } from '@/lib/short-date';

type Column = { id: PlatformId | 'dehub'; name: string; short: string };
const SHORT: Partial<Record<PlatformId, string>> = { x: 'X', instagram: 'Insta', facebook: 'Facebook', farcaster: 'Farcaster', mastodon: 'Mastodon' };
const ALL_TOTALS = featureTotals();
type View = 'all' | 'social' | 'lacks';
/** Riftn's built-in creator suite. Rivals ship these as separate apps or not at all, so Social only leaves them out. */
const EDITOR_CATEGORIES = new Set(['Video editing', 'Design and documents', 'Charts and data', 'Presentations and exports']);
const inView = (feature: ComparisonFeature, view: View) =>
  view === 'all' || (view === 'social' ? !EDITOR_CATEGORIES.has(feature.category) : markFor(entryFor(feature, 'dehub')) !== 'yes');
/** Stable i18n key for a section title: "Posts and discovery" -> "postsAndDiscovery". */
const categoryKey = (category: string) => category.toLowerCase().replace(/[^a-z0-9]+(.)?/g, (_, c: string | undefined) => (c ? c.toUpperCase() : ''));
/** Riftn first, then everyone else from most features to fewest. */
const COLUMNS: Column[] = [
  { id: 'dehub', name: 'Riftn', short: 'Riftn' },
  ...[...PLATFORMS].sort((a, b) => ALL_TOTALS[b.id].yes - ALL_TOTALS[a.id].yes).map(p => ({ id: p.id, name: p.name, short: SHORT[p.id] ?? p.name })),
];

function BrandMark({ id, className }: { id: string; className?: string }) {
  const mark = BRAND_MARKS[id];
  return (
    <svg viewBox={mark.viewBox} className={className} aria-hidden="true" style={{ color: mark.color ?? undefined }}>
      <path d={mark.d} fill="currentColor" />
    </svg>
  );
}

function MarkGlyph({ mark }: { mark: Mark }) {
  if (mark === 'yes') return <svg viewBox="0 0 16 16" className="h-4 w-4" aria-hidden="true"><path d="M3.5 8.5l3 3 6-7" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></svg>;
  if (mark === 'partial') return <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" aria-hidden="true"><circle cx="8" cy="8" r="5.5" fill="none" stroke="currentColor" strokeWidth="1.6" /><path d="M8 2.5a5.5 5.5 0 0 1 0 11z" fill="currentColor" /></svg>;
  if (mark === 'no') return <svg viewBox="0 0 16 16" className="h-3 w-3" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg>;
  return <span className="block h-1 w-1 rounded-full bg-current" aria-hidden="true" />;
}

/** Tints the Riftn column in the text colour, so it reads on dark and light themes alike. */
const DEHUB_TINT = { backgroundImage: 'linear-gradient(color-mix(in srgb, currentColor 9%, transparent), color-mix(in srgb, currentColor 9%, transparent))' };
const HALF_FILL = { backgroundImage: 'linear-gradient(90deg, transparent 50%, currentColor 50%)' };
const MARK_TONE: Record<Mark, string> = {
  yes: 'text-emerald-500',
  partial: 'text-amber-500',
  no: 'text-rose-500/80',
  unknown: 'text-zinc-400 opacity-40',
};

// Keep one keyboard stop per feature. Every cell opens the same evidence dialog.
const FeatureRow = memo(function FeatureRow({ feature, name, labels, onOpen, subtitle }: {
  feature: ComparisonFeature;
  name: string;
  subtitle?: string;
  labels: Record<Mark, string>;
  onOpen: (feature: ComparisonFeature) => void;
}) {
  const immersive = useImmersivePage();
  return (
    <tr className="group cursor-pointer" onClick={() => onOpen(feature)}>
      <th scope="row" className="sticky left-0 z-10 border-b border-r border-white/10 bg-background p-0 text-left font-normal group-hover:shadow-[inset_0_0_0_100px_color-mix(in_srgb,currentColor_5%,transparent)]">
        <button type="button" className="block w-[136px] break-words px-3 py-2 text-left text-[12.5px] leading-snug text-white sm:w-[190px] sm:text-[13px]">
          {name}
          {subtitle && <span className="mt-1 block text-[11px] text-zinc-400">{subtitle}</span>}
        </button>
      </th>
      <ComparisonCells defer={immersive} columns={COLUMNS.length}
        summary={() => COLUMNS.map(col => col.name + ' ' + labels[markFor(entryFor(feature, col.id))]).join(', ')}>
      {() => COLUMNS.map(col => {
        const mark = markFor(entryFor(feature, col.id));
        return (
          <td key={col.id} title={`${col.name}: ${labels[mark]}`} aria-label={labels[mark]}
            className={cn('h-9 border-b border-white/10 p-0 text-center text-base group-hover:bg-white/[0.04]', MARK_TONE[mark])}
            style={col.id === 'dehub' ? DEHUB_TINT : undefined}>
            {mark === 'yes' ? '\u2713' : mark === 'partial' ? <span aria-hidden="true" className="inline-block h-3 w-3 rounded-full border-[1.5px] border-current align-middle" style={HALF_FILL} /> : mark === 'no' ? '\u00d7' : '\u2022'}
          </td>
        );
      })}
      </ComparisonCells>
    </tr>
  );
});

/** More than a screen of them. */
const FIRST_ROWS = 16;

export default function ComparePage() {
  const { t, i18n } = useTranslation();
  const locale = (i18n.resolvedLanguage ?? i18n.language)?.replace('_', '-');
  const percentFormat = useMemo(() => new Intl.NumberFormat(locale, { style: 'percent' }), [locale]);
  const percent = (part: number, whole: number) => percentFormat.format(whole ? part / whole : 0);
  const copy = useCallback((key: string, fallback: string, vars: Record<string, string | number> = {}) => t(`comparison.${key}`, { defaultValue: fallback, ...vars }), [t]);
  // Feature names and section titles are English in the data file; each has a key so the table reads in the viewer's language.
  const featureName = useCallback((feature: ComparisonFeature) => t(`comparison.f.${feature.id}`, { defaultValue: feature.name }), [t]);
  const categoryName = (category: string) => t(`comparison.c.${categoryKey(category)}`, { defaultValue: category });
  const [params, setParams] = useSearchParams();
  const sort = comparisonSorts.find(id => id === params.get('sort')) ?? 'category';
  const sortOptions: { id: ComparisonSort; label: string }[] = [
    { id: 'category', label: copy('sortCategory', 'Category') },
    { id: 'az', label: copy('sortAsc', 'A-Z') },
    { id: 'za', label: copy('sortDesc', 'Z-A') },
    { id: 'most', label: copy('sortMost', 'Most platforms') },
    { id: 'fewest', label: copy('sortFewest', 'Fewest platforms') },
  ];
  const search = params.get('q') ?? '';
  const query = useDeferredValue(search);
  const matrix = useRef<HTMLDivElement>(null);
  const view: View = params.get('view') === 'social' || params.get('view') === 'lacks' ? params.get('view') as View : 'all';
  const [open, setOpen] = useState<ComparisonFeature | null>(null);
  const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set());
  const filtered = useMemo(() => {
    // Match the English data and the translated name, so a search typed in the viewer's language still finds rows.
    const english = new Set(filterFeatures(query, 'all').map(feature => feature.id));
    const words = query.trim().toLocaleLowerCase(locale).split(/\s+/).filter(Boolean);
    return FEATURES.filter(feature => {
      if (!inView(feature, view)) return false;
      if (english.has(feature.id)) return true;
      const label = `${featureName(feature)} ${categoryName(feature.category)}`.toLocaleLowerCase(locale);
      return words.every(word => label.includes(word));
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, view, t, locale]);
  const totals = useMemo(() => (query || view !== 'all' ? featureTotals(filtered) : ALL_TOTALS), [filtered, query, view]);
  const sorted = useMemo(() => sort === 'category' ? filtered : sortFeatures(filtered, sort, featureName, locale),
    [filtered, sort, featureName, locale]);
  const groups = useMemo(() => CATEGORIES.map(category => {
    const rows = filtered.filter(f => f.category === category);
    return { category, rows, totals: featureTotals(rows) };
  }).filter(g => g.rows.length), [filtered]);
  // Some 850 rows of twelve cells: all in the first drawing kept a phone blank for three seconds.
  const order = useMemo(() => (sort === 'category' ? groups.flatMap(group => group.rows) : sorted), [sort, groups, sorted]);
  const [complete, setComplete] = useState(false);
  const filled = useFilledList(order, FIRST_ROWS, 24);
  const drawn = useMemo(() => new Set(complete ? order : filled), [complete, order, filled]);
  const resetMatrix = () => {
    setCollapsed(new Set());
    if (matrix.current) matrix.current.scrollTop = 0;
  };
  const jumpTo = (category: string) => {
    setComplete(true);
    setCollapsed(previous => {
      const next = new Set(previous);
      next.delete(category);
      return next;
    });
    requestAnimationFrame(() => {
      const table = matrix.current?.querySelector('table');
      if (!table || !matrix.current) return;
      const section = Array.from(table.tBodies).find(body => body.dataset.category === category);
      if (!section) return;
      matrix.current.scrollTop = section.offsetTop - (table.tHead?.offsetHeight ?? 0);
      section.querySelector('button')?.focus({ preventScroll: true });
    });
  };
  const allCollapsed = groups.length > 0 && groups.every(g => collapsed.has(g.category));
  const toggleGroup = (category: string) => setCollapsed(prev => {
    const next = new Set(prev);
    if (next.has(category)) next.delete(category); else next.add(category);
    return next;
  });
  const social = useMemo(() => featureTotals(FEATURES.filter(feature => inView(feature, 'social'))), []);
  const socialCount = FEATURES.filter(feature => inView(feature, 'social')).length;
  const lacking = FEATURES.filter(feature => inView(feature, 'lacks')).length;
  const rivals = COLUMNS.filter(c => c.id !== 'dehub');
  const runnerUp = rivals.reduce((top, c) => (ALL_TOTALS[c.id].yes > ALL_TOTALS[top.id].yes ? c : top), rivals[0]);
  const socialRunnerUp = rivals.reduce((top, c) => (social[c.id].yes > social[top.id].yes ? c : top), rivals[0]);
  const best = Math.max(...COLUMNS.map(c => totals[c.id].yes), 1);
  const markLabel = useMemo<Record<Mark, string>>(() => ({
    yes: copy('markYes', 'Has it'),
    partial: copy('markPartial', 'Partly, or through a separate app'),
    no: copy('markNo', 'Not offered'),
    unknown: copy('markUnknown', 'Not found in their docs'),
  }), [copy]);
  const unknown = open ? COLUMNS.filter(col => markFor(entryFor(open, col.id)) === 'unknown').map(col => col.name) : [];
  const setSort = (value: string) => {
    resetMatrix();
    const next = new URLSearchParams(params);
    if (value === 'category') next.delete('sort'); else next.set('sort', value);
    setParams(next, { replace: true });
  };
  const setQuery = (value: string) => {
    resetMatrix();
    const next = new URLSearchParams(params);
    if (value) next.set('q', value); else next.delete('q');
    setParams(next, { replace: true });
  };
  const setView = (value: View) => {
    resetMatrix();
    const next = new URLSearchParams(params);
    if (value === 'all') next.delete('view'); else next.set('view', value);
    setParams(next, { replace: true });
  };
  const resetFilters = () => {
    resetMatrix();
    const next = new URLSearchParams(params);
    next.delete('q');
    next.delete('view');
    setParams(next, { replace: true });
  };
  const views: { id: View; label: string }[] = [
    { id: 'all', label: copy('viewAll', 'All features') },
    { id: 'social', label: copy('viewSocial', 'Social only') },
    { id: 'lacks', label: copy('viewLacks', 'What Riftn lacks') },
  ];

  return (
    <>
      <SEOHead
        title={copy('seoTitle', 'Social Media Platforms Compared: 12 Apps, {{total}} Features', { total: FEATURES.length })}
        description={copy('seoDescription', 'YouTube, TikTok, Instagram, X, Facebook, Twitch, Mastodon, Bluesky, Farcaster and Riftn side by side: live video, tips, polls, data export and who lets you leave.')}
        url="https://riftn.com/compare"
        image="https://riftn.com/og/compare.jpg"
      />
      <PageIsland title={copy('title', 'Compare Riftn')} icon="glossary" back backFallback="/">
        <input type="search" aria-label={copy('search', 'Search features')} placeholder={copy('search', 'Search features')} value={search} onChange={event => setQuery(event.target.value)} className="mt-1 w-full rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-sm text-white placeholder:text-white/40 focus:outline-none" />
      </PageIsland>
      <PageBody>
        <PageSection>
          <h2 className="text-2xl font-semibold tracking-tight text-white">{copy('matrixHeadline', 'Who has the most features?')}</h2>
          <p className="mt-2 text-sm leading-relaxed text-zinc-400">
            {copy('matrixIntroRival', '{{count}} features, gathered from every platform’s own help pages, not only from Riftn’s list. Riftn has {{dehub}} ({{dehubShare}}), and {{rival}} is next with {{rivalCount}} ({{rivalShare}}). Riftn still lacks {{lacking}} of them.', {
              count: FEATURES.length, dehub: ALL_TOTALS.dehub.yes, dehubShare: percent(ALL_TOTALS.dehub.yes, FEATURES.length),
              rival: runnerUp.name, rivalCount: ALL_TOTALS[runnerUp.id].yes, rivalShare: percent(ALL_TOTALS[runnerUp.id].yes, FEATURES.length), lacking,
            })}
          </p>
          <p className="mt-2 text-sm leading-relaxed text-zinc-400">
            {copy('matrixSocialNote', 'About {{editor}} rows are Riftn’s built-in editor, design, chart and presentation tools, which the others ship as separate apps or not at all. Leave them out and it is {{dehub}} of {{count}} for Riftn against {{rivalCount}} for {{rival}}.', {
              editor: FEATURES.length - socialCount, dehub: social.dehub.yes, count: socialCount, rival: socialRunnerUp.name, rivalCount: social[socialRunnerUp.id].yes,
            })}
          </p>
          <p className="mt-3 flex flex-wrap gap-x-4 gap-y-2 text-sm">
            <a className="underline" href="/guides/best-decentralised-social-media-platforms-2026">{copy('decentralizedGuide', 'Best decentralized social media platforms')}</a>
            <a className="underline" href="/guides/top-10-alternative-social-media-apps-2026">{copy('alternativeGuide', 'Top 10 alternative social media apps')}</a>
          </p>
          <details className="mt-3 text-sm leading-relaxed">
            <summary className="cursor-pointer font-semibold text-white">{copy('liveChoiceTitle', 'Riftn or Bluesky for a live community?')}</summary>
            <p className="mt-2 text-zinc-400">{copy('liveChoiceBody', 'Riftn hosts the broadcast and live chat together. Bluesky’s Live Now badge sends viewers to Twitch or Streamplace. If you already stream there, use Bluesky to bring followers to the show. For a live Q&A inside the same app, start on Riftn.')}</p>
            <div className="my-2 flex flex-wrap gap-x-4 gap-y-2">
              <a className="underline" href="/guides/riftn-vs-hive-blog-vs-3speak-creator-rewards">{copy('rewardsGuide', 'Compare creator rewards on Riftn, Hive Blog and 3Speak')}</a>
              <a className="underline" href="/guides/social-networks-with-chronological-feeds-2026">{copy('timelineGuide', 'Find a chronological feed')}</a>
              <a className="underline" href="/guides/how-monetization-works-on-social-media-apps">{copy('paymentGuide', 'Compare fees on tips and subscriptions')}</a>
            </div>
            <a className="underline" href={SOURCES.bsky2026.url}>{SOURCES.bsky2026.title}</a>
          </details>
          <div className="mt-3 flex flex-wrap items-center gap-2" role="group" aria-label={copy('viewLabel', 'Which features to show')}>
            {views.map(option => (
              <button key={option.id} type="button" aria-pressed={view === option.id} onClick={() => setView(option.id)} className={cn('min-h-[34px] rounded-[10px] border px-3 py-1 text-xs font-medium transition-colors', view === option.id ? 'border-white bg-white text-black' : 'border-white/15 text-zinc-300 hover:border-white/40 hover:text-white')}>
                {option.label}
              </button>
            ))}
            {sort === 'category' && <button type="button" onClick={() => setCollapsed(allCollapsed ? new Set() : new Set(groups.map(g => g.category)))} className="ml-auto min-h-[34px] rounded-[10px] px-2 py-1 text-xs text-zinc-400 underline-offset-4 hover:text-white hover:underline">
              {allCollapsed ? copy('expandAll', 'Open all sections') : copy('collapseAll', 'Close all sections')}
            </button>}
          </div>
          <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-zinc-400">
            {(['yes', 'partial', 'no', 'unknown'] as Mark[]).map(mark => (
              <li key={mark} className="flex items-center gap-1.5"><span className={cn('grid h-4 w-4 place-items-center', MARK_TONE[mark])}><MarkGlyph mark={mark} /></span>{markLabel[mark]}</li>
            ))}
          </ul>
        </PageSection>

        {filtered.length === 0 ? (
          <PageEmpty icon="search" title={copy('empty', 'No matching features')} action={<KitButton onClick={resetFilters}>{copy('reset', 'Clear search')}</KitButton>} />
        ) : (
          <PageSection flush className="overflow-hidden">
          <div className="grid gap-2 px-3 py-2 text-sm sm:flex sm:items-center">
            <div className="flex min-w-0 items-center gap-2 text-zinc-400">
              <span className="shrink-0">{copy('sortBy', 'Sort by')}</span>
              <Select value={sort} onValueChange={setSort}>
                <SelectTrigger aria-label={copy('sortBy', 'Sort by')} className="h-11 min-w-0 flex-1 gap-2 text-white sm:w-auto"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {sortOptions.map(option => <SelectItem key={option.id} value={option.id}>{option.label}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            {sort === 'category' && <Select value="" onValueChange={jumpTo}>
              <SelectTrigger aria-label={copy('jumpCategory', 'Jump to category')} className="h-11 min-w-0 gap-2 text-white sm:w-auto"><SelectValue placeholder={copy('jumpCategory', 'Jump to category')} /></SelectTrigger>
              {/* The table scrolls to the category: focus going back to the button would pull it away. */}
              <SelectContent onCloseAutoFocus={event => event.preventDefault()}>
                {groups.map(group => <SelectItem key={group.category} value={group.category}>{categoryName(group.category)} ({group.rows.length})</SelectItem>)}
              </SelectContent>
            </Select>}
            <span aria-live="polite" className="sr-only">{filtered.length} {copy('features', 'features')}</span>
          </div>
          <div ref={matrix} data-compare-matrix data-kit-flat-skip className="relative max-h-[calc(100dvh-9.5rem)] overflow-auto overscroll-x-contain border-t border-white/10 bg-background lg:max-h-[calc(100dvh-7rem)]">
            <table className="relative w-max min-w-full border-separate border-spacing-0 text-sm">
              <thead>
                <tr>
                  <th scope="col" className="sticky left-0 top-0 z-30 w-[136px] min-w-[136px] border-b border-r border-white/10 bg-background px-3 py-2 text-left align-bottom text-[11px] font-medium text-zinc-400 sm:w-[190px] sm:min-w-[190px]">
                    {filtered.length} {copy('features', 'features')}
                  </th>
                  {COLUMNS.map(col => {
                    const total = totals[col.id];
                    const dehub = col.id === 'dehub';
                    return (
                      <th key={col.id} scope="col" title={col.name} className={cn('sticky top-0 z-20 w-[58px] min-w-[58px] border-b border-white/10 px-1 pb-2 pt-2.5 align-bottom font-normal', 'bg-background')} style={dehub ? DEHUB_TINT : undefined}>
                        <div className="flex flex-col items-center gap-1">
                          <span className={cn('grid h-7 w-7 place-items-center rounded-full', dehub ? 'bg-white text-black' : 'bg-white/[0.08] text-white')}>
                            <BrandMark id={col.id} className={dehub ? 'h-[18px] w-[18px]' : 'h-4 w-4'} />
                          </span>
                          <span className={cn('-mb-0.5 max-w-[56px] truncate pb-0.5 text-[11px] leading-none', dehub ? 'font-semibold text-white' : 'text-zinc-400')}>{col.short}</span>
                          <span className={cn('tabular-nums leading-none', dehub ? 'text-[15px] font-bold text-white' : 'text-[13px] font-semibold text-zinc-200')}>{total.yes}</span>
                          <span className="text-[11px] tabular-nums leading-none text-zinc-500" title={copy('shareHint', 'Share of every feature in the chart')}>{percent(total.yes, filtered.length)}</span>
                          <span className="block h-1 w-9 overflow-hidden rounded-full bg-white/10" aria-hidden="true">
                            <span className={cn('block h-full rounded-full', dehub ? 'bg-emerald-500' : 'bg-white/45')} style={{ width: `${Math.max(4, (total.yes / best) * 100)}%` }} />
                          </span>
                        </div>
                      </th>
                    );
                  })}
                </tr>
              </thead>
              {sort !== 'category' ? (
                <tbody>
                  {sorted.filter(feature => drawn.has(feature)).map(feature => (
                    <FeatureRow key={feature.id} feature={feature} name={featureName(feature)} labels={markLabel} onOpen={setOpen}
                      subtitle={sort === 'most' || sort === 'fewest'
                        ? `${supportCount(feature)}/${COLUMNS.length}  \u00b7  ${categoryName(feature.category)}`
                        : categoryName(feature.category)} />
                  ))}
                </tbody>
              ) : groups.map(group => (
                  <tbody key={group.category} data-category={group.category}>
                    <tr>
                      <th scope="rowgroup" className="sticky left-0 z-10 border-b border-r border-white/10 bg-zinc-900 p-0 text-left">
                        <button type="button" aria-expanded={!collapsed.has(group.category)} onClick={() => toggleGroup(group.category)} className="flex w-full items-center gap-1.5 px-3 pb-1.5 pt-3 text-left text-xs font-semibold text-zinc-400 hover:text-white">
                          <svg viewBox="0 0 16 16" className={cn('h-3 w-3 shrink-0 transition-transform', collapsed.has(group.category) && '-rotate-90')} aria-hidden="true"><path d="M4 6l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
                          <span className="min-w-0 flex-1">{categoryName(group.category)}</span>
                          <span className="font-normal text-zinc-500">{group.rows.length}</span>
                        </button>
                      </th>
                      {COLUMNS.map(col => (
                        <td key={col.id} className="border-b border-white/10 bg-zinc-900 px-1 pb-1.5 pt-3 text-center text-[11px] tabular-nums text-zinc-400" style={col.id === 'dehub' ? DEHUB_TINT : undefined} title={`${col.name}: ${group.totals[col.id].yes} / ${group.rows.length}`}>
                          {group.totals[col.id].yes}
                        </td>
                      ))}
                    </tr>
                    {!collapsed.has(group.category) && group.rows.filter(feature => drawn.has(feature)).map(feature => (
                      <FeatureRow key={feature.id} feature={feature} name={featureName(feature)} labels={markLabel} onOpen={setOpen} />
                    ))}
                  </tbody>
              ))}
            </table>
          </div>
          </PageSection>
        )}

        <PageSection className="mt-3">
          <details className="text-sm text-zinc-400">
            <summary className="cursor-pointer font-medium text-white">{copy('method', 'How to read this chart')}</summary>
            <div className="mt-3 space-y-3 leading-relaxed">
              <p>{copy('rivalMethod', 'How the list was built: we went through each platform’s own help centre, creator, premium, ads and developer pages and listed what they offer, then ticked every platform, Riftn included, against the whole list. Riftn gets a cross wherever it lacks something. Rival rows link to the help page they came from.')}</p>
              <p>{copy('matrixMethod', 'A tick means the platform documents the feature, sometimes with conditions such as eligibility or region. A half circle means it is only available through a separate app or has been announced. A cross means their docs say it is not offered. A dot means we could not find it in their official docs, which is not proof it is missing. Tap any feature for the details and sources.')}</p>
              <p>{copy('parity', 'Riftn web, Android and iOS capabilities differ. The iOS app does not offer crypto purchases or reward actions.')}</p>
              <p>{copy('peerReviewDate', 'Competitor documentation reviewed:')} {shortDay(`${COMPETITOR_REVIEWED_ON}T12:00:00Z`)} · {copy('updatedOn', 'updated')} {shortDay(`${UPDATES_REVIEWED_ON}T12:00:00Z`)}</p>
              <a href="/feedback" className="inline-block underline underline-offset-4">{copy('correction', 'Suggest a correction')}</a>
            </div>
          </details>
        </PageSection>
      </PageBody>

      <Dialog open={!!open} onOpenChange={value => { if (!value) setOpen(null); }}>
        <DialogContent className="max-h-[85dvh] overflow-y-auto sm:max-w-lg">
          {open && (
            <>
              <DialogHeader>
                <DialogTitle className="text-white">{featureName(open)}</DialogTitle>
                <DialogDescription className="sr-only">{categoryName(open.category)}</DialogDescription>
              </DialogHeader>
              <ul className="space-y-3">
                {COLUMNS.filter(col => markFor(entryFor(open, col.id)) !== 'unknown').map(col => {
                  const entry = entryFor(open, col.id);
                  const mark = markFor(entry);
                  const source = entry.source ? SOURCES[entry.source] : undefined;
                  return (
                    <li key={col.id} className="flex gap-3">
                      <span className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full bg-white/[0.08] text-white"><BrandMark id={col.id} className="h-3.5 w-3.5" /></span>
                      <div className="min-w-0 flex-1">
                        <p className="flex items-center gap-1.5 text-sm font-medium text-white">{col.name}<span className={cn('grid h-4 w-4 place-items-center', MARK_TONE[mark])}><MarkGlyph mark={mark} /></span>{mark !== 'yes' && <span className="text-xs font-normal text-zinc-400">{copy(`status.${entry.status}`, STATUS_LABELS[entry.status])}</span>}</p>
                        {!isReviewNote(entry.note) && <p className="mt-0.5 text-xs leading-relaxed text-zinc-400">{entry.note === COMPARISON_FALLBACK_NOTES.unavailable ? copy('unavailableOnRiftn', COMPARISON_FALLBACK_NOTES.unavailable) : entry.note}</p>}
                        {col.id === 'dehub' && open.iosRestricted && <p className="mt-0.5 text-xs text-zinc-400">{copy('ios', 'Purchase and reward actions are unavailable in the iOS app.')}</p>}
                        {source && <a className="mt-0.5 inline-block text-xs text-zinc-300 underline underline-offset-4 hover:text-white" href={source.url} target="_blank" rel="noopener noreferrer">{source.title}</a>}
                      </div>
                    </li>
                  );
                })}
              </ul>
              {unknown.length > 0 && <p className="text-xs leading-relaxed text-zinc-400">{markLabel.unknown}: {unknown.join(', ')}</p>}
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}

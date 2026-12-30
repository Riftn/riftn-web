import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { formatCount } from '@/lib/format-count';
import { useTranslation } from 'react-i18next';
import { clipName } from '@/i18n/motionClipNames';
import '@/i18n/registerMotionLibrary';
import { ArrowLeft, ArrowRight, Play } from 'lucide-react';
import { LoadFailed } from '@/components/app/LoadFailed';
import { KitButton } from '@/components/app/page-kit/PageKit';
import { PageTilesLoading } from '@/components/app/page-kit/PageRowsLoading';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { loadFeaturedMotionClips, loadMotionCatalog, searchMotionClips, type MotionClip } from '@/lib/creator/motionLibrary';
import { FadeRow } from '@/components/ui/fade-row';
import { spanText } from '@/lib/short-span';

function ClipPlayer({ clip }: { clip: MotionClip }) {
  const { t } = useTranslation();
  const [variant, setVariant] = useState(-1);
  const [compare, setCompare] = useState(false);
  const original = useRef<HTMLVideoElement>(null);
  const remake = useRef<HTMLVideoElement>(null);
  const wipe = useRef<HTMLDivElement>(null);
  const line = useRef<HTMLDivElement>(null);
  const sample = clip.variants[Math.max(0, variant)];
  const sync = () => {
    if (original.current && remake.current && Math.abs(original.current.currentTime - remake.current.currentTime) > .2)
      original.current.currentTime = remake.current.currentTime;
  };
  return <div>
    <div className="relative aspect-video overflow-hidden rounded-2xl bg-black">
      {compare && sample ? <>
        <video ref={remake} src={sample.url} poster={sample.poster} controls muted playsInline preload="metadata" className="h-full w-full object-contain"
          onTimeUpdate={sync} onSeeked={sync} onPlay={() => { sync(); void original.current?.play().catch(() => {}); }} onPause={() => original.current?.pause()} />
        <div ref={wipe} className="pointer-events-none absolute inset-0 bg-black" style={{ clipPath: 'inset(0 50% 0 0)' }}>
          <video ref={original} src={clip.url} poster={clip.poster} muted playsInline preload="metadata" className="h-full w-full object-contain" />
        </div>
        <div ref={line} className="pointer-events-none absolute inset-y-0 w-px bg-white" style={{ left: '50%' }} />
      </> : <video key={`${clip.id}:${variant}`} src={variant < 0 ? clip.url : sample?.url} poster={variant < 0 ? clip.poster : sample?.poster}
        controls playsInline preload="metadata" className="h-full w-full object-contain" />}
    </div>
    {compare && <label className="mt-3 flex items-center gap-3 text-xs text-white/70">
      <span>{t('motionLibrary.original')}</span><input type="range" min="0" max="100" defaultValue="50" aria-label={t('motionLibrary.compare')}
        className="min-h-11 min-w-0 flex-1 accent-white" onChange={event => { const value = Number(event.target.value); if (wipe.current) wipe.current.style.clipPath = `inset(0 ${100 - value}% 0 0)`; if (line.current) line.current.style.left = `${value}%`; }} /><span>{t('motionLibrary.remake')}</span>
    </label>}
    <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label={t('motionLibrary.versions')}>
      <button type="button" aria-pressed={!compare && variant < 0} onClick={() => { setCompare(false); setVariant(-1); }} className="min-h-11 rounded-[10px] border border-white/20 px-4 text-sm aria-pressed:border-white/60 aria-pressed:bg-white/15">{t('motionLibrary.original')}</button>
      {clip.variants.map((_, index) => <button key={index} type="button" aria-pressed={!compare && variant === index} onClick={() => { setCompare(false); setVariant(index); }} className="min-h-11 rounded-[10px] border border-white/20 px-4 text-sm aria-pressed:border-white/60 aria-pressed:bg-white/15">{t('motionLibrary.version', { count: index + 1 })}</button>)}
      {!!clip.variants.length && <button type="button" aria-pressed={compare} onClick={() => setCompare(value => !value)} className="min-h-11 rounded-[10px] border border-white/20 px-4 text-sm aria-pressed:border-white/60 aria-pressed:bg-white/15">{t('motionLibrary.compare')}</button>}
    </div>
  </div>;
}

/**
 * Motion clips for the studio. `grid` (default look) is a wall of looks to
 * start from; `showroom` (Scroller theme) plays one look large with a trending
 * row under it; `rail` is the older carousel section. All share one dialog.
 */
export function MotionLibraryShowcase({ onPick, onMaboroshi, variant = 'rail', extra }: { onPick: (clip: MotionClip, workflow: 'swap' | 'motion') => void; onMaboroshi?: (clip: MotionClip) => void; variant?: 'rail' | 'grid' | 'showroom'; extra?: ReactNode }) {
  const { t } = useTranslation();
  const [clips, setClips] = useState<MotionClip[]>([]);
  // The full library is a list of its own. Put in place of the page's looks, it
  // emptied the page behind it and moved the chips about.
  const [catalog, setCatalog] = useState<MotionClip[]>([]);
  const [catalogFailed, setCatalogFailed] = useState(false);
  const [total, setTotal] = useState(0);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [library, setLibrary] = useState(false);
  const [preview, setPreview] = useState<MotionClip | null>(null);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('All');
  const [shelf, setShelf] = useState('All');
  const [limit, setLimit] = useState(24);
  const rail = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let cancelled = false; setError(false);
    loadFeaturedMotionClips().then(data => { if (!cancelled) { setClips(data.clips); setTotal(data.total ?? data.clips.length); } }).catch(() => { if (!cancelled) setError(true); });
    return () => { cancelled = true; };
  }, [attempt]);
  useEffect(() => {
    if (!library || catalog.length) return;
    let cancelled = false; setCatalogFailed(false);
    loadMotionCatalog().then(data => { if (!cancelled) setCatalog(data.clips); }).catch(() => { if (!cancelled) setCatalogFailed(true); });
    return () => { cancelled = true; };
  }, [attempt, library, catalog.length]);
  // A clip opens at its top, and going back finds the list where it was left.
  const panel = useRef<HTMLDivElement>(null);
  const listTop = useRef(0);
  useLayoutEffect(() => { if (panel.current) panel.current.scrollTop = preview ? 0 : listTop.current; }, [preview]);
  const featured = clips.filter(clip => clip.variants.length && (category === 'All' || clip.category === category)).slice(0, 12);
  const results = searchMotionClips(catalog, query, shelf);
  const categories = ['All', ...new Set(clips.map(clip => clip.category))];
  const shelves = catalog.length ? ['All', ...new Set(catalog.map(clip => clip.category))] : categories;
  const choose = (clip: MotionClip, workflow: 'swap' | 'motion') => { setLibrary(false); setPreview(null); onPick(clip, workflow); };
  const actions = (clip: MotionClip) => <div className="mt-3 grid grid-cols-2 gap-2">
    <button type="button" onClick={() => choose(clip, 'swap')} className="min-h-11 rounded-xl bg-white px-3 py-2 text-sm font-semibold text-black">{t('motionLibrary.recast')}</button>
    <button type="button" onClick={() => choose(clip, 'motion')} className="min-h-11 rounded-xl border border-white/20 px-3 py-2 text-sm font-semibold">{t('motionLibrary.copyMotion')}</button>
    {onMaboroshi && <button type="button" onClick={() => { setLibrary(false); setPreview(null); onMaboroshi(clip); }} className="col-span-2 min-h-11 rounded-xl border border-white/20 px-3 py-2 text-sm font-semibold">{t('creator.toolMaboroshi')}</button>}
  </div>;
  const card = (clip: MotionClip) => <article key={clip.id} className="min-w-0">
    <button type="button" onClick={() => { listTop.current = panel.current?.scrollTop ?? 0; setPreview(clip); }} aria-label={t('motionLibrary.preview', { name: clipName(clip.name) })} className="group relative block aspect-[3/4] w-full overflow-hidden rounded-2xl bg-white/5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white">
      <img src={clip.poster} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover transition-transform group-hover:scale-105 motion-reduce:transition-none" />
      <span className="absolute bottom-3 left-3 flex h-11 w-11 items-center justify-center rounded-full bg-black/70"><Play className="h-4 w-4" /></span>
    </button>
    <h3 className="mt-3 truncate text-base font-semibold">{clipName(clip.name)}</h3>
    <p className="mt-1 text-xs text-white/60">{t(`motionLibrary.category${clip.category}`)} · {spanText({ second: Math.ceil(clip.seconds) })}</p>
  </article>;
  const dialog = <>
    <Dialog open={library || !!preview} onOpenChange={open => { if (!open) { setLibrary(false); setPreview(null); } }}>
      <DialogContent ref={panel} data-creator-library-panel className="max-h-[90dvh] sm:max-w-6xl overflow-y-auto border-white/15 bg-[#111214] p-4 text-white sm:p-6">
        <DialogTitle className="pr-10">{preview ? clipName(preview.name) : t('motionLibrary.title')}</DialogTitle>
        {preview ? <><ClipPlayer key={preview.id} clip={preview} />{actions(preview)}{library ? <button type="button" onClick={() => setPreview(null)} className="min-h-11 text-sm underline">{t('motionLibrary.back')}</button> : null}</> : null}
        {library ? <div hidden={!!preview} className={preview ? undefined : 'contents'}>
          <input type="search" data-search-surface value={query} onChange={event => { setQuery(event.target.value); setLimit(24); }} placeholder={t('motionLibrary.search')} aria-label={t('motionLibrary.search')} className="min-h-12 rounded-xl px-4 text-white placeholder:text-white/55" />
          <FadeRow className="flex gap-2 overflow-x-auto pb-2">{shelves.map(item => <button key={item} type="button" aria-pressed={item === shelf} onClick={() => { setShelf(item); setLimit(24); }} className={`min-h-11 shrink-0 rounded-[10px] border border-white/20 px-4 text-sm ${item === shelf ? 'bg-white text-black' : ''}`}>{t(`motionLibrary.category${item}`)}</button>)}</FadeRow>
          <p role="status" className="sr-only">{t('motionLibrary.results', { count: results.length })}</p>
          <div className="grid grid-cols-2 gap-x-3 gap-y-6 md:grid-cols-3 lg:grid-cols-4">{results.slice(0, limit).map(card)}</div>
          {catalogFailed ? <LoadFailed onRetry={() => setAttempt(value => value + 1)} />
            : !catalog.length ? <PageTilesLoading tiles={8} tile="aspect-[3/4] rounded-2xl" label={t('common.loading')} className="grid grid-cols-2 gap-x-3 gap-y-6 md:grid-cols-3 lg:grid-cols-4" />
            : !results.length ? <p className="py-8 text-white/65">{t('explorePage.noResults')}</p> : null}
          {results.length > limit && <button type="button" onClick={() => setLimit(value => value + 24)} className="min-h-11 rounded-[10px] border border-white/20 px-5">{t('common.loadMore')}</button>}
        </div> : null}
      </DialogContent>
    </Dialog>
  </>;
  const [hero, setHero] = useState(0);
  const looks = clips.filter(clip => clip.variants.length && (category === 'All' || clip.category === category)).slice(0, 30);
  const countLink = <button type="button" onClick={() => setLibrary(true)} className="min-h-11 text-[13px] font-semibold text-white/70 [@media(hover:hover)]:hover:text-white">
    {clips.length ? t('creator.looksCount', { count: total, formatted: formatCount(total), defaultValue: '{{formatted}} clips' }) : ''}
  </button>;
  const chips = <FadeRow className="flex gap-1.5 overflow-x-auto pb-3 [scrollbar-width:none]">
    {extra}
    {categories.slice(0, 10).map(item => <button key={item} type="button" aria-pressed={item === category} onClick={() => setCategory(item)}
      className={`h-8 shrink-0 rounded-lg px-3 text-[13px] font-semibold ${item === category ? 'bg-white text-black' : 'border border-white/10 bg-white/[0.06] text-white'}`}>{t(`motionLibrary.category${item}`)}</button>)}
  </FadeRow>;
  const tile = (clip: MotionClip, index: number) => <button key={clip.id} type="button" onClick={() => setPreview(clip)} aria-label={t('motionLibrary.preview', { name: clipName(clip.name) })}
    data-on-media data-keep-dark className={`group relative mb-2 block w-full break-inside-avoid overflow-hidden rounded-[10px] bg-white/5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white ${index > 7 ? 'max-sm:hidden' : ''} ${index % 3 === 0 ? 'aspect-[2/3]' : 'aspect-[4/5]'}`}>
    <img src={clip.poster} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover transition-transform duration-300 motion-reduce:transition-none [@media(hover:hover)]:group-hover:scale-[1.03]" />
    <span aria-hidden className="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-black/75 to-transparent" />
    <span data-keep-dark className="absolute start-1.5 top-1.5 rounded-md bg-black/60 px-[7px] py-[3px] text-[11px] font-bold text-white">{spanText({ second: Math.ceil(clip.seconds) })}</span>
    <span className="absolute inset-x-2 bottom-2 text-start">
      <span className="block truncate text-[12px] font-bold text-white">{clipName(clip.name)}</span>
    </span>
  </button>;
  if (variant === 'grid') return <section data-motion-library="grid" className="mx-auto w-full max-w-[1072px] px-3 pb-2 pt-8 text-white sm:px-4">
    <div className="flex items-center justify-between pb-2"><h2 data-cr-heading>{t('creator.startFromLook', { defaultValue: 'Start from a look' })}</h2>{countLink}</div>
    {error ? <LoadFailed onRetry={() => setAttempt(value => value + 1)} /> : <>
      {chips}
      <div className="columns-2 gap-2 sm:columns-3 lg:columns-5">
        {looks.length ? looks.slice(0, 15).map(tile) : [0, 1, 2, 3, 4, 5].map(n => <div key={n} aria-hidden className={`theme-skeleton mb-2 rounded-[10px] ${n % 3 === 0 ? 'aspect-[2/3]' : 'aspect-[4/5]'}`} />)}
      </div>
      {total > 0 && <div className="mt-2 flex justify-center"><KitButton variant="quiet" onClick={() => setLibrary(true)}>{t('motionLibrary.browse', { count: total })}</KitButton></div>}
    </>}
    {dialog}
  </section>;
  if (variant === 'showroom') {
    const pick = looks.length ? looks[hero % Math.min(5, looks.length)] : undefined;
    return <section data-motion-library="showroom" className="mx-auto w-full max-w-[1072px] px-3 pb-2 pt-8 text-white sm:px-4">
      <div data-on-media className="relative aspect-[4/5] overflow-hidden rounded-[16px] bg-white/5 sm:aspect-[16/8]">
        {pick && <img key={pick.id} src={pick.poster} alt="" decoding="async" className="absolute inset-0 h-full w-full object-cover" />}
        <span aria-hidden className="absolute inset-0 bg-gradient-to-t from-black/85 via-transparent to-black/30 sm:bg-gradient-to-r sm:from-black/80 sm:via-black/20 sm:to-transparent" />
        {pick && <div className="absolute inset-x-4 bottom-4 sm:inset-x-8 sm:bottom-8 sm:max-w-md">
          <div className="flex gap-1.5">{[t('creator.madeOnDehub', { defaultValue: 'Made on Riftn' }), `${t(`motionLibrary.category${pick.category}`)} · ${spanText({ second: Math.ceil(pick.seconds) })}`].map(label => <span key={label} className="rounded-md bg-black/60 px-[7px] py-[3px] text-[11px] font-bold">{label}</span>)}</div>
          <h2 className="-mb-1 mt-2.5 line-clamp-2 pb-1 text-[30px] font-extrabold leading-[1.08] tracking-tight sm:text-[44px]">{clipName(pick.name)}</h2>
          <div className="mt-3.5 flex gap-2">
            <button type="button" onClick={() => choose(pick, 'swap')} className="h-11 flex-1 rounded-[10px] bg-white px-5 text-sm font-bold text-black active:scale-[0.97] sm:flex-none">{t('creator.useThisLook', { defaultValue: 'Use this look' })}</button>
            <button type="button" onClick={() => setPreview(pick)} aria-label={t('motionLibrary.preview', { name: clipName(pick.name) })} className="flex h-11 w-11 items-center justify-center rounded-[10px] border border-white/20 bg-white/15 active:scale-[0.97]"><Play className="h-4 w-4" /></button>
          </div>
          <div className="mt-3.5 flex gap-1.5" role="group" aria-label={t('creator.trendingLooks', { defaultValue: 'Trending' })}>{looks.slice(0, 5).map((clip, index) => <button key={clip.id} type="button" aria-label={clipName(clip.name)} aria-pressed={index === hero} onClick={() => setHero(index)}
            className={`h-1.5 rounded-full transition-all ${index === hero ? 'w-[18px] bg-white' : 'w-1.5 bg-white/40'}`} />)}</div>
        </div>}
      </div>
      <div className="flex items-center justify-between pb-2 pt-4"><h2 data-cr-heading>{t('creator.trendingLooks', { defaultValue: 'Trending' })}</h2>{countLink}</div>
      <div className="flex gap-2 overflow-x-auto pb-3 [scrollbar-width:none]">
        {looks.slice(5, 20).map(clip => <button key={clip.id} data-on-media type="button" onClick={() => setPreview(clip)} aria-label={t('motionLibrary.preview', { name: clipName(clip.name) })} className="relative h-[140px] w-[104px] shrink-0 overflow-hidden rounded-[10px] bg-white/5 sm:h-[200px] sm:w-[150px]">
          <img src={clip.poster} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover" />
          <span aria-hidden className="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-black/75 to-transparent" />
          <span className="absolute inset-x-2 bottom-2 truncate text-start text-[12px] font-bold">{clipName(clip.name)}</span>
        </button>)}
      </div>
      {dialog}
    </section>;
  }
  return <section data-motion-library className="mx-auto w-full max-w-[1100px] px-3 py-10 text-white sm:px-4 sm:py-14">
    <h2 className="max-w-3xl font-exo text-[34px] font-black leading-[1.06] tracking-tight sm:text-[52px]">{t('motionLibrary.title')}</h2>
    <p className="mt-3 max-w-2xl text-base leading-relaxed text-white/65">{t('motionLibrary.intro')}</p>
    {error ? <LoadFailed onRetry={() => setAttempt(value => value + 1)} /> : !clips.length ? <div role="status">
      <span className="sr-only">{t('common.loading')}</span>
      <div aria-hidden="true">
        <div className="my-5 h-11 theme-skeleton rounded-xl" />
        <div className="mb-5 h-[52px] theme-skeleton rounded-xl" />
        <div className="aspect-video theme-skeleton rounded-2xl" />
        <div className="mt-3 h-11 theme-skeleton rounded-xl" />
        <div className={onMaboroshi ? 'mt-3 mb-6 h-24 theme-skeleton rounded-xl' : 'mt-3 mb-6 h-11 theme-skeleton rounded-xl'} />
        <div className="flex gap-4 overflow-hidden pb-4">
          {[0, 1, 2, 3].map(id => <div key={id} className="w-[76%] max-w-[310px] shrink-0 sm:w-[31%]">
            <div className="aspect-[3/4] theme-skeleton rounded-2xl" />
            <div className={onMaboroshi ? 'mt-3 h-[152px] theme-skeleton rounded-lg' : 'mt-3 h-[100px] theme-skeleton rounded-lg'} />
          </div>)}
        </div>
      </div>
    </div> : <>
      <div className="my-5 flex items-center justify-between gap-3">
        <button type="button" onClick={() => setLibrary(true)} className="min-h-11 text-sm font-semibold underline underline-offset-4">{t('motionLibrary.browse', { count: total })}</button>
        <div className="flex gap-2">{[-1, 1].map(direction => <button key={direction} type="button" aria-label={t(direction < 0 ? 'maboroshiShowcase.previous' : 'maboroshiShowcase.next')}
          onClick={() => { const node = rail.current; if (node) node.scrollBy({ left: direction * (getComputedStyle(node).direction === 'rtl' ? -1 : 1) * node.clientWidth * .85, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' }); }} className="flex h-11 w-11 items-center justify-center rounded-full border border-white/20">
          {direction < 0 ? <ArrowLeft className="h-4 w-4 rtl:rotate-180" /> : <ArrowRight className="h-4 w-4 rtl:rotate-180" />}</button>)}</div>
      </div>
      <FadeRow className="mb-5 flex gap-2 overflow-x-auto pb-2">{categories.map(item => <button key={item} type="button" aria-pressed={item === category} onClick={() => setCategory(item)} className={`min-h-11 shrink-0 rounded-[10px] border border-white/20 px-4 text-sm ${item === category ? 'bg-white text-black' : ''}`}>{t(`motionLibrary.category${item}`)}</button>)}</FadeRow>
      {featured[0] && <div className="mb-6"><ClipPlayer key={featured[0].id} clip={featured[0]} /><div className="mt-3 max-w-md">{actions(featured[0])}</div></div>}
      <div ref={rail} role="region" aria-roledescription="carousel" aria-label={t('motionLibrary.title')} tabIndex={0} className="flex snap-x snap-mandatory gap-4 overflow-x-auto overscroll-x-contain pb-4">
        {featured.map(clip => <div key={clip.id} className="w-[76%] max-w-[310px] shrink-0 snap-start sm:w-[31%]">{card(clip)}</div>)}
      </div>
    </>}
    {dialog}
  </section>;
}

/**
 * PostSwipeSlide
 * ==============
 * A non-video post as one full-screen slide of the profile reel (see
 * lib/profile-reel): a text post is a poster of its own words on the creator's
 * post background, photos page sideways, a comic is its collector-card deck, an
 * article shows its cover and opening lines, and a paid post shows a lock that
 * is paid for or verified right there.
 *
 * The viewer's own chrome (back, like, comments, share, caption) sits on top,
 * so the slide keeps clear of the bottom and right edges.
 *
 * @module components/app/cards/PostSwipeSlide
 */

import { lazy, memo, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { ExternalLink, EyeOff, Languages, Loader2, Lock, RotateCcw } from 'lucide-react';
import { useKidsModeLock } from '@/hooks/use-kids-mode';
import type { ShortVideo } from '@/types/feed.types';
import { PostBgLayer, postBgHostProps } from '@/components/app/profile/PostBackground';
import { postBgFromToken } from '@/lib/post-backgrounds';
import { closeBrainrotFeed } from '@/lib/brainrot-feed';
import { cn } from '@/lib/utils';
import { isOwnLanguage, renderTextWithLinks, useTranslation as useContentTranslation } from '@/components/app/TranslatableText';
import { PollCard } from './PollCard';
import { QuotedPostMedia, resolveQuotedPostMedia } from './QuotedPostEmbed';
import { buildAvatarUrl, extractAvatarPath } from '@/lib/media-url';
import { formatTimeAgo } from '@/lib/feed-utils';
import { extractUrlsFromText, fetchLinkPreview, getLinkPreviewFavicon, peekLinkPreview, type LinkPreviewData } from '@/lib/api/link-preview';
import { ownSitePath } from '@/lib/dehub-links';
import { outsideImage } from '@/lib/outside-image';
import type { DeHubNFT } from '@/lib/api/dehub/types';
import { VIEWER_CONTROL, VIEWER_PILL } from '@/lib/viewer-chrome';
import { warmPostData } from '@/lib/post-warm';

const ShortsPhotoPager = lazy(() => import('./ShortsPhotoPager').then((m) => ({ default: m.ShortsPhotoPager })));
const GatedMedia = lazy(() => import('./GatedMedia').then((m) => ({ default: m.GatedMedia })));
const ComicDeck = lazy(() => import('@/components/app/comic/ComicDeck').then((m) => ({ default: m.ComicDeck })));

/** Words only: links shortened, markdown marks dropped, line breaks kept. */
function readable(text: string): string {
  return text
    .replace(/!\[[^\]]*]\([^)]*\)/g, '')
    .replace(/\[([^\]]+)]\([^)]*\)/g, '$1')
    // `<riftn.com>` asks for the address as text: keep it, drop the brackets.
    .replace(/<([^\s<>]+\.[^\s<>]+)>/g, '$1')
    .replace(/https?:\/\/(www\.)?/g, '')
    // A long link would fill the poster with an id; its first part says enough.
    .replace(/\b([a-z0-9-]+(\.[a-z0-9-]+)+\/\S{18,})/gi, (link: string) => `${link.slice(0, 26)}…`)
    .replace(/[*_`~>#]+/g, '')
    .replace(/\r/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/**
 * The poster's words with their links kept: markdown marks dropped, an address
 * never printed (the link renderer shows it as its small link icon), and
 * @names, $tags, #tags and `[words](https://…)` left for that renderer.
 */
function posterText(text: string): string {
  return text
    .replace(/!\[[^\]]*]\([^)]*\)/g, '')
    .replace(/<([^\s<>]+\.[^\s<>]+)>/g, '$1')
    .replace(/^\s{0,3}(#{1,6}|>)\s+/gm, '')
    .replace(/(\*\*|__|`|~~)/g, '')
    .replace(/\r/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/** Behind a text post when the creator has not picked a post background. */
const PLAIN_POSTER =
  'radial-gradient(120% 70% at 15% 8%, rgba(124,92,255,0.32) 0%, transparent 62%), radial-gradient(110% 70% at 95% 95%, rgba(34,150,190,0.26) 0%, transparent 60%), #0b0b11';

/** Short posts read big, long ones settle to a reading size. */
function posterSize(length: number): string {
  if (length <= 40) return 'text-[34px] leading-[1.16]';
  if (length <= 90) return 'text-[28px] leading-[1.18]';
  if (length <= 180) return 'text-[23px] leading-[1.26]';
  if (length <= 360) return 'text-[19px] leading-[1.38]';
  return 'text-[17px] leading-[1.45]';
}

/** Words with one address taken out, for a slide that shows that link as a card. */
function withoutLink(text: string, url: string): string {
  const bare = url.replace(/^https?:\/\/(www\.)?/i, '').replace(/\/$/, '');
  return text
    // `[words](address)` keeps its words.
    .replace(/\[([^\]]+)]\(([^)\s]+)\)/g, (all, label: string, to: string) => (to === url ? label : all))
    .split(url).join('')
    .split(bare).join('')
    .replace(/<\s*>/g, '')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

/** The first link in the words whose card the poster did not close, our own links included. */
function firstLink(text: string, hidden?: string[]): string | undefined {
  return extractUrlsFromText(text).find((url) => !hidden?.includes(url));
}

/** The link's preview, from this session's cache at once, else its site until it is read. */
function useSlidePreview(url: string | undefined): LinkPreviewData | null {
  const [preview, setPreview] = useState<LinkPreviewData | null>(() => (url ? peekLinkPreview(url) : null));
  useLayoutEffect(() => {
    let cancelled = false;
    if (!url) { setPreview(null); return; }
    const known = peekLinkPreview(url);
    setPreview(known);
    if (!known) void fetchLinkPreview(url).then((data) => { if (!cancelled) setPreview(data); });
    return () => { cancelled = true; };
  }, [url]);
  if (!url) return null;
  return preview ?? { url, title: '', description: '', image: null, siteName: hostOf(url) };
}

function hostOf(url: string): string {
  try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return url; }
}

/** The page's share picture, or its site icon and name on a plain tile when it has none. */
function LinkPicture({ url, image, className }: { url: string; image?: string | null; className?: string }) {
  const src = image ? outsideImage(image) : undefined;
  const favicon = getLinkPreviewFavicon(url);
  const [broken, setBroken] = useState<string>();
  if (src && broken !== src) return <img src={src} alt="" onError={() => setBroken(src)} className={cn('block w-full object-cover', className)} />;
  return (
    <span className={cn('flex w-full flex-col items-center justify-center gap-2 bg-white/[0.06]', className)}>
      {favicon && <img src={favicon} alt="" onError={(event) => { event.currentTarget.hidden = true; }} className="h-10 w-10 rounded-[10px] [&[hidden]]:hidden" />}
      <span className="max-w-full truncate px-3 text-[15px] font-semibold text-white">{hostOf(url)}</span>
    </span>
  );
}

/** Preview card: the page picture, its site, title and opening words, then Open link. */
function SlideLinkCard({ url, preview }: { url: string; preview: LinkPreviewData }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const site = preview.siteName || hostOf(url);
  const title = preview.title.trim();
  // Our own pages open here, not in a new tab.
  const inside = ownSitePath(url);
  const link = {
    href: url, target: '_blank', rel: 'noopener noreferrer nofollow',
    onClick: inside ? (event: React.MouseEvent) => { event.preventDefault(); closeBrainrotFeed(); navigate(inside); } : undefined,
  };
  return (
    <div data-reel-link-card data-no-swipe className="flex min-h-0 flex-col gap-4">
      <a href={url} target="_blank" rel="noopener noreferrer nofollow" className="flex min-h-0 flex-col overflow-hidden rounded-2xl border border-white/[0.16] transition-transform active:scale-[0.98]">
        {/* The picture gives way first, so the words never run up under the tabs. */}
        {image && !broken && <img src={image} alt="" onError={() => setBroken(true)} className="block aspect-[1.91/1] min-h-0 w-full object-cover [@media(max-height:700px)]:hidden" />}
        <span className="block shrink-0 px-3.5 pb-3.5 pt-3">
          <span className="flex items-center gap-2 text-[13px] text-white/65">
            {favicon && <img src={favicon} alt="" className="h-3.5 w-3.5 rounded-[3px]" />}
            {preview.siteName || hostOf(url)}
          </span>
          {preview.title && <span className="mt-1.5 line-clamp-2 block text-[17px] font-bold leading-snug text-white">{preview.title}</span>}
          {preview.description && <span className="mt-1 line-clamp-2 block text-[13px] leading-snug text-white/65">{preview.description}</span>}
        </span>
      </a>
      <a href={url} target="_blank" rel="noopener noreferrer nofollow" className={cn(VIEWER_PILL, 'h-[52px] w-full shrink-0 rounded-[10px]')}>
    <div data-reel-link-card data-no-swipe className="flex min-h-0 flex-col gap-3">
      <a {...link} className="flex min-h-0 flex-col overflow-hidden rounded-2xl border border-white/[0.16] transition-transform active:scale-[0.98]">
        {/* The picture gives way first, so the words never run up under the tabs. */}
        <LinkPicture url={url} image={preview.image} className="aspect-[1.91/1] min-h-0" />
        <span className="block shrink-0 px-3 py-2">
          <span className="block truncate text-[12px] leading-snug text-white/65">{site}</span>
          {title && title !== site && <span className="block truncate text-[14px] font-semibold leading-snug text-white">{title}</span>}
          {preview.description && <span className="block truncate text-[12px] leading-snug text-white/65">{preview.description}</span>}
        </span>
      </a>
      <a {...link} className={cn(VIEWER_PILL, 'h-11 w-full shrink-0 rounded-[10px]')}>
        <ExternalLink className="h-4 w-4" />
        {t('shorts.openLink', { defaultValue: 'Open link' })}
      </a>
    </div>
  );
}

/** A quote as a reply chain: the quoted post first, a thread line down to the quoter's words. */
function QuoteChain({ short, quoted, words }: { short: ShortVideo; quoted: DeHubNFT; words: React.ReactNode }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const name = quoted.minterUser?.displayName || quoted.minterUser?.username || quoted.minterDisplayName || quoted.minterUsername || quoted.mintername || '';
  const handle = quoted.minterUser?.username || quoted.minterUsername || quoted.mintername || '';
  const avatar = buildAvatarUrl(
    quoted.minter || quoted.minterUser?.address || '',
    extractAvatarPath(quoted) || extractAvatarPath(quoted.minterUser) || extractAvatarPath(quoted.creator),
  );
  const said = String(quoted.description || '').replace(/\[soundtrack:[^\]]*\]/g, '') || quoted.name || '';
  const media = resolveQuotedPostMedia(quoted);
  const hasMedia = !!media.thumbnailUrl || media.hasVideo;
  // An address is never printed: the page's picture stands in for it.
  const linkUrl = hasMedia ? undefined : firstLink(said, quoted.hiddenLinkPreviews);
  const linkPreview = useSlidePreview(linkUrl);
  const text = readable(said.replace(/\[([^\]]+)]\(https?:[^)]*\)/g, '$1').replace(/<?https?:\/\/[^\s>]+>?/g, ''));
  const when = (quoted as { createdAt?: string; created_at?: string }).createdAt || (quoted as { created_at?: string }).created_at;
  const open = () => { warmPostData(String(quoted.tokenId)); closeBrainrotFeed(); navigate(`/app/post/${quoted.tokenId}`, { state: { fromFeed: true } }); };
  return (
    <div data-reel-quote className="flex flex-col">
      <button type="button" data-no-swipe onClick={open} className="flex gap-3 text-left opacity-[0.72] transition-opacity [@media(hover:hover)]:hover:opacity-100">
        <span className="flex shrink-0 flex-col items-center">
          {avatar ? <img src={avatar} alt="" className="h-9 w-9 rounded-lg object-cover" /> : <span className="h-9 w-9 rounded-lg bg-white/15" />}
          <span aria-hidden className="mt-1.5 w-0.5 flex-1 rounded-full bg-white/25" />
        </span>
        <span className="min-w-0 flex-1 pb-4">
          <span className="flex min-w-0 items-center gap-1.5 text-[13px]">
            <b className="truncate font-semibold">{name}</b>
            <span className="shrink-0 text-white/65">{handle ? `@${handle}` : ''}{when ? ` · ${formatTimeAgo(when)}` : ''}</span>
          </span>
          {text && <span className="mt-1.5 line-clamp-4 block whitespace-pre-line text-[15px] leading-snug">{text}</span>}
          {(media.thumbnailUrl || media.hasVideo) && (
          {linkUrl && linkPreview && (
            <span className="mt-2.5 block overflow-hidden rounded-[10px] border border-white/[0.16]">
              <LinkPicture url={linkUrl} image={linkPreview.image} className="aspect-[2/1] [@media(max-height:700px)]:hidden" />
              <span className="block truncate px-3 py-2 text-[13px] font-semibold">{linkPreview.title || linkPreview.siteName}</span>
            </span>
          )}
          {hasMedia && (
            <span className="mt-2.5 block overflow-hidden rounded-[10px] [@media(max-height:700px)]:hidden">
              <QuotedPostMedia post={quoted} className="aspect-[2/1] w-full" />
            </span>
          )}
        </span>
      </button>
      <div className="flex gap-3">
        {short.avatar ? <img src={short.avatar} alt="" className="h-9 w-9 shrink-0 rounded-lg object-cover" /> : <span className="h-9 w-9 shrink-0 rounded-lg bg-white/15" />}
        <div className="min-w-0 flex-1">
          <p className="text-[13px] text-white/65">
            <b className="font-semibold text-white">{short.username}</b> {t('shorts.quoted', { defaultValue: 'quoted' })}
          </p>
          <div className="mt-1.5">{words}</div>
        </div>
      </div>
    </div>
  );
}

function TextPoster({ short }: { short: ShortVideo }) {
  const { t } = useTranslation();
  const post = short.reelPost!;
  // The same Translate / Show original a feed card gives the post, following
  // the reader's auto-translate setting. The slide is keyed per post, so a
  // translation never carries onto the next one.
  const translation = useContentTranslation(post.text || '', true, undefined, true);
  const shownText = translation.isTranslated && translation.translatedText ? translation.translatedText : post.text || '';
  const offerTranslate = !translation.isTranslated && !translation.isTooShort
    && !!translation.textLang && !isOwnLanguage(translation.textLang, translation.userLang);
  const words = useMemo(() => posterText(shownText), [shownText]);
  const body = useMemo(() => renderTextWithLinks(words), [words]);
  const quoted = post.quoted;
  const linkUrl = quoted ? undefined : firstLink(post.text || '', post.hiddenLinks);
  const linkPreview = useSlidePreview(linkUrl);
  const tokenId = parseInt(short.id, 10);
  const [hasPoll, setHasPoll] = useState(false);
  const onPollState = useCallback((has: boolean) => setHasPoll(has), []);
  // Quotes, polls and link cards sit on the plain Shorts black: their cards
  // and buttons are drawn for it, and a light post background would hide them.
  const mode: 'poster' | 'quote' | 'poll' | 'link' = quoted ? 'quote' : hasPoll ? 'poll' : linkPreview && linkUrl ? 'link' : 'poster';
  const linkText = useMemo(() => (mode === 'link' && linkUrl ? posterText(withoutLink(shownText, linkUrl)) : ''), [mode, linkUrl, shownText]);
  const cardWords = useMemo(() => renderTextWithLinks(linkText), [linkText]);
  const bg = mode === 'poster' ? postBgFromToken(post.bgId) : null;
  const bodyRef = useRef<HTMLDivElement>(null);
  // Which edges still have words past them. Drives both whether the box
  // scrolls and where it fades.
  const [more, setMore] = useState({ above: false, below: false });
  const measure = useCallback(() => {
    const el = bodyRef.current;
    if (!el) return;
    const room = el.scrollHeight - el.clientHeight;
    // Big type's descenders poke past the box by a few pixels; that is not a cut.
    const long = room > 12;
    const above = long && el.scrollTop > 4;
    const below = long && room - el.scrollTop > 4;
    setMore((prev) => (prev.above === above && prev.below === below ? prev : { above, below }));
  }, []);
  useLayoutEffect(() => {
    measure();
    const el = bodyRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [words, measure]);
  const scrolls = more.above || more.below;
  // The words fade out toward whichever edge has more past it, so the fade is
  // also the cue that the box scrolls; it lifts at the end so the last line reads.
  const fade = more.above && more.below
    ? 'linear-gradient(to bottom, transparent, #000 18%, #000 78%, transparent)'
    : more.below
      ? 'linear-gradient(to bottom, #000 78%, transparent)'
      : more.above
        ? 'linear-gradient(to bottom, transparent, #000 18%)'
        : undefined;

  const translateLine = (
    translation.isLoading ? (
          <span className="mt-3 flex items-center gap-1 text-[12px] opacity-70">
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
            {t('common.translating')}
          </span>
        ) : translation.isTranslated ? (
          <button type="button" data-no-swipe onClick={translation.handleShowOriginal}
            className="mt-3 flex w-fit items-center gap-1 text-[12px] opacity-70 transition-opacity hover:opacity-100">
            <RotateCcw className="h-3.5 w-3.5" />
            {t('common.showOriginal')}
          </button>
        ) : offerTranslate ? (
          <button type="button" data-no-swipe onClick={() => { void translation.handleTranslate(); }}
            className="mt-3 flex w-fit items-center gap-1 text-[12px] opacity-70 transition-opacity hover:opacity-100">
            <Languages className="h-3.5 w-3.5" />
            {t('comments.translate')}
          </button>
        ) : null
  );

  return (
    <div
      data-reel-text
      data-keep-dark={bg ? undefined : ''}
      className="absolute inset-0 flex flex-col justify-center"
      {...postBgHostProps(bg)}
      data-reel-mode={mode}
      style={bg ? undefined : { color: '#fff', background: mode === 'poster' ? PLAIN_POSTER : '#000' }}
    >
      <PostBgLayer bg={bg} />
      {/* The shorts frame: 16px sides like the caption, clear of the top row
          and of the creator row + action row at the foot. */}
      <div className="relative flex max-h-full flex-col px-4 pb-[170px] pt-[84px]">
        {mode === 'quote' && quoted ? (
          <QuoteChain
            short={short}
            quoted={quoted}
            words={words ? <><p className="line-clamp-6 [@media(max-height:700px)]:line-clamp-3 whitespace-pre-line break-words text-[24px] font-bold leading-[1.28] tracking-[-0.01em] [text-wrap:pretty]">{body}</p>{translateLine}</> : null}
          />
        ) : mode === 'link' && linkUrl && linkPreview ? (
          <div className="flex min-h-0 flex-col gap-4">
            {linkText.length > 0 && (
              <div className="shrink-0">
                <p className="line-clamp-5 [@media(max-height:700px)]:line-clamp-3 whitespace-pre-line break-words text-[24px] font-bold leading-[1.28] tracking-[-0.01em] [text-wrap:pretty]">{cardWords}</p>
                {translateLine}
              </div>
            )}
            <SlideLinkCard url={linkUrl} preview={linkPreview} />
          </div>
        ) : mode === 'poll' ? (
          words ? <div className="mb-5"><p className="line-clamp-3 whitespace-pre-line break-words text-[15px] leading-snug text-white/70">{body}</p>{translateLine}</div> : null
        ) : null}
        {mode === 'poster' && <>
        <span aria-hidden className="mb-2 shrink-0 select-none font-serif text-[64px] leading-[0.6] opacity-40">“</span>
        {/* A long post scrolls in place, with no "more" to press and no
            scrollbar. `data-shorts-scrollable` hands the wheel and the swipe to
            the words while the pointer is on them, instead of the next post. */}
        <div
          ref={bodyRef}
          onScroll={measure}
          data-shorts-scrollable={scrolls || undefined}
          style={{
            maxHeight: 'calc(100dvh - 330px)',
            touchAction: scrolls ? 'pan-y' : undefined,
            overscrollBehavior: scrolls ? 'contain' : undefined,
            maskImage: fade,
            WebkitMaskImage: fade,
          }}
          className={cn('scrollbar-hide min-h-0', scrolls ? 'overflow-y-auto' : 'overflow-hidden')}
        >
          <p className={cn('whitespace-pre-line break-words font-semibold tracking-[-0.01em] [text-wrap:pretty]', posterSize(words.length))}>
            {body}
          </p>
        </div>
        </>}
        {mode === 'poster' && translateLine}
        {tokenId > 0 && !quoted && (
          <div data-no-swipe className={cn('w-full max-w-[420px] shrink-0', mode === 'poll' ? '' : 'mt-4')}>
            <PollCard tokenId={tokenId} variant="shorts" onPollState={onPollState} postTranslated={translation.isTranslated} />
          </div>
        )}
      </div>
    </div>
  );
}

function ArticleSlide({ short }: { short: ShortVideo }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const post = short.reelPost!;
  return (
    <div data-reel-article className="absolute inset-0 flex flex-col bg-zinc-950 px-4 [justify-content:safe_center] pb-[170px] pt-[84px] text-white">
      {post.cover && <img src={post.cover} alt="" className="mb-5 aspect-[16/9] min-h-0 w-full rounded-2xl object-cover" />}
      <span className="mb-2 text-xs font-semibold uppercase tracking-[0.14em] text-white/55">{t('profile.articleShort', 'Article')}</span>
      <h2 className="line-clamp-3 shrink-0 text-[24px] font-bold leading-tight">{readable(post.title || '')}</h2>
      <p className="mt-3 line-clamp-4 shrink-0 text-[15px] leading-relaxed text-white/75">{readable(post.text || '')}</p>
      <button
        type="button"
        onClick={() => { warmPostData(short.id); closeBrainrotFeed(); navigate(`/app/post/${short.articleSlug || short.id}`, { state: { fromFeed: true } }); }}
        className={cn(VIEWER_PILL, 'mt-5 shrink-0 self-start')}
      >
        {t('reel.readArticle', 'Read article')}
      </button>
    </div>
  );
}

/** Stands behind the lock: it only mounts once the lock is off. */
function Unlocked({ onOpen }: { onOpen?: () => void }) {
  const open = useRef(onOpen);
  useEffect(() => { open.current?.(); }, []);
  return <div className="flex h-full items-center justify-center"><Loader2 className="h-6 w-6 animate-spin text-white" /></div>;
}

function RestrictedSlide({ short, opening, onReveal, onUnlocked }: { short: ShortVideo; opening?: boolean; onReveal?: () => void; onUnlocked?: () => void }) {
  const { t } = useTranslation();
  const mature = short.reelPost?.kind === 'mature';
  const kidsMode = useKidsModeLock();
  const cover = short.reelPost?.cover;
  const StatusIcon = mature ? EyeOff : Lock;
  const gate = mature ? undefined : short.reelPost?.gate;
  if (gate) {
    return (
      <div data-reel-locked data-no-swipe data-keep-dark className="absolute inset-0 bg-zinc-950 text-white">
        <Suspense fallback={null}>
          <GatedMedia gate={gate} preview={cover}><Unlocked onOpen={onUnlocked} /></GatedMedia>
        </Suspense>
      </div>
    );
  }
  return (
    <div data-reel-locked={mature ? undefined : true} data-reel-mature={mature || undefined} className="absolute inset-0 flex items-center justify-center overflow-hidden bg-zinc-950 text-white">
      {cover && <img src={cover} alt="" className="absolute inset-0 h-full w-full scale-110 object-cover opacity-60 blur-2xl" />}
      <div className="relative flex flex-col items-center gap-3 px-8 text-center">
        <span className={cn(VIEWER_CONTROL, 'h-14 w-14 rounded-2xl')}><StatusIcon className="h-6 w-6" /></span>
        <p className="text-base font-semibold">{mature ? t('copy.9b8b53102e77', 'Mature content') : t('profile.lockedPost', 'Locked post')}</p>
        {mature && <p className="line-clamp-4">{short.spoilerText?.trim() || t('copy.5ca2fd8dd3f8', 'The creator marked this post as adult or graphic.')}</p>}
        {!short.reelPost?.closed && (!mature || !kidsMode) && <button
          type="button"
          disabled={opening}
          onClick={(event) => {
            event.stopPropagation();
            onReveal?.();
          }}
          className={cn(VIEWER_PILL, 'mt-1')}
        >
          {opening && <Loader2 className="h-4 w-4 animate-spin" />}
          {mature ? t('contentWarning.show', 'Show post') : t('reel.openToUnlock', 'Open to unlock')}
        </button>}
      </div>
    </div>
  );
}

export const PostSwipeSlide = memo(function PostSwipeSlide({ short, isActive, opening, onReveal, onUnlocked }: { short: ShortVideo; isActive: boolean; opening?: boolean; onReveal?: () => void; onUnlocked?: () => void }) {
  const post = short.reelPost;
  if (!post) return null;
  if (post.kind === 'text') return <TextPoster short={short} />;
  if (post.kind === 'article') return <ArticleSlide short={short} />;
  if (post.kind === 'locked' || post.kind === 'mature') return <RestrictedSlide short={short} opening={opening} onReveal={onReveal} onUnlocked={onUnlocked} />;
  const images = post.images || [];
  if (post.kind === 'comic') {
    return (
      <div data-reel-comic data-keep-dark className="absolute inset-0 flex items-center justify-center bg-black px-4 pb-[170px] pt-[84px]">
        <div className="w-full max-w-[420px]">
          <Suspense fallback={<img src={images[0]} alt="" className="mx-auto max-h-[60dvh] rounded-xl object-contain" />}>
            {isActive || images.length < 2
              ? <ComicDeck images={images} captions={post.captions} descriptions={post.alts} border={post.border} aboveFold />
              : <img src={images[0]} alt="" className="mx-auto max-h-[60dvh] rounded-xl object-contain" />}
          </Suspense>
        </div>
      </div>
    );
  }
  // Photos: the same sideways pager photo shorts use.
  return (
    <div data-reel-photo data-keep-dark className="absolute inset-0 bg-black">
      <Suspense fallback={<img src={images[0]} alt="" className="h-full w-full object-contain" />}>
        <ShortsPhotoPager images={images} galleryKey={`reel:${short.id}`} />
      </Suspense>
    </div>
  );
});

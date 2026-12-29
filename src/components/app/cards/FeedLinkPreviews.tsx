/**
 * Feed Link Previews
 * ==================
 * Read-only link preview cards shown in feed post cards.
 * Fetches OG data for URLs found in post content.
 */

import { outsideImage } from '@/lib/outside-image';
import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { motion, AnimatePresence } from 'framer-motion';
import { fetchLinkPreview, extractUrlsFromText, peekLinkPreview, subscribeLinkPreviewRefresh, type LinkPreviewData } from '@/lib/api/link-preview';
import { parseDehubLink } from '@/lib/dehub-links';
import { Skeleton } from '@/components/ui/skeleton';
import { fetchAppByDomain, type MiniAppListing } from '@/lib/miniapp/registry';
import { LinkPreviewContent } from './LinkPreviewContent';
import { parsePredictionLink } from '@/lib/predictions';
import { parseRichLink } from '@/lib/rich-links';
import { RichLinkCard } from './RichLinkCardLazy';
import { SmallLinkRow } from './SmallLinkRow';
import { SpotifyCard } from './SpotifyCard';
import { parseSpotifyLink } from '@/lib/spotify';

interface FeedLinkPreviewsProps {
  text: string;
  /** The post's `hiddenLinkPreviews`: links whose card the poster closed. */
  hidden?: string[];
  /** The post already shows a video or photo: the link is one small row. */
  small?: boolean;
}

/**
 * Outside links only — Riftn links are rendered as entity cards instead — and
 * none the poster closed the preview for.
 */
function firstExternalUrl(text: string, hidden?: string[]): string | undefined {
  return extractUrlsFromText(text).find((url) => {
    if (hidden?.includes(url) || parseDehubLink(url)) return false;
    // Text extraction accepts out-of-range ports that would throw when the card reads the host.
    try {
      return !!new URL(url).hostname;
    } catch {
      return false;
    }
  });
}

function knownPreviews(url: string | undefined): Map<string, LinkPreviewData> {
  const known = url ? peekLinkPreview(url) : null;
  return known ? new Map([[url!, known]]) : new Map();
}

export function FeedLinkPreviews({ text, hidden, small = false }: FeedLinkPreviewsProps) {
  const url = firstExternalUrl(text, hidden);
  // A link this session already read comes back at full size on the first
  // paint, with no entrance animation: feed cards unmount far off screen and
  // mount again on the way back, and a skeleton that grew into the card moved
  // every post below it.
  const [previews, setPreviews] = useState<Map<string, LinkPreviewData>>(() => knownPreviews(url));
  const [loading, setLoading] = useState(() => !!url && !peekLinkPreview(url));
  const [animateIn] = useState(() => !url || !peekLinkPreview(url));
  // A link to a registered mini app's own site opens the app, the way a
  // shared link does on Farcaster, rather than leaving for the browser.
  const [app, setApp] = useState<MiniAppListing | null>(null);
  const navigate = useNavigate();
  const { t } = useTranslation();
  // Bumped when this link is refreshed from a post menu, so the card re-reads it.
  const [refreshes, setRefreshes] = useState(0);

  useEffect(() => {
    if (!url) return;
    return subscribeLinkPreviewRefresh((refreshed) => { if (refreshed === url) setRefreshes((n) => n + 1); });
  }, [url]);

  useEffect(() => {
    let cancelled = false;
    const known = url && refreshes === 0 ? peekLinkPreview(url) : null;
    // Most posts have no link, and most links here were read on the first draw.
    setPreviews(before => before.get(url ?? '') === (known ?? undefined) && before.size === (known ? 1 : 0)
      ? before : known ? new Map([[url!, known]]) : new Map());
    setApp(null);
    setLoading(!!url && !known);
    if (!url) return;
    try {
      if (!parsePredictionLink(url) && !parseRichLink(url)) void fetchAppByDomain(new URL(url).hostname).then(row => { if (!cancelled) setApp(row); });
    } catch {
      /* not a URL we can read a host from */
    }
    if (known && !known.prediction) return () => { cancelled = true; };
    fetchLinkPreview(url).then((preview) => {
      if (cancelled) return;
      if (preview) {
        setPreviews(new Map([[url, preview]]));
      }
      setLoading(false);
    });
    return () => { cancelled = true; };
  }, [url, refreshes]);

  if (!url) return null;

  const visiblePreviews = [...previews.values()];

  if (visiblePreviews.length === 0 && !loading) return null;

  return (
    <div className="mt-2 space-y-2" data-no-navigate>
      <AnimatePresence mode="popLayout">
        {visiblePreviews.map((preview) => {
          if (preview.rich) return <RichLinkCard key={preview.url} preview={{ ...preview, rich: preview.rich }} />;
          const spotify = parseSpotifyLink(preview.url);
          if (spotify) return <SpotifyCard key={preview.url} preview={preview} link={spotify} />;
          const domain = new URL(preview.url).hostname.replace('www.', '');
          if (app && new URL(preview.url).hostname.toLowerCase() === app.domain) {
            const open = (e: { stopPropagation: () => void }) => {
              e.stopPropagation();
              navigate(`/apps/${app.slug}?from=feed&url=${encodeURIComponent(preview.url)}`);
            };
            if (small) {
              return (
                <div key={preview.url} role="button" tabIndex={0} className="block cursor-pointer" onClick={open} onKeyDown={(e) => { if (e.key === 'Enter') open(e); }}>
                  <SmallLinkRow preview={preview} title={app.name} site={domain} />
                </div>
              );
            }
            return (
              <motion.div
                data-glass-embed
                key={preview.url}
                role="button"
                tabIndex={0}
                onClick={open}
                onKeyDown={(e) => { if (e.key === 'Enter') open(e); }}
                initial={animateIn ? { opacity: 0, y: 10 } : false}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                className="block cursor-pointer overflow-hidden rounded-xl border border-white/10 bg-white/5 transition-colors hover:bg-white/[0.08]"
              >
                {preview.image && (
                  <div className="aspect-[3/2] w-full bg-white/5">
                    <img src={outsideImage(preview.image)} alt={preview.title} className="h-full w-full object-cover" loading="lazy" />
                  </div>
                )}
                <div className="flex items-center gap-3 p-3">
                  {app.icon_url ? <img src={app.icon_url} alt="" className="h-9 w-9 shrink-0 rounded-lg object-cover" /> : null}
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-white">{app.name}</p>
                    <p className="truncate text-xs text-white/50">{domain}</p>
                  </div>
                  <span className="shrink-0 rounded-lg bg-white px-4 py-1.5 text-xs font-semibold text-black">{t('miniApps.card.open')}</span>
                </div>
              </motion.div>
            );
          }
          // Live odds need their own room.
          if (small && !preview.prediction) {
            return (
              <a key={preview.url} href={preview.url} target="_blank" rel="noopener noreferrer" className="block" onClick={(e) => e.stopPropagation()}>
                <SmallLinkRow preview={preview} title={preview.title} site={domain} />
              </a>
            );
          }
          return (
            <motion.a
              data-glass-embed
              key={preview.url}
              href={preview.url}
              target="_blank"
              rel="noopener noreferrer"
              initial={animateIn ? { opacity: 0, y: 10 } : false}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="block bg-white/5 border border-white/10 rounded-xl overflow-hidden hover:bg-white/[0.08] transition-colors"
              onClick={(e) => e.stopPropagation()}
            >
              <LinkPreviewContent preview={preview} />
            </motion.a>
          );
        })}
      </AnimatePresence>

      {loading && small && <SmallLinkRow />}
      {loading && !small && (
        <div data-glass-embed className="bg-white/5 border border-white/10 rounded-xl overflow-hidden">
          {/* Shaped like the card most links become, so the swap barely moves anything. */}
          <div className="aspect-[1.91/1] w-full bg-white/5" />
          <div data-link-preview-text className="px-3 pb-3 pt-3.5 sm:pt-4">
            <Skeleton className="mb-1.5 mt-0.5 h-3 w-20" />
            <Skeleton className="h-4 w-full" />
            <Skeleton className="mt-2 h-3 w-full" />
            <Skeleton className="mb-0.5 mt-1 h-3 w-3/4" />
          </div>
        </div>
      )}
    </div>
  );
}

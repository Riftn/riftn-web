/**
 * Chat Link Previews
 * ==================
 * Fetches and displays OG preview cards for URLs found in chat messages.
 * Shows only the first URL to keep chat lightweight.
 */

import { openOutside } from '@/lib/outside-links';
import { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { fetchLinkPreview, extractUrlsFromText, peekLinkPreview, type LinkPreviewData } from '@/lib/api/link-preview';
import { parseDehubLink, ownSitePath } from '@/lib/dehub-links';
import { clientNavigate } from '@/lib/client-navigate';
import { Skeleton } from '@/components/ui/skeleton';
import { LinkPreviewContent } from '@/components/app/cards/LinkPreviewContent';
import { RichLinkCard } from '@/components/app/cards/RichLinkCardLazy';
import { SpotifyCard } from '@/components/app/cards/SpotifyCard';
import { parseSpotifyLink } from '@/lib/spotify';

// Reuse the URL regex from TranslatableText to match the same URLs shown as 🔗
const URL_REGEX = /(?:https?:\/\/)?(?:www\.)?[-a-zA-Z0-9@:%_+~#=]+(?:\.[-a-zA-Z0-9@:%_+~#=]+)*\.(?:com|org|net|io|co|app|dev|ai|me|tv|xyz|info|gg|cc|ly|fm|sh|site|tech|live|space|link|page|pro|art|club|world|social|store|online|digital|media|studio|agency|blog|shop|network|land|zone|fund|games|gaming|vc|nft|crypto|dao|eth|web3|defi|music|video|news|chat|cloud|host|money|finance|trade|market|exchange|lol|meme|cool|to|uk|de|fr|jp|cn|ru|br|in|au|ca|es|it|nl|se|no|fi|dk|pl|pt|cz|at|ch|be|ie|nz|za|kr|mx|ar|cl|hu|ro|bg|hr|sk|si|lt|lv|ee|is)\b(?:[-a-zA-Z0-9()@:%_+.~#?&\/=]*)/gi;

function extractFirstUrl(text: string): string | null {
  URL_REGEX.lastIndex = 0;
  const match = URL_REGEX.exec(text);
  if (!match) return null;
  const url = match[0];
  // Anything inside Riftn gets its own entity card — scraping our own OG tags
  // to draw a second, worse card under it is pure noise.
  if (parseDehubLink(url)) return null;
  return url.match(/^https?:\/\//i) ? url : `https://${url}`;
}

interface ChatLinkPreviewsProps {
  content: string;
}

/** Links that turned out to have no card: drawn again, a line does not open up for one and fold back. */
const withoutCard = new Set<string>();

export function ChatLinkPreviews({ content }: ChatLinkPreviewsProps) {
  const url = extractUrlsFromText(content).find(value => !parseDehubLink(value)) ?? extractFirstUrl(content);
  const [answer, setAnswer] = useState<{ url: string; preview: LinkPreviewData | null } | null>(null);
  // A link seen before in this visit has its card from the first draw.
  const seen = useMemo(() => (url ? peekLinkPreview(url) : null), [url]);
  const preview = answer && answer.url === url ? answer.preview : seen;
  const loading = !!url && !preview && answer?.url !== url && !withoutCard.has(url);

  const spotify = parseSpotifyLink(url);

  useEffect(() => {
    if (!url) return;
    let cancelled = false;
    void fetchLinkPreview(url).then((data) => {
      if (data) withoutCard.delete(url);
      else withoutCard.add(url);
      if (!cancelled) setAnswer({ url, preview: data });
    });
    return () => { cancelled = true; };
  }, [url]);

  if (!url) return null;
  if (!preview && !loading) return null;

  return (
    <div className="mt-1.5" data-no-navigate="true">
      {preview?.rich ? <RichLinkCard preview={{ ...preview, rich: preview.rich }} /> : preview && spotify ? (
        <SpotifyCard preview={preview} link={spotify} compact />
      ) : preview ? (
        <motion.a
          href={preview.url}
          target="_blank"
          rel="noopener noreferrer"
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          className="block w-full max-w-sm bg-white/5 border border-white/10 rounded-lg overflow-hidden hover:bg-white/[0.08] transition-colors cursor-pointer"
          onClick={(e) => {
            e.stopPropagation();
            e.preventDefault();
            // Our own pages open in place, never as a second copy of the site.
            const own = ownSitePath(preview.url);
            if (own) clientNavigate(own);
            else openOutside(preview.url);
          }}
          onPointerDown={(e) => e.stopPropagation()}
        >
          <LinkPreviewContent key={preview.url} preview={preview} chat />
        </motion.a>
      ) : loading ? (
        <div className="w-full max-w-sm bg-white/5 border border-white/10 rounded-lg overflow-hidden">
          <div className="p-2.5 space-y-1.5">
            <Skeleton className="h-2.5 w-16" />
            <Skeleton className="h-3 w-full" />
            <Skeleton className="h-2.5 w-3/4" />
          </div>
        </div>
      ) : null}
    </div>
  );
}

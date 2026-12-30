import { useSurfaceDraft } from '@/hooks/use-surface-draft';
import { useState, useEffect, useRef, useCallback, type ReactNode } from 'react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Smile } from "lucide-react";
import Search from "@/components/ui/cut-icons/search";

import { cn } from '@/lib/utils';
import { useTranslation } from 'react-i18next';
import { AppState } from '@/components/app/AppState';
import { EmojiPanel } from '@/components/app/emoji/EmojiPanel';
import { PackGrid, PackStrip, StickerPanel, useGifPacks } from '@/components/app/packs/PackPickerParts';
import { SavedGifsPanel } from './SavedGifs';
import { useAuth } from '@/contexts/AuthContext';
import { useKidsModeLock } from '@/hooks/use-kids-mode';
import { LoadFailed } from '@/components/app/LoadFailed';

// GIPHY public beta key (intended for client-side use)
const GIPHY_API_KEY = 'GlVGYHkr3WSBnllca54iNt0yFbjz7L65';

interface GiphyGif {
  id: string;
  images: {
    fixed_width: { url: string; width?: string; height?: string };
    original: { url: string };
  };
  title: string;
}

interface PickerGif { url: string; ratio: number }

const toPickerGif = ({ images: { fixed_width: { url, width, height } } }: GiphyGif): PickerGif => {
  const ratio = Number(width) / Number(height);
  return { url, ratio: Number.isFinite(ratio) && ratio > 0 ? ratio : 16 / 9 };
};

/** Two columns of whole GIFs: each one goes under the shorter column. */
function inTwoColumns(gifs: PickerGif[]): [PickerGif[], PickerGif[]] {
  const columns: [PickerGif[], PickerGif[]] = [[], []];
  const heights = [0, 0];
  for (const gif of gifs) {
    const at = heights[1] < heights[0] ? 1 : 0;
    columns[at].push(gif);
    heights[at] += 1 / gif.ratio;
  }
  return columns;
}

/** Null when they could not load, which is not the same as none. */
async function fetchTrendingGifs(): Promise<PickerGif[] | null> {
  try {
    const res = await fetch(`https://api.giphy.com/v1/gifs/trending?api_key=${GIPHY_API_KEY}&limit=20&rating=pg-13`);
    if (!res.ok) return null;
    const data = await res.json();
    return (data.data || []).map(toPickerGif);
  } catch {
    return null;
  }
}

async function searchGifs(query: string): Promise<PickerGif[] | null> {
  try {
    const res = await fetch(`https://api.giphy.com/v1/gifs/search?api_key=${GIPHY_API_KEY}&q=${encodeURIComponent(query)}&limit=20&rating=pg-13`);
    if (!res.ok) return null;
    const data = await res.json();
    return (data.data || []).map(toPickerGif);
  } catch {
    return null;
  }
}

interface EmojiGifPickerProps {
  onEmojiSelect: (emoji: string) => void;
  onGifSelect: (gifUrl: string) => void;
  /** Overrides the trigger's default ghost-button look — for callers whose
   *  neighbouring controls use a different button style (e.g. the comment
   *  composer's bordered glass pills instead of the chat rail's ghost icons). */
  triggerClassName?: string;
  triggerLabel?: string;
  /** Overrides the Smile glyph's default size, to match a neighbouring icon
   *  size other than the chat rail's w-5 h-5. */
  iconClassName?: string;
  /** Opens on this tab instead of Emoji (a GIF button opens straight on GIFs). */
  startTab?: 'emoji' | 'sticker' | 'gif';
  /** Shows this text in the trigger instead of the smiley (e.g. "GIF"). */
  triggerText?: string;
  /** Shows this glyph in the trigger instead of the smiley (the phone comment
   *  box uses its paperclip: files, emoji and GIFs all behind one button). */
  triggerIcon?: ReactNode;
  /** A row above the tabs, e.g. "Photo, video or audio"; gets a close(). */
  header?: (close: () => void) => ReactNode;
}

export function EmojiGifPicker({ onEmojiSelect, onGifSelect, triggerClassName, triggerLabel, iconClassName, startTab, triggerText, triggerIcon, header }: EmojiGifPickerProps) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  // Touch screens: the picker opens beside the keyboard instead of taking
  // focus, so the composer stays open with its text and caret and the user
  // carries on typing. Desktop keeps the search field focus it always had.
  const [touch] = useState(() => typeof window !== 'undefined' && !!window.matchMedia?.('(pointer: coarse)').matches);
  const keepComposerFocus = (e: React.MouseEvent) => {
    if (!(e.target as HTMLElement).closest('input, textarea')) e.preventDefault();
  };
  const [activeTab, setActiveTab] = useState<'emoji' | 'sticker' | 'gif'>('emoji');
  const gifPacks = useGifPacks();
  const { isAuthenticated } = useAuth();
  const [savedOpen, setSavedOpen] = useState(false);
  const showSaved = savedOpen && isAuthenticated;
  // Kids Mode: creator packs are unreviewed uploads, the same reason custom
  // emoji are hidden there — no Stickers tab and no GIF packs, GIPHY only.
  const kids = useKidsModeLock();
  const [gifSearchQuery, setGifSearchQuery] = useSurfaceDraft("components/app/chat/EmojiGifPicker.tsx:gifSearchQuery", '');
  const [gifs, setGifs] = useState<PickerGif[]>([]);
  const [loadingGifs, setLoadingGifs] = useState(false);
  const [gifsFailed, setGifsFailed] = useState(false);
  const showGifs = (results: PickerGif[] | null) => {
    setGifs(results ?? []);
    setGifsFailed(results === null);
    setLoadingGifs(false);
  };
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Load trending GIFs when GIF tab opens
  useEffect(() => {
    if (open && activeTab === 'gif' && gifs.length === 0 && !gifSearchQuery) {
      setLoadingGifs(true);
      void fetchTrendingGifs().then(showGifs);
    }
  }, [open, activeTab]);

  // Debounced search
  const debouncedSearch = useCallback((query: string) => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    if (!query.trim()) {
      setLoadingGifs(true);
      void fetchTrendingGifs().then(showGifs);
      return;
    }
    setLoadingGifs(true);
    debounceRef.current = setTimeout(() => {
      void searchGifs(query).then(showGifs);
    }, 500);
  }, []);

  const handleSearchChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    setGifSearchQuery(value);
    debouncedSearch(value);
  };

  // Emoji go into a message being written, so the picker stays open for
  // several picks; tapping outside or the smiley again closes it.
  const handleEmojiClick = (emoji: string) => {
    onEmojiSelect(emoji);
  };

  const handleGifClick = (gifUrl: string) => {
    onGifSelect(gifUrl);
    setOpen(false);
    setGifSearchQuery.complete(gifSearchQuery, '');
  };

  // Reset on close
  useEffect(() => {
    if (!open) {
      setGifSearchQuery.initialize('');
      setGifs([]);
    }
  }, [open, setGifSearchQuery]);

  return (
    <Popover open={open} onOpenChange={(next) => { if (next && startTab) setActiveTab(startTab); setOpen(next); }}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label={triggerLabel}
          className={cn("h-8 w-8 text-white hover:text-white hover:bg-zinc-700", triggerClassName)}
          onPointerDown={touch ? (e) => e.preventDefault() : undefined}
          onMouseDown={touch ? (e) => e.preventDefault() : undefined}
        >
          {triggerIcon ?? (triggerText ? <span className="text-xs font-bold leading-none">{triggerText}</span> : <Smile className={cn("w-5 h-5", iconClassName)} />)}
        </Button>
      </PopoverTrigger>
      <PopoverContent 
        collisionPadding={8}
        onOpenAutoFocus={touch ? (e) => e.preventDefault() : undefined}
        onCloseAutoFocus={touch ? (e) => e.preventDefault() : undefined}
        // Taps on emoji, GIFs and tabs leave the composer focused; only the
        // search fields take the keyboard.
        onMouseDown={touch ? keepComposerFocus : undefined}
        className="w-[calc(100vw-1rem)] sm:w-[22rem] p-0 overflow-hidden" 
        align="start"
        side="top"
      >
        {header?.(() => setOpen(false))}
        {/* Tab switcher */}
        <div className="flex border-b border-white/10">
          {(kids ? (['emoji', 'gif'] as const) : (['emoji', 'sticker', 'gif'] as const)).map((tab) => (
            <button
              aria-pressed={activeTab === tab}
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={`flex-1 py-2.5 text-sm font-medium transition-colors ${
                activeTab === tab
                  ? 'text-white border-b-2 border-white'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              {t(tab === 'emoji' ? 'emojiPicker.tabEmoji' : tab === 'sticker' ? 'creatorPacks.tabStickers' : 'emojiPicker.tabGif', tab === 'emoji' ? 'Emoji' : tab === 'sticker' ? 'Stickers' : 'GIF')}
            </button>
          ))}
        </div>

        {activeTab === 'emoji' ? (
          <EmojiPanel onSelect={handleEmojiClick} autoFocus={!touch} />
        ) : activeTab === 'sticker' && !kids ? (
          <StickerPanel onSelect={handleGifClick} />
        ) : (
          <>
            {!kids && <PackStrip kind="gif" packs={gifPacks.packs} active={gifPacks.active} onChange={(id) => { setSavedOpen(false); gifPacks.setActive(id); }} leading="GIPHY" saved={isAuthenticated ? { on: showSaved, onOpen: () => setSavedOpen(true) } : undefined} />}
            {!kids && showSaved ? (
              <SavedGifsPanel onSelect={handleGifClick} />
            ) : !kids && gifPacks.items ? (
              <div className="max-h-72 overflow-y-auto">
                <PackGrid kind="gif" items={gifPacks.items} onSelect={handleGifClick} />
              </div>
            ) : (
            <>
            {/* GIF Search */}
            <div className="p-2 border-b border-white/10">
              <div className="relative">
                <Search className="absolute left-2 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-500" />
                <Input
                  type="search"
                  placeholder={t('emojiPicker.searchGifs')}
                  value={gifSearchQuery}
                  onChange={handleSearchChange}
                  className="pl-8 h-8 bg-white/5 border-white/10 text-white text-sm placeholder:text-zinc-500"
                />
              </div>
            </div>
            
            <div className="p-2 text-xs text-zinc-400 font-medium">
              {gifSearchQuery ? t('emojiPicker.searchResults') : t('emojiPicker.trending')}
            </div>
            
            {/* GIF grid */}
            <div className="p-2 pt-0 max-h-[max(8rem,min(16rem,calc(var(--radix-popover-content-available-height)-13rem)))] overflow-y-auto">
              {loadingGifs ? (
                <div aria-hidden className="grid grid-cols-2 gap-2">
                  {[0, 1, 2, 3, 4, 5].map((i) => <div key={i} className="theme-skeleton aspect-video rounded-lg" />)}
                </div>
              ) : gifsFailed ? (
                <LoadFailed onRetry={() => debouncedSearch(gifSearchQuery)} />
              ) : gifs.length === 0 ? (
                <AppState icon="search" title={t('emojiPicker.noGifs')} kind="search-empty" size="compact" />
              ) : (
                <div className="grid grid-cols-2 items-start gap-2">
                  {inTwoColumns(gifs).map((column, side) => (
                    <div key={side} className="flex flex-col gap-2">
                      {column.map(({ url, ratio }) => (
                        <button
                          key={url}
                          onClick={() => handleGifClick(url)}
                          style={{ aspectRatio: ratio }}
                          className="w-full rounded-lg overflow-hidden hover:ring-2 hover:ring-white transition-all"
                        >
                          <img
                            src={url}
                            alt={t('emojiPicker.tabGif', 'GIF')}
                            className="w-full h-full object-cover"
                            loading="lazy"
                          />
                        </button>
                      ))}
                    </div>
                  ))}
                </div>
              )}
            </div>
            
            <div className="p-2 border-t border-white/10 text-center">
              <span className="text-xs text-zinc-400">{t('emojiPicker.poweredByGiphy')}</span>
            </div>
            </>
            )}
          </>
        )}
      </PopoverContent>
    </Popover>
  );
}

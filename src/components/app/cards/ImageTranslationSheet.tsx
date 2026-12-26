import { useTranslation as _useCopy } from 'react-i18next';
/**
 * Image Translation Sheet Component
 * ==================================
 * Bottom sheet/drawer that displays OCR + translation results for images.
 * Shows loading state, extracted text, and translated text.
 */

import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ChevronDown, ChevronUp, Loader2, AlertCircle } from "lucide-react";
import Languages from "@/components/ui/cut-icons/language";

import X from "@/components/ui/cut-icons/close";

import { LANGUAGE_NAMES, type ImageTranslationPage } from '@/hooks/use-image-translation';
import { Skeleton } from '@/components/ui/skeleton';
import { AppState } from '@/components/app/AppState';
import {
  Drawer,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
} from '@/components/ui/drawer';

interface ImageTranslationSheetProps {
  isOpen: boolean;
  onClose: () => void;
  isLoading: boolean;
  error: string | null;
  result: {
    extractedText: string;
    translatedText: string;
    sourceLang: string;
    hasText: boolean;
  } | null;
  /** A post with several pictures: each one with its own words, in the post's order. */
  pages?: ImageTranslationPage[];
  /** Opened from the Moments viewer, which sits above every other layer. */
  aboveMoment?: boolean;
}

/** One picture of several: the picture, then its words. */
function TranslatedPicture({ page, at }: { page: ImageTranslationPage; at: number }) {
  const { t: _copy } = _useCopy();
  const [showOriginal, setShowOriginal] = useState(false);
  const { result } = page;
  return (
    <li data-translated-picture={page.loading ? 'loading' : result?.hasText ? 'text' : 'none'} aria-busy={page.loading}
      className="flex gap-3 border-b border-white/10 py-4 first:pt-0 last:border-0 last:pb-0">
      <img src={page.url} alt={String(at + 1)} loading="lazy" draggable={false} className="h-16 w-12 shrink-0 rounded-lg object-cover" />
      <div className="min-w-0 flex-1">
        {page.loading ? (
          <div className="space-y-2 pt-1" role="status" aria-label={_copy("copy.698275f4f03b", { defaultValue: "Extracting and translating text..." })}>
            <Skeleton className="h-3 w-11/12" />
            <Skeleton className="h-3 w-3/4" />
          </div>
        ) : result?.hasText ? (
          <>
            <p className="whitespace-pre-wrap text-sm leading-relaxed text-white">{showOriginal ? result.extractedText : result.translatedText}</p>
            {result.extractedText !== result.translatedText && (
              <button type="button" onClick={(e) => { e.stopPropagation(); setShowOriginal(!showOriginal); }}
                className="-ml-1 mt-1 min-h-9 px-1 text-xs font-medium text-zinc-400 hover:text-white">
                {showOriginal ? _copy('chatHold.translate', { defaultValue: 'Translate' }) : _copy("copy.ba0d098ebfc0", { defaultValue: "Original text" })}
              </button>
            )}
          </>
        ) : (
          <p className="text-sm text-zinc-400">{page.error ?? _copy("copy.3912eeeb7329", { defaultValue: "No text found in this image" })}</p>
        )}
      </div>
    </li>
  );
}

export function ImageTranslationSheet({
  isOpen,
  onClose,
  isLoading,
  error,
  result,
  pages,
  aboveMoment,
}: ImageTranslationSheetProps) {
  const { t: _copy } = _useCopy();
  const [showOriginal, setShowOriginal] = useState(false);

  const sourceLangName = result?.sourceLang 
    ? LANGUAGE_NAMES[result.sourceLang] || result.sourceLang.toUpperCase()
    : _copy("copy.b764cdc0eab7", { defaultValue: "Unknown" });

  return (
    <Drawer open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DrawerContent column glass className={aboveMoment ? "max-h-[70dvh] overflow-hidden z-[2147482010]" : "max-h-[70dvh] overflow-hidden"} overlayClassName={aboveMoment ? "z-[2147482009]" : undefined}>
        <DrawerHeader className="border-b border-white/10 pb-3">
          <div className="flex items-center justify-between">
            <DrawerTitle className="text-white font-semibold flex items-center gap-2">
              <Languages className="w-5 h-5 text-white" />{_copy("copy.374c72f1af45", { defaultValue: "Image translation" })}</DrawerTitle>
            <button
              onClick={onClose}
              className="w-8 h-8 rounded-xl flex items-center justify-center text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </DrawerHeader>

        <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
          {!!pages?.length && <ul>{pages.map((page, i) => <TranslatedPicture key={page.url + i} page={page} at={i} />)}</ul>}

          {/* Loading State */}
          {isLoading && (
            <div className="flex flex-col items-center justify-center py-12 gap-3">
              <Loader2 className="w-8 h-8 text-white animate-spin" />
              <p className="text-zinc-400 text-sm">{_copy("copy.698275f4f03b", { defaultValue: "Extracting and translating text..." })}</p>
            </div>
          )}

          {/* Error State */}
          {error && !isLoading && (
            <div className="flex flex-col items-center justify-center py-8 gap-3">
              <div className="w-12 h-12 rounded-xl bg-red-500/20 flex items-center justify-center">
                <AlertCircle className="w-6 h-6 text-red-400" />
              </div>
              <p className="text-red-400 text-sm text-center">{error}</p>
            </div>
          )}

          {/* No Text Found */}
          {result && !result.hasText && !isLoading && !error && (
            <AppState icon="posts" title={_copy("copy.3912eeeb7329", { defaultValue: "No text found in this image" })} size="drawer" />
          )}

          {/* Translation Result */}
          {result && result.hasText && !isLoading && !error && (
            <>
              {/* Source Language Badge */}
              <div className="flex items-center gap-2">
                <span className="px-2 py-1 rounded-lg bg-zinc-800 text-white text-xs">{_copy("copy.6991865c05c9", { defaultValue: "Translated from {{value1}}", value1: sourceLangName })}
                </span>
              </div>

              {/* Translated Text */}
              <div className="space-y-2">
                <div className="bg-zinc-800/50 rounded-xl p-4 border border-white/5">
                  <p className="text-white text-sm leading-relaxed whitespace-pre-wrap">
                    {result.translatedText}
                  </p>
                </div>
              </div>

              {/* Original Text (Collapsible) */}
              <div className="space-y-2">
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    setShowOriginal(!showOriginal);
                  }}
                  className="flex items-center gap-2 text-zinc-500 hover:text-zinc-400 transition-colors"
                >
                  <span className="text-xs font-medium">{_copy("copy.ba0d098ebfc0", { defaultValue: "Original text" })}</span>
                  {showOriginal ? (
                    <ChevronUp className="w-4 h-4" />
                  ) : (
                    <ChevronDown className="w-4 h-4" />
                  )}
                </button>
                
                <AnimatePresence>
                  {showOriginal && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.2 }}
                      className="overflow-hidden"
                    >
                      <div className="bg-zinc-900 rounded-xl p-4 border border-white/5">
                        <p className="text-zinc-400 text-sm leading-relaxed whitespace-pre-wrap">
                          {result.extractedText}
                        </p>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </>
          )}
        </div>
      </DrawerContent>
    </Drawer>
  );
}

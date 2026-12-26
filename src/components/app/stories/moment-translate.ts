/**
 * "Translate" in a Moment's menu: its caption and the words drawn on the
 * picture, read in the viewer's language in one sheet. Text drawn on a Moment
 * is flattened into its overlay (or the photo itself), so that part goes
 * through the same picture reader posts use for "Translate image".
 *
 * Kept in step with riftn-mobile/components/Stories/moment-translate.ts.
 */
import { supabase } from '@/integrations/supabase/client';
import { cdnImageSource } from '@/lib/media-url';
import { translateForReading } from '@/components/app/TranslatableText';
import type { StoryItem } from '@/lib/api/dehub/stories';

export interface MomentTranslation {
  extractedText: string;
  translatedText: string;
  sourceLang: string;
  hasText: boolean;
}

type MomentFields = Pick<StoryItem, 'id' | 'type' | 'overlayUrl' | 'mediaUrl' | 'posterUrl' | 'caption'>;

/** The picture holding a Moment's drawn words: its text layer, else the photo or video cover. */
export function momentPicture(item: Pick<StoryItem, 'type' | 'overlayUrl' | 'mediaUrl' | 'posterUrl'>): string | null {
  return item.overlayUrl || (item.type === 'photo' ? item.mediaUrl : item.posterUrl) || null;
}

async function readPicture(url: string, language: string) {
  const { data, error } = await supabase.functions.invoke('translate-image', {
    body: { imageUrl: cdnImageSource(url), targetLang: language },
  });
  if (error || data?.error) throw new Error('translate-image failed');
  return {
    extractedText: String(data?.extractedText || ''),
    translatedText: String(data?.translatedText || ''),
    sourceLang: String(data?.sourceLang || ''),
    hasText: data?.hasText ?? false,
  };
}

const cache = new Map<string, MomentTranslation>();

export async function translateMoment(item: MomentFields, language: string): Promise<MomentTranslation> {
  const key = `${item.id}::${language}`;
  const cached = cache.get(key);
  if (cached) return cached;
  const caption = item.caption?.trim() || '';
  const picture = momentPicture(item);
  const [said, drawn] = await Promise.all([
    caption ? translateForReading(caption, language).catch(() => null) : Promise.resolve(null),
    picture ? readPicture(picture, language).catch(() => null) : Promise.resolve(null),
  ]);
  if (!drawn && (!caption || (picture && !said))) throw new Error('translate failed');
  const original = [caption, drawn?.hasText ? drawn.extractedText.trim() : ''].filter(Boolean);
  const translated = [
    caption ? (said?.trim() || caption) : '',
    drawn?.hasText ? (drawn.translatedText.trim() || drawn.extractedText.trim()) : '',
  ].filter(Boolean);
  const result: MomentTranslation = {
    extractedText: original.join('\n\n'),
    translatedText: translated.join('\n\n'),
    sourceLang: (drawn?.hasText && drawn.sourceLang) || '',
    hasText: original.length > 0,
  };
  cache.set(key, result);
  return result;
}

import { useCallback, useEffect, useRef, useState } from 'react';
import i18next from 'i18next';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { ownKeyHeaders } from '@/lib/api/dehub/own-key-headers';
import type { MediaFile } from '../types';
import { grabTimedFrameDataUrls, suggestFrameTimes } from '../lib/video-frames';

export interface VideoSuggestions {
  titles: string[];
  description: string;
  hashtags: string[];
}

/**
 * Composer AI menu > "Suggest title & tags" for a video post: up to 8 small
 * frames from across the video and the draft go to enhance-text (mode video-meta), and 3 titles, a
 * description and hashtags come back in the poster's language. Nothing is
 * written into the post until the creator taps a suggestion.
 */
export function useVideoSuggestions(video: MediaFile | undefined, title: string, text: string) {
  const [result, setResult] = useState<VideoSuggestions | null>(null);
  const [loading, setLoading] = useState(false);
  const run = useRef(0);

  // A different video gets its own suggestions.
  const videoUrl = video?.preview;
  useEffect(() => {
    run.current++;
    setResult(null);
    setLoading(false);
  }, [videoUrl]);

  const suggest = useCallback(async () => {
    if (!video) return;
    const id = ++run.current;
    setLoading(true);
    try {
      const times = video.duration ? suggestFrameTimes(video.duration, video.trimStart, video.trimEnd) : [0.5];
      const { frames, frameTimes } = await grabTimedFrameDataUrls(video.preview, times, video.videoEdits);
      const draft = [title.trim(), text.trim()].filter(Boolean).join('\n\n');
      const { data, error } = await supabase.functions.invoke<VideoSuggestions & { error?: string }>('enhance-text', {
        body: { mode: 'video-meta', text: draft, frames, frameTimes, lang: i18next.resolvedLanguage || i18next.language || 'en' },
        headers: ownKeyHeaders(),
      });
      if (id !== run.current) return;
      if (error || !data || data.error || (!data.titles?.length && !data.description && !data.hashtags?.length)) {
        toast.error(i18next.t('post.suggest.failed', { defaultValue: 'Couldn’t make suggestions. Try again.' }));
        return;
      }
      setResult({ titles: data.titles ?? [], description: data.description ?? '', hashtags: data.hashtags ?? [] });
    } catch {
      if (id === run.current) toast.error(i18next.t('post.suggest.failed', { defaultValue: 'Couldn’t make suggestions. Try again.' }));
    } finally {
      if (id === run.current) setLoading(false);
    }
  }, [video, title, text]);

  return { result, loading, suggest };
}

/** Hashtags written in the draft, with their #. */
function tagsIn(text: string): string[] {
  return Array.from(text.matchAll(/#[\p{L}\p{N}_]+/gu), (m) => m[0]);
}

/** The draft with these hashtags added at the end, skipping any it already has. */
export function withHashtags(text: string, tags: string[]): string {
  const have = new Set(tagsIn(text).map((h) => h.slice(1).toLowerCase()));
  const add = tags.filter((t) => !have.has(t.toLowerCase())).map((t) => `#${t}`);
  if (!add.length) return text;
  const body = text.replace(/\s+$/, '');
  if (!body) return add.join(' ');
  // Keep adding to a hashtag line the draft already ends with.
  const lastLine = body.split('\n').pop() ?? '';
  const sep = /^(\s*#[\p{L}\p{N}_]+)+\s*$/u.test(lastLine) ? ' ' : '\n\n';
  return `${body}${sep}${add.join(' ')}`;
}

/** True when the draft already has this hashtag. */
export function hasHashtag(text: string, tag: string): boolean {
  return tagsIn(text).some((h) => h.slice(1).toLowerCase() === tag.toLowerCase());
}

/** The draft with this hashtag taken out, and the empty line it leaves tidied. */
export function withoutHashtag(text: string, tag: string): string {
  const esc = tag.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return text
    .replace(new RegExp(`(^|\\s)#${esc}(?![\\p{L}\\p{N}_])[ \\t]?`, 'giu'), '$1')
    .replace(/[ \t]+$/gm, '')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/\s+$/, '');
}

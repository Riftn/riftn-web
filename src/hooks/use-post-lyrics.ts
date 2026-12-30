import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { getPostLyrics } from '@/lib/api/dehub/post-lyrics';
import { ownLyricLines } from '@/lib/own-lyrics';
import { useTranscript } from './use-transcript';

export const postLyricsKey = (tokenId: string) => ['post-lyrics', tokenId] as const;

export function usePostLyricsText(tokenId: string, enabled = true) {
  const id = Number(tokenId);
  return useQuery({
    queryKey: postLyricsKey(String(tokenId)),
    queryFn: async () => (await getPostLyrics(id)).text,
    enabled: enabled && id > 0,
    staleTime: 5 * 60_000,
    retry: false,
  });
}

/** The creator's words, with times where the song's transcript has them. */
export function usePostLyrics(tokenId: string, kind: 'audio' | 'video') {
  const { data: text } = usePostLyricsText(tokenId);
  const { transcript } = useTranscript(kind, text ? tokenId : null);
  const segments = transcript?.segments;
  return useMemo(() => (text ? ownLyricLines(text, segments) : []), [text, segments]);
}

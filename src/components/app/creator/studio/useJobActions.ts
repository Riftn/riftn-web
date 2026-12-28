import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { useAuth } from '@/contexts/AuthContext';
import { useEditorQuota } from '@/hooks/use-editor-quota';
import { useVideoDownload } from '@/hooks/use-video-download';
import { sendJobToEditor } from '@/lib/creator/sendToEditor';
import { buildAvatarUrl } from '@/lib/media-url';
import type { GenerationJob } from '@/store/generationStore';

export function extensionFor(job: GenerationJob): string {
  switch (job.kind) {
    case 'video':
      return 'mp4';
    case 'audio':
      return 'mp3';
    case 'model3d':
      // The format the creator actually asked for wins. fal's URLs do not
      // reliably carry an extension, so sniffing one mislabels an FBX as .glb.
      return (
        job.exportFormat ??
        job.url?.match(/\.(glb|gltf|usdz|fbx|obj|stl)(?:\?|$)/i)?.[1]?.toLowerCase() ??
        'glb'
      );
    default:
      return 'png';
  }
}

/**
 * The `download` attribute is ignored for cross-origin URLs, and every video
 * result and some image results are served from a provider origin, so a plain
 * anchor just navigated away instead of saving. Fetch to a blob first so the
 * link is same-origin and the filename sticks.
 */
export function useJobDownload(): (job: GenerationJob) => Promise<void> {
  const downloadVideo = useVideoDownload();
  const { user } = useAuth();
  return useCallback(async (job: GenerationJob) => {
    // A transcript has no asset to fetch — it is already in hand, so it is
    // written straight out as a text file rather than downloaded from anywhere.
    if (!job.url && job.transcript) {
      const blob = new Blob([job.transcript], { type: 'text/plain;charset=utf-8' });
      const objectUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = objectUrl;
      link.download = `riftn-transcript-${job.id}.txt`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(objectUrl), 30_000);
      return;
    }
    if (!job.url) return;
    if (job.kind === "video") {
      await downloadVideo({ url: job.url, title: "riftn-video-" + job.id, username: user?.username, avatarUrl: buildAvatarUrl(user?.address || "", user?.avatarImageUrl || user?.avatarUrl, 1024) });
      return;
    }
    const filename = `riftn-${job.kind}-${job.id}.${extensionFor(job)}`;
    let href = job.url;
    let objectUrl: string | null = null;
    try {
      const res = await fetch(job.url);
      if (res.ok) {
        objectUrl = URL.createObjectURL(await res.blob());
        href = objectUrl;
      }
    } catch {
      // Blocked by CORS: fall back to opening the asset directly.
    }
    const a = document.createElement('a');
    a.href = href;
    a.download = filename;
    a.rel = 'noopener';
    if (!objectUrl) a.target = '_blank';
    document.body.appendChild(a);
    a.click();
    a.remove();
    if (objectUrl) setTimeout(() => URL.revokeObjectURL(objectUrl!), 30_000);
  }, [downloadVideo, user?.username, user?.address, user?.avatarImageUrl, user?.avatarUrl]);
}

/** Puts a result on the timeline and opens it there. Resolves false when it could not be added. */
export function useSendToTimeline(wallet: string | null, onOpenEditor: () => void): (job: GenerationJob) => Promise<boolean> {
  const { t } = useTranslation();
  const { badgeBalance, username } = useEditorQuota();
  return useCallback(async (job: GenerationJob) => {
    const id = await sendJobToEditor(job, { wallet, badgeBalance, username });
    if (!id) return false;
    toast.success(t('creator.addedToTimeline'));
    onOpenEditor();
    return true;
  }, [wallet, badgeBalance, username, onOpenEditor, t]);
}

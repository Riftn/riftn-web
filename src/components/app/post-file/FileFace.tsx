import File from '@/components/ui/cut-icons/file';
import Images from '@/components/ui/cut-icons/images';
import Music from '@/components/ui/cut-icons/music';
import Video from '@/components/ui/cut-icons/video';
import { fileBadge, formatBytes, type DriveKind } from '@/lib/api/dehub/drive';

const ICON = { image: Images, video: Video, audio: Music } as const;

/** Icon, name and "ZIP · 48 MB": the left of a file row, the same on the post and in the composer. */
export function FileFace({ name, size, kind, note }: { name: string; size: number; kind: DriveKind; note?: string }) {
  const Icon = ICON[kind as keyof typeof ICON] ?? File;
  return (
    <>
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-white" style={{ background: 'var(--kit-chip-bg)' }}>
        <Icon className="h-5 w-5" />
      </span>
      <span className="min-w-0 flex-1 text-left">
        <span className="block truncate text-[14px] font-semibold leading-5 text-white" title={name} dir="auto">{name}</span>
        <span className="block truncate text-[12px] leading-4 text-white/70">{[fileBadge(name), formatBytes(size), note].filter(Boolean).join(' · ')}</span>
      </span>
    </>
  );
}

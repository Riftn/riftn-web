import { DEFAULT_BANNER_COUNT } from '../lib/default-banner';

export interface BuiltFile { fileName: string; originalFileNames?: string[] }

/** The built files of the covers for profiles without one (src/lib/default-banner.ts), in their order. */
export function defaultCoverFiles(bundle: Record<string, BuiltFile>): string[] {
  const files = Object.values(bundle);
  return Array.from({ length: DEFAULT_BANNER_COUNT }, (_, i) => {
    const file = files.find(({ originalFileNames }) => originalFileNames?.some(name => name.endsWith(`/banners/default-banner-${i + 1}.webp`)));
    if (!file) throw new Error(`[first-posts] default cover ${i + 1} is not in the build`);
    return file.fileName;
  });
}

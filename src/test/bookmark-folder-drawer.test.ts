import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const drawer = readFileSync(
  join(process.cwd(), 'src', 'components', 'app', 'bookmarks', 'SaveToFolderDrawer.tsx'),
  'utf8',
);
const foldersHook = readFileSync(
  join(process.cwd(), 'src', 'hooks', 'use-bookmark-folders.ts'),
  'utf8',
);

describe('bookmark folder drawer regression contract', () => {
  it('is as tall as its folders, never past the visible viewport or the bottom safe area', () => {
    expect(drawer).toContain('max-h-[calc(100dvh_-_env(safe-area-inset-top)_-_0.75rem)]');
    expect(drawer).toContain('env(safe-area-inset-bottom)');
    expect(drawer).toContain('md:max-h-[min(85dvh,640px)]');
  });

  it('uses the shared tick and buttons', () => {
    expect(drawer).not.toMatch(/yellow-[0-9]+/);
    expect(drawer).toContain('data-tick');
    expect(drawer).toContain('<KitButton variant="primary"');
  });

  it('owns feedback above its content without duplicate global toasts', () => {
    expect(drawer).toContain('<StatusNote role="alert" tone="error"');
    expect(drawer).toContain("suppressToast: true");
    expect(drawer).not.toContain("import { toast } from 'sonner'");
    expect(drawer).toMatch(/await addToFolderAsync\(\{ folderId: created\._id,[^;]+;\s*onOpenChange\(false\)/);
    expect(foldersHook).toContain('if (!suppressToast)');
  });

  it('offers the public-playlist switch when creating a folder', () => {
    expect(drawer).toContain("t('bookmarks.playlist.makePublic')");
    expect(drawer).toContain('isPublic: newFolderPublic');
  });
});

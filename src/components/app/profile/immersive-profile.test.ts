import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

const read = (path: string) => readFileSync(`src/${path}`, 'utf8');

it('keeps the Immersive banner at the 3:1 every theme uses', () => {
  expect(read('components/app/profile/ProfileHeader.tsx')).toContain('data-profile-cover data-pull-through className="relative block aspect-[3/1]');
  for (const file of ['styles/immersive-pages.css', 'styles/immersive-responsive.css', 'styles/media-layouts.css', 'components/app/profile/immersive-profile.css']) {
    const rules = read(file).match(/\[data-profile-cover\][^{}]*\{[^}]*\}/g) ?? [];
    for (const rule of rules) expect(rule).not.toMatch(/aspect-ratio|max-height|min-height/);
  }
});

it('shows the rows on desktop only and never for a closed or blocked profile', () => {
  const page = read('pages/app/ProfilePage.tsx');
  expect(page).toMatch(/immersiveChannel && activeTab === 'home' && !data\.isBlocked[^]*?!data\.isTargetPrivate \|\| data\.isFollowing/);
});

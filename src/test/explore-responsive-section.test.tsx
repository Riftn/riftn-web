import { render } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { ExploreListSection } from '@/components/app/explore/ExploreListSection';

vi.mock('@/components/app/war/WarHudIcon', () => ({ ThemedIcon: () => null }));

it('keeps the same media subtree while switching Explore headers', () => {
  const section = (boxed: boolean) => (
    <ExploreListSection icon="videos" title="Trending" boxed={boxed}>
      <video />
    </ExploreListSection>
  );
  const page = render(section(true));
  const player = page.container.querySelector('video');
  expect(player).not.toBeNull();
  page.rerender(section(false));
  expect(page.container.querySelector('[data-explore-list-section] video')).toBe(player);
  page.rerender(section(true));
  expect(page.container.querySelector('[data-page-bento] video')).toBe(player);
  page.unmount();
});

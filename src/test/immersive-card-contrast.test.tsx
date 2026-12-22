import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import { parse } from 'postcss';
import { expect, it, vi } from 'vitest';
import { CommunityCard } from '@/components/app/communities/CommunityCard';
import type { Community } from '@/hooks/use-communities';

const appearance = vi.hoisted(() => ({ theme: 'immersive', themeChoice: 'immersive-light' }));
vi.mock('@/contexts/ThemeContext', () => ({ useAppTheme: () => appearance }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
vi.mock('@/lib/media-url', () => ({ storageImage: (url: string) => url, deviceWidth: (n: number) => n }));
vi.mock('@/components/app/communities/DescriptionWithLinks', () => ({
  DescriptionWithLinks: ({ text }: { text: string }) => <p>{text}</p>,
}));

const sheet = (name: string) => parse(readFileSync(resolve(__dirname, '../styles', name + '.css'), 'utf8'));
const light = sheet('immersive-light');

it('gives the people rail dark ink and distinct Follow, Follow back and Following colours', () => {
  const tokens: Record<string, string> = {};
  sheet('follow-cards').walkRules(rule => {
    if (rule.selector.includes("[data-theme='immersive']") && rule.selector.includes("[data-system-tone='light']")) {
      rule.walkDecls(/^--fc-/, d => { tokens[d.prop] = d.value; });
    }
  });
  expect(tokens).toMatchObject({
    '--fc-ink': '#0b0b0d', '--fc-muted': 'rgb(11 11 13 / 0.64)', '--fc-bg': '#f4f4f6',
    '--fc-btn': '#0b0b0d', '--fc-btn-ink': '#ffffff', '--fc-btn-done-ink': '#0b0b0d',
  });
  expect(light.toString()).toContain('color: var(--fc-btn-ink) !important');
  expect(light.toString()).toContain('color: var(--fc-btn-done-ink) !important');
});

it('limits dark media treatment to covered Immersive Light communities', () => {
  // Only the row itself counts: the drawn banner inside it is always dark art.
  const render = (banner_url?: string) => renderToStaticMarkup(
    <CommunityCard isMember onClick={() => {}} community={{
      name: 'Group', description: 'About', is_private: true, member_count: 7,
      created_at: '2025-01-01', banner_url,
    } as Community} />
  ).split('>')[0];
  expect(render('/banner.jpg')).toContain('data-keep-dark');
  expect(render()).not.toContain('data-keep-dark');
  try {
    appearance.themeChoice = 'immersive';
    expect(render('/banner.jpg')).not.toContain('data-keep-dark');
    appearance.theme = 'system';
    appearance.themeChoice = 'system-light';
    expect(render('/banner.jpg')).not.toContain('data-keep-dark');
  } finally {
    Object.assign(appearance, { theme: 'immersive', themeChoice: 'immersive-light' });
  }
});

it('keeps white cover text above 4.5:1 on the brightest possible image', () => {
  const values: Record<string, string> = {};
  light.walkRules('[data-community-card][data-keep-dark]', rule => {
    rule.walkDecls(d => { values[d.prop] = d.value; });
  });
  expect(values.color).toBe('#fff');
  expect(values.background).toBe('#101010');
  const alpha = Number(values.opacity);
  const channel = (16 * (1 - alpha) + 255 * alpha) / 255;
  const luminance = ((channel + 0.055) / 1.055) ** 2.4;
  expect(1.05 / (luminance + 0.05)).toBeGreaterThan(4.5);
});

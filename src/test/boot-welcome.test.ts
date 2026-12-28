import { readFileSync } from 'node:fs';
import { beforeEach, expect, it } from 'vitest';

const page = readFileSync('index.html', 'utf8');
const from = page.indexOf("var introDismissed = localStorage.getItem('dehub.homeIntroDismissed')");
const decide = page.slice(from, page.indexOf("if (location.pathname === '/' && (!location.search", from));

/** Whether index.html keeps the welcome off Home before the app is there. */
const withoutWelcome = () => {
  const root = { dataset: {} as Record<string, string> };
  new Function('d', 'location', decide)(root, { pathname: '/' });
  return root.dataset.homeIntro === 'off';
};

beforeEach(() => localStorage.clear());

it('greets a visitor, and nobody who is signed in', () => {
  expect(withoutWelcome()).toBe(false);
  localStorage.setItem('dehub_token', 'a');
  localStorage.setItem('dehub_token_expires_at', String(Date.now() + 1000));
  expect(withoutWelcome()).toBe(true);
});

it('knows a member whose sign-in ran out overnight and will be renewed', () => {
  localStorage.setItem('dehub_token', 'a');
  localStorage.setItem('dehub_token_expires_at', String(Date.now() - 1000));
  expect(withoutWelcome()).toBe(false);
  localStorage.setItem('dehub_refresh_token', 'b');
  expect(withoutWelcome()).toBe(true);
});

it('respects a dismissed welcome', () => {
  localStorage.setItem('dehub.homeIntroDismissed', '1');
  expect(withoutWelcome()).toBe(true);
});

it('preloads only the responsive globe for the phone welcome', () => {
  const start = page.indexOf('if (p === "/" && document.documentElement.dataset.homeIntro');
  const preload = page.slice(start, page.indexOf('if (p === "/" || p === "/app"', start));
  const links: HTMLLinkElement[] = [];
  const doc = {
    documentElement: { dataset: {} },
    createElement: () => ({ imageSrcset: '', setAttribute() {} }),
    head: { appendChild: (link: HTMLLinkElement) => links.push(link) },
  };
  new Function('p', 'document', 'window', preload)('/', doc, { matchMedia: () => ({ matches: true }) });
  expect(links).toHaveLength(1);
  expect(links[0]).toMatchObject({ rel: 'preload', as: 'image' });
  expect(links[0].imageSrcset).toContain('globe-240.webp 240w');
  expect(page).not.toMatch(/welcomeTree|welcome-tree/);
});

import { readFileSync } from 'node:fs';
import { beforeEach, expect, it } from 'vitest';

const page = readFileSync('index.html', 'utf8');
const from = page.indexOf("var introDismissed = localStorage.getItem('dehub.homeIntroDismissed')");
const decide = page.slice(from, page.indexOf('// The welcome panel wears', from));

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

import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';

vi.mock('@/lib/api/dehub/safety', () => ({ checkLink: vi.fn(async () => ({ state: 'ok' })) }));
vi.mock('@/lib/api/dehub/post-stats', () => ({ reportPostEvent: vi.fn() }));
import SafetyGate from '@/components/app/safety/SafetyGate';

afterEach(cleanup);

/** False when the tap was stopped before the browser followed the link. */
const tap = (href: string) => {
  document.body.insertAdjacentHTML('beforeend', '<div data-row><a data-safe-link><span>open</span></a></div>');
  const link = document.querySelector('[data-row]:last-child a')!;
  link.setAttribute('href', href);
  return fireEvent.click(link.firstElementChild!);
};

it('a tap on code dressed up as a link does nothing', () => {
  render(<SafetyGate />);
  for (const href of ['javascript:alert(1)', ' JaVa\nScript:alert(1)', 'vbscript:x']) expect(tap(href)).toBe(false);
  expect(tap('#top')).toBe(true);
  expect(screen.queryByRole('dialog')).toBeNull();
});

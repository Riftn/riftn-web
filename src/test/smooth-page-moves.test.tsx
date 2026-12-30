import { readFileSync } from 'node:fs';
import { render } from '@testing-library/react';
import { useRef } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ChatGPTManualSteps } from '@/components/ConnectChatGPTLink';
import { useLateArrival } from '@/hooks/use-late-arrival';
import { showRouteLoadingShell } from '@/lib/route-loading-shell';

let words = '';
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => words && `${words} ${key}` }) }));

const css = (name: string) => readFileSync(`src/styles/${name}.css`, 'utf8');
const animate = vi.fn(() => ({ cancel: vi.fn() }));
Object.defineProperty(HTMLElement.prototype, 'animate', { configurable: true, value: animate });
Object.defineProperty(HTMLElement.prototype, 'offsetHeight', { configurable: true, value: 100 });

afterEach(() => { animate.mockClear(); document.body.innerHTML = ''; });

function openShell(background: string) {
  document.body.innerHTML = `<main data-main-panel style="background-color:${background}"><div data-page-visible></div></main>`;
  return showRouteLoadingShell('Post')!;
}

describe('the cover over a page that is opening', () => {
  it('fades the page under it only when the theme lets the page show through', () => {
    openShell('rgb(0, 0, 0)').remove();
    expect(animate).not.toHaveBeenCalled();
    openShell('rgba(0, 0, 0, 0)').remove();
    expect(animate).toHaveBeenCalledOnce();
  });

  it('leaves at once when the page was ready before the cover showed', () => {
    openShell('rgb(0, 0, 0)').reveal();
    expect(document.querySelector('.app-route-loading-shell')).toBeNull();
  });
});

it('opens the space for a card whose data lands late, but not for one already there', () => {
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ height: 80, top: 100 } as DOMRect);
  function Card({ shown }: { shown: boolean }) {
    const ref = useRef<HTMLDivElement>(null);
    useLateArrival(ref, shown);
    return shown ? <div ref={ref} /> : null;
  }
  render(<Card shown />);
  expect(animate).not.toHaveBeenCalled();
  const late = render(<Card shown={false} />);
  late.rerender(<Card shown />);
  expect(animate).toHaveBeenCalledOnce();
});

it('leaves no empty steps behind when the words arrive after the page', () => {
  words = '';
  const steps = render(<ChatGPTManualSteps />);
  words = 'Say';
  steps.rerender(<ChatGPTManualSteps />);
  expect([...steps.container.querySelectorAll('li')].map((step) => step.textContent !== '')).toEqual([true, true, true, true]);
});

describe('theme sheets', () => {
  it('War frames the sign-in sheet without filling over it', () => {
    const rule = css('war-theme').split("[data-post-modal]::after {")[1].split('}')[0];
    expect(rule).toContain('background-color: transparent');
  });

  it('shares open pages between Legacy tones and leaves Colourful its cards and tabs', () => {
    const sheet = css('legacy-open');
    const layout = sheet.split('--lo-page: #000;')[0].trim().split('\n').at(-1);
    expect(layout).toMatch(/^html\[data-theme='system'\]:not\(\[data-colourful\]\)(?::not\(#_\))+ \{$/);
    expect(sheet).toContain("&[data-system-tone='light']");
    expect(sheet).toContain('--lo-page: var(--sl-page)');
    expect(sheet).toContain('--lo-ink: var(--sl-ink)');
    expect(sheet).toContain('[data-kit-pill-tabs-slot] { flex: 1 0 100%; order: 3; }');
    expect(sheet).not.toMatch(/(?:background|color): #(?:fff|000)\b/i);
  });
});

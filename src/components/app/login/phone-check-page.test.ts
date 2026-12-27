import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const script = readFileSync('public/phone-check.js', 'utf8');
type Options = Record<string, (value?: unknown) => void>;

function open(search = '') {
  let options = {} as Options;
  const answers: string[] = [];
  const logs: string[] = [];
  const page = {
    turnstile: { render: (_: string, given: Options) => { options = given; return 'w'; }, reset: vi.fn() },
    ReactNativeWebView: { postMessage: (raw: string) => answers.push(JSON.parse(raw).token) },
    renderCheck: () => {},
  };
  const send = (_: string, init: { body: string }) => {
    logs.push(JSON.parse(init.body).logs[0].message);
    return Promise.resolve();
  };
  new Function('window', 'location', 'parent', 'fetch', script)(
    page, { hash: '#0x4AAAAAAAtestkey', search, origin: 'https://riftn.com' }, page, send);
  page.renderCheck();
  return { options: () => options, answers, logs };
}

describe('phone check page', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  it('gives up and reports a check that never finishes', () => {
    const { answers, logs } = open();
    vi.advanceTimersByTime(39000);
    expect(answers).toEqual([]);
    vi.advanceTimersByTime(2000);
    expect(answers).toEqual(['']);
    expect(logs).toContain('phone check: stuck on verifying');
  });

  it('follows the light or dark look it is asked for', () => {
    expect(open('?theme=light').options().theme).toBe('light');
    expect(open('?theme=dark').options().theme).toBe('dark');
    expect(open().options().theme).toBe('dark');
  });

  it('waits for a person to tick the box', () => {
    const { options, answers } = open();
    options()['before-interactive-callback']();
    vi.advanceTimersByTime(80000);
    expect(answers).toEqual([]);
    options()['after-interactive-callback']();
    options().callback('token');
    vi.advanceTimersByTime(80000);
    expect(answers).toEqual(['token']);
  });
});

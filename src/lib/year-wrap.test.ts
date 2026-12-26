import { afterEach, describe, expect, it, vi } from 'vitest';
import { WRAP_YEAR, wrapUpInApp, wrapUpInSeason, wrapUpPath } from './year-wrap';
import { tellApp, yearInApp } from '@/components/app/stories/year/year-app';

const app = window as unknown as { __riftnYearApp?: boolean; ReactNativeWebView?: { postMessage: (m: string) => void } };
afterEach(() => { delete app.__riftnYearApp; delete app.ReactNativeWebView; });

describe('the wrap up button', () => {
  it('stays until the end of January', () => {
    expect(wrapUpInSeason(new Date(WRAP_YEAR, 11, 25))).toBe(true);
    expect(wrapUpInSeason(new Date(WRAP_YEAR + 1, 0, 31, 23))).toBe(true);
    expect(wrapUpInSeason(new Date(WRAP_YEAR + 1, 1, 1))).toBe(false);
    expect(wrapUpPath('ada')).toBe('/ada/2026wrapup');
  });
});

describe('inside the phone app', () => {
  it('is off in a browser, and in any other page the app shows', () => {
    expect(wrapUpInApp()).toBe(false);
    app.ReactNativeWebView = { postMessage: vi.fn() };
    expect(yearInApp()).toBe(false);
  });
  it('asks the app in the words it listens for', () => {
    const postMessage = vi.fn();
    Object.assign(app, { __riftnYearApp: true, ReactNativeWebView: { postMessage } });
    expect(yearInApp()).toBe(true);
    tellApp({ do: 'open', path: '/app/post/1' });
    expect(JSON.parse(postMessage.mock.calls[0][0])).toEqual({ type: 'riftn-year', do: 'open', path: '/app/post/1' });
  });
});

import { act, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { setAutoTranslateEnabled } from '@/lib/auto-translate-setting';
import { SquareChat } from './SquareChat';
import type { SquareLine } from './useSquare';
import { HeadWords, overHeads, useTranslating } from './translate';
import type { Line } from './wire';

const ENGLISH: Record<string, string> = {
  'Merhaba nasılsınız bugün': 'Hello, how are you today?',
  'Merhaba arkadaşlar nasılsınız': 'Hi friends, how is it going?',
  'Günaydın herkese nasılsınız': 'Good morning everyone, how are you?',
  'Yarın buluşalım arkadaşım olur mu': 'Shall we meet tomorrow, my friend?',
  'Teşekkürler kardeşim iyi akşamlar': 'Thank you brother, good evening',
};
const invoke = vi.hoisted(() => vi.fn());
vi.mock('@/integrations/supabase/client', () => ({ supabase: { functions: { invoke } } }));
vi.mock('@/hooks/use-user-language', () => ({ useUserLanguage: () => ({ language: 'en' }), LANGUAGE_NAMES: {} }));

const line = (id: number, n: number, text: string, more: Partial<Line> = {}): Line => ({ id, n, name: `P${n}`, text, ...more });
const chat = (lines: Line[], bridge?: { postMessage: (message: string) => void }) => {
  const square = { state: 'in', me: { n: 1, signedIn: true }, lines, say: vi.fn(), earlier: vi.fn(), hasEarlier: false } as unknown as SquareLine;
  const Chat = () => <SquareChat square={square} refused={() => ''} signIn={() => {}} onName={() => {}} translating={useTranslating(bridge)} />;
  return render(<Chat />);
};
const told = (value?: object) => { (window as unknown as { riftnTranslate?: object }).riftnTranslate = value; dispatchEvent(new Event('riftn-translate')); };

beforeEach(() => {
  Object.assign(window, { innerWidth: 1400, innerHeight: 900 });
  vi.stubGlobal('IntersectionObserver', undefined);
  invoke.mockReset().mockImplementation(async (_: string, { body }: { body: { text: string } }) => ({ data: { translatedText: ENGLISH[body.text], detectedLanguage: { language: 'tr' } }, error: null }));
  act(() => setAutoTranslateEnabled(true));
});
afterEach(() => { act(() => told(undefined)); vi.unstubAllGlobals(); });

it('reads another language in yours, and gives the original back', async () => {
  chat([line(1, 2, 'Merhaba nasılsınız bugün'), line(2, 1, 'Merhaba benim güzel kardeşim'), line(3, 3, 'Hello there, how are you')]);
  await screen.findByText(ENGLISH['Merhaba nasılsınız bugün'], {}, { timeout: 3000 });
  // Yours and the one in your language are left alone.
  expect(invoke).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByRole('button', { name: 'Show original' }));
  expect(screen.getByText('Merhaba nasılsınız bugün')).toBeInTheDocument();
});

it('puts every line back when switched off, and still translates one you ask for', async () => {
  chat([line(1, 2, 'Merhaba arkadaşlar nasılsınız')]);
  await screen.findByText(ENGLISH['Merhaba arkadaşlar nasılsınız'], {}, { timeout: 3000 });
  fireEvent.click(screen.getByRole('button', { name: 'Auto-translate' }));
  expect(screen.getByText('Merhaba arkadaşlar nasılsınız')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Translate' }));
  await screen.findByText(ENGLISH['Merhaba arkadaşlar nasılsınız']);
});

it('sends a whisper to the translator only when you ask for it', async () => {
  chat([line(1, 2, 'Yarın buluşalım arkadaşım olur mu', { to: { n: 1, name: 'P1' } })]);
  await new Promise(done => setTimeout(done, 500));
  expect(invoke).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Translate' }));
  await screen.findByText(ENGLISH['Yarın buluşalım arkadaşım olur mu']);
});

it('sends nothing from an app that can’t ask, and asks first in one that can', async () => {
  const bridge = { postMessage: vi.fn() };
  chat([line(1, 2, 'Günaydın herkese nasılsınız')], bridge);
  await new Promise(done => setTimeout(done, 500));
  expect(screen.queryByRole('button', { name: 'Auto-translate' })).toBeNull();
  act(() => told({ allowed: false, on: false }));
  fireEvent.click(screen.getByRole('button', { name: 'Translate' }));
  expect(bridge.postMessage).toHaveBeenCalledWith('square:translate:on');
  expect(invoke).not.toHaveBeenCalled();
  act(() => told({ allowed: true, on: true }));
  await screen.findByText(ENGLISH['Günaydın herkese nasılsınız'], {}, { timeout: 3000 });
});

it('puts the translation over the head of whoever spoke', async () => {
  const put = vi.fn(), said = line(1, 2, 'Teşekkürler kardeşim iyi akşamlar');
  render(<HeadWords line={said} auto put={put} />);
  await waitFor(() => expect(put).toHaveBeenLastCalledWith(said, ENGLISH['Teşekkürler kardeşim iyi akşamlar']), { timeout: 3000 });
});

it('looks after the newest line of each person, not yours and not old ones', () => {
  const lines = [line(1, 2, 'a', { at: 5 }), line(2, 2, 'b'), line(3, 3, 'c'), line(4, 2, 'd'), line(5, 1, 'e')];
  expect(overHeads(lines, ({ n }) => n === 1).map(({ id }) => id)).toEqual([4, 3]);
});

it('keeps the switch of the website where the settings have it', () => {
  const { result } = renderHook(() => useTranslating());
  expect(result.current).toMatchObject({ offered: true, asks: false, auto: true });
  act(() => result.current.turn(false));
  expect(result.current.auto).toBe(false);
});

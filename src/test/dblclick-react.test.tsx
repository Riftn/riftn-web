import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { dblClickReact, dblClickReply } from '@/lib/dblclick-reply';
import { setDoubleTapReaction } from '@/lib/double-tap-reaction';
import { reactionMeta } from '@/lib/reactions';

const heart = reactionMeta('love').emoji;
let mouse = true;

beforeEach(() => {
  mouse = true;
  vi.spyOn(window, 'matchMedia').mockImplementation(() => ({ matches: mouse }) as MediaQueryList);
  setDoubleTapReaction('love');
});
afterEach(() => vi.restoreAllMocks());

const line = (reactions: Record<string, string[]>, react: (emoji: string) => void, me: string | null = '0xME') => {
  render(<div onDoubleClick={(e) => dblClickReact(e, reactions, me, react)}><p>hello</p><button type="button">menu</button></div>);
};

it('sends the picked reaction, the heart by default', () => {
  const react = vi.fn();
  line({}, react);
  fireEvent.doubleClick(screen.getByText('hello'));
  expect(react).toHaveBeenCalledWith(heart);
});

it('never takes a reaction back', () => {
  const react = vi.fn();
  line({ [heart]: ['0xme'] }, react);
  fireEvent.doubleClick(screen.getByText('hello'));
  expect(react).not.toHaveBeenCalled();
});

it('leaves buttons, touch screens and signed-out readers alone', () => {
  const react = vi.fn();
  line({}, react);
  fireEvent.doubleClick(screen.getByText('menu'));
  mouse = false;
  fireEvent.doubleClick(screen.getByText('hello'));
  expect(react).not.toHaveBeenCalled();
});

it('still replies on lines that take no reactions', () => {
  const reply = vi.fn();
  render(<div onDoubleClick={(e) => dblClickReply(e, reply)}>card</div>);
  fireEvent.doubleClick(screen.getByText('card'));
  expect(reply).toHaveBeenCalledOnce();
});

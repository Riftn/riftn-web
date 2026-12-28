import { useState } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MessageField } from './growing-field';

const view = vi.hoisted(() => ({ phone: true }));
vi.mock('@/hooks/use-mobile', () => ({ useIsMobile: () => view.phone }));

const LINE = 24;
const heights = (lines: () => number) =>
  vi.spyOn(HTMLElement.prototype, 'scrollHeight', 'get').mockImplementation(() => lines() * LINE);

function Box({ onSend, returnBreaks }: { onSend?: () => void; returnBreaks?: boolean }) {
  const [text, setText] = useState('');
  return <MessageField aria-label="box" value={text} onValue={setText} onSend={onSend} returnBreaks={returnBreaks} max={120} />;
}

describe('MessageField', () => {
  afterEach(() => { vi.restoreAllMocks(); view.phone = true; });

  it('grows a line at a time on phones, then scrolls', () => {
    let lines = 1;
    heights(() => lines);
    render(<Box />);
    const box = screen.getByLabelText('box');
    expect(box.tagName).toBe('TEXTAREA');
    expect(box.style.height).toBe('24px');
    lines = 3;
    fireEvent.change(box, { target: { value: 'a\nb\nc' } });
    expect(box.style.height).toBe('72px');
    expect(box.style.overflowY).toBe('hidden');
    lines = 8;
    fireEvent.change(box, { target: { value: 'a\nb\nc\nd\ne\nf\ng\nh' } });
    expect(box.style.height).toBe('120px');
    expect(box.style.overflowY).toBe('auto');
  });

  it('keeps the one-line box on desktop, and return sends', () => {
    view.phone = false;
    const send = vi.fn();
    render(<Box onSend={send} />);
    const box = screen.getByLabelText('box');
    expect(box.tagName).toBe('INPUT');
    fireEvent.keyDown(box, { key: 'Enter' });
    expect(send).toHaveBeenCalledTimes(1);
  });

  it('starts a new line on touch where return breaks', () => {
    vi.spyOn(window, 'matchMedia').mockReturnValue({ matches: true } as MediaQueryList);
    const send = vi.fn();
    render(<Box onSend={send} returnBreaks />);
    fireEvent.keyDown(screen.getByLabelText('box'), { key: 'Enter' });
    expect(send).not.toHaveBeenCalled();
  });
});

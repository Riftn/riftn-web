import React, { useState } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import { installQuietTextareas } from '@/lib/quiet-textarea';

function Box() {
  const [text, setText] = useState('');
  return <><textarea aria-label="box" value={text} onChange={(event) => setText(event.target.value)} /><button onClick={() => setText('')}>clear</button></>;
}

it('leaves the page alone for a typed letter, and catches up once the box is left', () => {
  installQuietTextareas();
  render(<Box />);
  const box = screen.getByLabelText('box') as HTMLTextAreaElement;
  const seen = new MutationObserver(() => undefined);
  seen.observe(box, { childList: true, characterData: true, subtree: true });
  box.focus();
  fireEvent.change(box, { target: { value: 'hello' } });
  expect(box.value).toBe('hello');
  expect(seen.takeRecords()).toHaveLength(0);
  box.blur();
  fireEvent.change(box, { target: { value: 'hello there' } });
  expect(box.defaultValue).toBe('hello there');
  fireEvent.click(screen.getByText('clear'));
  expect(box.value).toBe('');
});

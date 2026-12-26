import { useState } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ChatLinkTextarea } from '@/components/app/chat/ChatLinkTextarea';

function Composer() {
  const [draft, setDraft] = useState('Go to ');
  return <>
    <ChatLinkTextarea value={draft} onChange={event => setDraft(event.target.value)} />
    <output>{draft}</output>
  </>;
}

function pasteLink() {
  render(<Composer />);
  const field = screen.getByRole('textbox') as HTMLTextAreaElement;
  field.setSelectionRange(6, 6);
  fireEvent.paste(field, { clipboardData: { getData: () => 'x.com/riftn' } });
  fireEvent.input(field, { inputType: 'insertFromPaste', target: { value: 'Go to x.com/riftn' } });
  return field;
}

describe('chat links', () => {
  it('keeps the full draft and opts into visible link text on Backspace', () => {
    const field = pasteLink();
    expect(field.value).toBe('Go to 🔗');
    expect(screen.getByRole('status').textContent).toBe('Go to x.com/riftn');
    fireEvent.input(field, { inputType: 'deleteContentBackward', target: { value: 'Go to ' } });
    expect(field.value).toBe('Go to x.com/riftn');
    expect(screen.getByRole('status').textContent).toBe('Go to <x.com/riftn>');
  });

  it('keeps the URL when the author keeps typing after the icon', () => {
    const field = pasteLink();
    fireEvent.input(field, { inputType: 'insertText', target: { value: 'Go to 🔗 now' } });
    expect(screen.getByRole('status').textContent).toBe('Go to x.com/riftn now');
  });
});

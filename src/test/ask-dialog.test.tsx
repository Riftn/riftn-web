import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { AskHost } from '@/components/app/ask/AskHost';
import { askConfirm, askText, splitQuestion, useAskStore } from '@/lib/ask';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  useAskStore.setState({ questions: [], hosts: 0 });
});

const ask = <T,>(start: () => Promise<T>) => {
  let reply!: Promise<T>;
  act(() => { reply = start(); });
  return reply;
};

describe('the shared question dialog', () => {
  it('answers yes only when the named button is pressed', async () => {
    render(<AskHost />);
    const reply = ask(() => askConfirm("Delete Mia? This can't be undone.", { action: 'Delete', danger: true }));
    expect((await screen.findByRole('alertdialog')).textContent).toContain('Delete Mia?');
    expect(screen.getByText("This can't be undone.")).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    expect(await reply).toBe(true);
    await waitFor(() => expect(useAskStore.getState().questions).toHaveLength(0));
  });

  it('counts Cancel and Escape as no', async () => {
    render(<AskHost />);
    const cancelled = ask(() => askConfirm('Leave?', { action: 'Leave' }));
    fireEvent.click(await screen.findByRole('button', { name: 'common.cancel' }));
    expect(await cancelled).toBe(false);
    const escaped = ask(() => askConfirm('Resign?', { action: 'Resign' }));
    fireEvent.keyDown(await screen.findByRole('alertdialog'), { key: 'Escape' });
    expect(await escaped).toBe(false);
  });

  it('asks once when the same question is asked twice in a row', async () => {
    render(<AskHost />);
    const first = ask(() => askConfirm('Withdraw?', { action: 'Withdraw' }));
    const second = ask(() => askConfirm('Withdraw?', { action: 'Withdraw' }));
    expect(await second).toBe(false);
    fireEvent.click(await screen.findByRole('button', { name: 'Withdraw' }));
    expect(await first).toBe(true);
  });

  it('takes a trimmed answer, and refuses an empty one', async () => {
    render(<AskHost />);
    const reply = ask(() => askText('New folder', { action: 'Create', placeholder: 'Folder name' }));
    const field = await screen.findByRole('textbox', { name: 'Folder name' });
    expect((screen.getByRole('button', { name: 'Create' }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(field, { target: { value: '  Trips ' } });
    fireEvent.submit(field.closest('form')!);
    expect(await reply).toBe('Trips');
  });

  it('falls back to the browser box where nothing can draw the question', async () => {
    const native = vi.fn(() => true);
    vi.stubGlobal('confirm', native);
    expect(await askConfirm('Delete?', { action: 'Delete' })).toBe(true);
    expect(native).toHaveBeenCalledWith('Delete?');
    vi.unstubAllGlobals();
  });

  it('splits a question from the line under it in every script it can', () => {
    expect(splitQuestion('Leave?')).toEqual({ title: 'Leave?' });
    expect(splitQuestion('¿Borrar? No se puede deshacer.')).toEqual({ title: '¿Borrar?', body: 'No se puede deshacer.' });
    expect(splitQuestion('حذف؟ لا يمكن التراجع.')).toEqual({ title: 'حذف؟', body: 'لا يمكن التراجع.' });
  });

  it('is the only place that opens a browser pop-up', () => {
    const files = (dir: string): string[] => readdirSync(dir).flatMap(name => {
      const path = join(dir, name);
      if (statSync(path).isDirectory()) return name === 'test' || name === '__tests__' ? [] : files(path);
      return /\.tsx?$/.test(name) && !/\.test\./.test(name) ? [path] : [];
    });
    const found = files('src').filter(path => /\bwindow\.(confirm|prompt|alert)\(/.test(readFileSync(path, 'utf8')));
    expect(found).toEqual([join('src', 'lib', 'ask.ts')]);
  });
});

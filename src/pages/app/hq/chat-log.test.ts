import { describe, expect, it } from 'vitest';
import { act, hear, settle, write, type Said } from './chat-log';

const mine = new Set(['a', 'b']);
const texts = (lines: Said[]) => lines.map(({ text, sending }) => text + (sending ? '…' : ''));

describe('HQ chat', () => {
  it('shows your words before the server has them, and once after', () => {
    let lines = write([], 'a', 'hello');
    expect(texts(lines)).toEqual(['hello…']);
    lines = hear(lines, [{ id: 7, from: 'a', name: 'Me', text: 'hello' }], mine);
    expect(texts(lines)).toEqual(['hello']);
    expect(settle(lines, 'hello', true)).toEqual(lines);
  });
  it('keeps your words when the answer arrives but the line itself never does', () => {
    const lines = settle(write([], 'a', 'hello'), 'hello', true);
    expect(texts(lines)).toEqual(['hello']);
    // It turns up later, after walking back in with a new id.
    expect(texts(hear(lines, [{ id: 7, from: 'a', name: 'Me', text: 'hello' }], mine))).toEqual(['hello']);
  });
  it('lets you say the same thing twice', () => {
    let lines = hear([], [{ id: 1, from: 'a', name: 'Me', text: 'hi' }], mine);
    lines = write(lines, 'b', 'hi');
    expect(texts(hear(lines, [{ id: 1, from: 'a', name: 'Me', text: 'hi' }], mine))).toEqual(['hi', 'hi…']);
  });
  it('takes back what was turned down', () => {
    expect(settle(write([], 'a', 'no'), 'no', false)).toEqual([]);
  });
  it('still counts new lines as new after the server starts its numbers again', () => {
    let lines = hear([], [{ id: 900, from: 'x', name: 'X', text: 'before' }], mine);
    lines = hear(lines, [{ id: 1, from: 'x', name: 'X', text: 'after' }], mine);
    expect(lines[1].id).toBeGreaterThan(lines[0].id);
  });
  it('shows a second wave in a row once', () => {
    expect(act(act([], 'x', 'X', 'wave'), 'x', 'X', 'wave')).toHaveLength(1);
  });
});

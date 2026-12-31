import { beforeEach, describe, expect, it } from 'vitest';
import { adoptAccountReadButton, readButtonCustoms, setReadButtonPlace } from './read-button';

describe('mark all read button', () => {
  beforeEach(() => localStorage.clear());

  it('comes back from the account when the device lost its copy', () => {
    setReadButtonPlace('left');
    const account = readButtonCustoms();
    localStorage.clear();
    expect(readButtonCustoms()).toEqual({});
    expect(adoptAccountReadButton(account)).toBe(false);
    expect(readButtonCustoms()).toEqual({ readButton: 'left' });
  });

  it("keeps the device's own pick, Off included", () => {
    setReadButtonPlace('off');
    adoptAccountReadButton({ readButton: 'right' });
    expect(readButtonCustoms()).toEqual({ readButton: 'off' });
  });

  it('sends up a pick made before the account had one, and ignores nonsense', () => {
    expect(adoptAccountReadButton({ readButton: 'up' })).toBe(false);
    setReadButtonPlace('move');
    expect(adoptAccountReadButton({})).toBe(true);
  });
});

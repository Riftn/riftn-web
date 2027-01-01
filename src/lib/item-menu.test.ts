import { afterEach, describe, expect, it, vi } from 'vitest';
import { itemAt, personMenu, watchItemMenus } from './item-menu';

const mount = (html: string) => { document.body.innerHTML = html; return document.body.querySelector('[data-hit]')!; };
afterEach(() => { document.body.innerHTML = ''; vi.restoreAllMocks(); });

describe('what the item menu opens on', () => {
  it('reads the page a marked row leads to, on a click and on a hold', () => {
    const hit = mount('<button data-item-menu="/kira"><span data-hit>Kira</span></button>');
    expect(itemAt(hit, false)?.path).toBe('/kira');
    expect(itemAt(hit, true)?.path).toBe('/kira');
  });

  it('takes our own links and leaves every other link to the browser', () => {
    expect(itemAt(mount('<a data-hit href="/app/events/7">Event</a>'), false)?.path).toBe('/app/events/7');
    expect(itemAt(mount('<a data-hit href="https://riftn.com/kira?ref=1">Kira</a>'), false)?.path).toBe('/kira?ref=1');
    expect(itemAt(mount('<a data-hit href="https://example.com/x">Out</a>'), false)).toBeNull();
    expect(itemAt(mount('<a data-hit href="mailto:a@b.co">Mail</a>'), false)).toBeNull();
    expect(itemAt(mount('<a data-hit href="/app/events/7">Event</a>'), true)).toBeNull();
  });

  it('copies the words of a chat row, not its buttons', () => {
    const hit = mount('<div data-text-menu="row"><i data-hit>face</i><p data-text-menu>Hello there</p><button>Copy</button></div>');
    expect(itemAt(hit, false)?.text).toBe('Hello there');
  });

  it('leaves fields and plain page space alone', () => {
    expect(itemAt(mount('<div data-item-menu="/kira"><input data-hit /></div>'), false)).toBeNull();
    expect(itemAt(mount('<div data-hit>nothing</div>'), false)).toBeNull();
  });

  it('only answers a right-click nothing nearer has answered', () => {
    const stop = watchItemMenus();
    const hit = mount('<button data-item-menu="/kira" data-hit>Kira</button>');
    const click = () => { const e = new MouseEvent('contextmenu', { bubbles: true, cancelable: true }); hit.dispatchEvent(e); return e.defaultPrevented; };
    expect(click()).toBe(true);
    hit.addEventListener('contextmenu', (e) => e.stopPropagation());
    expect(click()).toBe(false);
    stop();
  });

  it('marks nobody when there is nobody to open', () => {
    expect(personMenu('@kira')).toEqual({ 'data-item-menu': '/kira' });
    expect(personMenu(null, '0xabc')).toEqual({ 'data-item-menu': '/0xabc' });
    expect(personMenu(undefined, null)).toEqual({});
  });
});

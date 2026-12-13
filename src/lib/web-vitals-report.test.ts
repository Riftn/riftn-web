import { describe, expect, it } from 'vitest';
import { describeDialog, describeElement, routeShape, tapNear } from './web-vitals-report';

describe('web vitals report', () => {
  it('matches the input before navigation even when the clicked element is gone', () => {
    const taps = [
      { at: 100, type: 'click', route: routeShape('/app/post/1234'), element: 'a' },
      { at: 104, type: 'keydown', route: '/app', element: 'input' },
    ];
    expect(tapNear(taps, 104, 'click')?.route).toBe('/app/post/:id');
    expect(tapNear(taps, 500, 'click')).toBeUndefined();
  });

  it('groups pages by kind', () => {
    expect(routeShape('/post/2008')).toBe('/post/:id');
    expect(routeShape('/app/post/2008/info')).toBe('/app/post/:id/info');
    expect(routeShape('/')).toBe('/');
    expect(routeShape('/app/explore')).toBe('/app/explore');
  });

  it('names the control a tap landed on without reading its text or label', () => {
    document.body.innerHTML = '<button role="tab" data-feed-nav aria-label="View Dana\'s profile" class="flex h-11 w-11"><svg><path id="p"/></svg>Dana</button>';
    const name = describeElement(document.getElementById('p'));
    expect(name).toBe('button[role=tab][data-feed-nav].flex.h-11');
    expect(name).not.toContain('Dana');
    expect(describeElement(null)).toBeNull();
  });

  it('tells sheets apart by the data names inside them, never their text', () => {
    document.body.innerHTML = '<div role="dialog" data-vaul-drawer data-state="open"><input data-menu-search value="Dana"><a id="t" data-menu-tile="idle" data-state="on">Dana</a><div data-menu-footer>Dana</div></div><p id="out">x</p>';
    const name = describeDialog(document.getElementById('t'));
    expect(name).toBe('menu-search,menu-tile,menu-footer');
    expect(describeDialog(document.getElementById('out'))).toBeNull();
    expect(describeDialog(null)).toBeNull();
  });
});

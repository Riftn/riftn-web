import { describe, expect, it } from 'vitest';
import { describeElement, routeShape } from './web-vitals-report';

describe('web vitals report', () => {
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
});

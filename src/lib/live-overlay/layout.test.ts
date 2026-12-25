import { describe, expect, it } from 'vitest';
import { newWidget } from './registry';
import { spillsOverPicture } from './layout';

describe('spillsOverPicture', () => {
  it('lets a gift celebration out of its box, and nothing else', () => {
    const alert = newWidget('tip_alert', []);
    expect(spillsOverPicture(alert)).toBe(true);
    expect(spillsOverPicture({ ...alert, settings: { ...alert.settings, style: 'banner' } })).toBe(false);
    expect(spillsOverPicture(newWidget('follow_alert', []))).toBe(false);
    expect(spillsOverPicture(newWidget('goal_bar', []))).toBe(false);
  });
});

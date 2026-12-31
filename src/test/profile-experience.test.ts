import { describe, expect, it } from 'vitest';
import { experienceAccountPath, experienceLogoUrl, headlineEntry, monthsWorked, readExperience, sortExperience } from '@/lib/profile-experience';

const job = (over: Record<string, unknown> = {}) => ({ company: 'Ant Soccer', title: 'CEO', start: '2023-04', end: null, logo: null, account: null, accountUsername: null, ...over });

describe('profile experience', () => {
  it('reads only well-formed jobs', () => {
    expect(readExperience(null)).toEqual([]);
    expect(readExperience([job(), { company: 1 }, 'x'])).toHaveLength(1);
  });

  it('builds logo links only from our own keys', () => {
    const key = 'experience-logos/0x' + 'a'.repeat(40) + '-abc123.webp';
    expect(experienceLogoUrl(key)).toMatch(/^https:\/\/.+experience-logos\//);
    expect(experienceLogoUrl('https://evil.example/x.png')).toBeNull();
    expect(experienceLogoUrl('//evil.example/x.png')).toBeNull();
    expect(experienceLogoUrl('blob:https://riftn.com/1')).toBe('blob:https://riftn.com/1');
  });

  it('leads with the current job and counts months both ends', () => {
    const list = sortExperience([job({ company: 'Old', start: '2015-01', end: '2016-12' }), job()]);
    expect(headlineEntry(list)?.company).toBe('Ant Soccer');
    expect(monthsWorked({ start: '2015-01', end: '2016-12' })).toBe(24);
    expect(experienceAccountPath({ account: '0xabc', accountUsername: 'antsoccergame' })).toBe('/antsoccergame');
  });
});

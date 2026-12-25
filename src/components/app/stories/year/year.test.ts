import { pairCells } from './year-world';
import { pullOf, turnsOver } from './year-turn';
import { describe, expect, it } from 'vitest';
import type { YearData } from '@/lib/api/dehub/your-year';
import { pictureSources } from './year-card';
import { badgeSteps, yearFaces, yearKind, yearSlides } from './year';
import { badgeSpot, yearWishes } from './year-words';

const empty: YearData = {
  year: 2026, pictures: [], watched: { hours: 0, months: Array(12).fill(0) },
  clock: { hours: Array(24).fill(0), nightShare: 0 }, people: [], lives: 0, posts: 0, bestPost: null,
  tips: { sent: 0, earned: 0, people: 0, months: Array(12).fill(0) }, ideas: [], runs: [], balances: [],
};
const me = { tier: null, hideBadge: false, invite: 'https://riftn.com/ada' };

describe('yearSlides', () => {
  it('leaves out every page with nothing on it', () => {
    expect(yearSlides(empty, me).map(s => s.type)).toEqual(['cover', 'card', 'wishes']);
  });

  it('never puts a hidden badge on the card that gets shared', () => {
    const card = yearSlides(empty, { ...me, tier: 'Octopus', hideBadge: true }).find(s => s.type === 'card');
    expect(card).toMatchObject({ type: 'card', tier: null });
  });

  it('keeps token amounts off the shared card', () => {
    const card = yearSlides({ ...empty, posts: 4, tips: { ...empty.tips, sent: 900, earned: 50 } }, me).find(s => s.type === 'card');
    expect(card).toMatchObject({ stats: [{ kind: 'posts', value: 4 }] });
  });

  it("never calls somebody else's live your own", () => {
    const host = { address: '0x1', username: 'kai', displayName: 'Kai', avatarImageUrl: null };
    const slides = yearSlides({ ...empty, stayed: { host, title: 'Drive', minutes: 90, at: '2026-05-01T00:00:00Z', picture: null } }, me);
    expect(slides.find(s => s.type === 'stayed')).toMatchObject({ host: 'Kai', minutes: 90 });
    expect(slides.some(s => s.type === 'hosted')).toBe(false);
  });

  it('puts a badge beside everyone who has one, and only them', () => {
    const who = (address: string, name: string) => ({ address, username: name, displayName: name, avatarImageUrl: null });
    const [kai, noor] = [who('0xK', 'Kai'), who('0xn', 'Noor')];
    const data = { ...empty, people: [{ ...kai, minutes: 9 }, { ...noor, minutes: 5 }], fan: { ...kai, likes: 1, comments: 0, tips: 0, lives: 0 }, friends: [{ ...noor, messages: 3 }] };
    expect(yearFaces(data)).toEqual(['0xk', '0xn']);
    const slides = yearSlides(data, me, { '0xk': 'crab.png' });
    expect(slides.find(s => s.type === 'people')).toMatchObject({ people: [{ name: 'Kai', badge: 'crab.png' }, { name: 'Noor', badge: undefined }] });
    expect(slides.find(s => s.type === 'fan')).toMatchObject({ badge: 'crab.png' });
  });

  it('names someone after what they did most', () => {
    expect(yearKind({ ...empty, posts: 60, lives: 5 })).toEqual({ kind: 'creator', value: 60 });
    expect(yearKind(empty).kind).toBe('explorer');
  });

  it('counts only shipped ideas as live', () => {
    const idea = (status: string) => ({ title: status, status, created_at: '2026-05-01', vote_count: 1 });
    expect(yearSlides({ ...empty, ideas: [idea('shipped'), idea('open')] }, me)[1]).toMatchObject({ posted: 2, live: 1, ideas: [{ title: 'shipped' }] });
  });
});

describe('yearWishes', () => {
  it('breaks a greeting where its halves are most even', () => {
    const t = ((_: string, o: { defaultValue: string }) => o.defaultValue) as unknown as Parameters<typeof yearWishes>[0];
    expect(yearWishes(t)).toEqual([['Merry', 'Christmas'], ['And A Happy', 'New Year']]);
    expect(yearWishes((() => 'Noel') as unknown as Parameters<typeof yearWishes>[0])[0]).toEqual(['Noel']);
  });
});

describe('badgeSpot', () => {
  it('stands after the name, or after the line when the name runs on', () => {
    expect(badgeSpot('Kai, this was your year', 'Kai')).toEqual(['Kai', ', this was your year']);
    expect(badgeSpot('See you in 2027, Kai', 'Kai')).toEqual(['See you in 2027, Kai', '']);
    expect(badgeSpot("in Kai's live", 'Kai')).toEqual(["in Kai's live", '']);
    expect(badgeSpot('Your best friends', 'Kai')).toBeNull();
  });
});

describe('badgeSteps', () => {
  it('only ever climbs', () => {
    const day = (balance: number, n: number) => ({ balance, snapshot_date: `2026-02-0${n}` });
    const steps = badgeSteps([day(0, 1), day(1e12, 2), day(1, 3), day(1e12, 4)], 1);
    expect(steps).toHaveLength(1);
    expect(steps[0].at).toBe('2026-02-02');
  });
});

describe('turning a page', () => {
  it('gives every character on both pages somewhere to go', () => {
    const cells = (n: number, x: number) => Array.from({ length: n }, (_, i): [number, number] => [x + (i % 20), Math.floor(i / 20)]);
    const [from, to] = [cells(300, 0), cells(900, 40)];
    const pairs = pairCells(from, to, [80, 60], 1);
    const seen = [new Set<string>(), new Set<string>()];
    for (let i = 0; i < pairs.length; i += 4) {
      seen[0].add(`${pairs[i]},${pairs[i + 1]}`);
      seen[1].add(`${pairs[i + 2]},${pairs[i + 3]}`);
    }
    expect([seen[0].size, seen[1].size]).toEqual([300, 900]);
  });

  it('comes in from past the edge when the old page had nothing marked', () => {
    const pairs = pairCells([], [[10, 5]], [80, 60], 1);
    expect([...pairs]).toEqual([90, 5, 10, 5]);
    expect(pairCells([], [], [80, 60], 1)).toHaveLength(0);
  });

  it('turns when pulled far enough or thrown, and springs back otherwise', () => {
    expect(pullOf(-140, 1, 400)).toBeCloseTo(0.5);
    expect(pullOf(140, 1, 400)).toBe(0);
    expect(turnsOver(0.4, 0)).toBe(true);
    expect(turnsOver(0.1, 1.5)).toBe(true);
    expect(turnsOver(0.1, 0)).toBe(false);
    expect(turnsOver(0.5, -1)).toBe(false);
  });
});

describe('photos on a shared picture', () => {
  const file = 'https://dehubcdn.ams3.cdn.digitaloceanspaces.com/avatars/0x1.jpg';

  it('asks for the original, then storage itself, when the small copy does not come', () => {
    expect(pictureSources(`${file}.w160.webp`)).toEqual([`${file}.w160.webp`, file, file.replace('.cdn.', '.')]);
  });

  it('asks twice for a picture that lives in one place', () => {
    expect(pictureSources('/badge.png')).toEqual(['/badge.png', '/badge.png']);
  });
});

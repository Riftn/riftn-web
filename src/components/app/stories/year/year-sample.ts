import type { StoryAuthor } from '@/lib/api/dehub/stories';
import type { YearSlide } from './year';

/** A made-up year for the state gallery. */
const photo = (id: string) => `/login-stack/${id}.jpg`;
export const SAMPLE_YEAR_AUTHOR: StoryAuthor = {
  address: '0x0000000000000000000000000000000000002026', username: 'mira', displayName: 'Mira', avatarImageUrl: `${window.location.origin}/login-stack/701717185720196994.jpg`,
};
export const SAMPLE_YEAR: YearSlide[] = [
  { type: 'cover', pictures: ['366621225937192975', '547609635960318917', '642255596907030140', '547609635962676610', '701717185720155462', '1102748658780737099', '707909635223322785', '701717185720196997', '2603712281303069', '1093248878319179369', '1094937728185883349', '283375001553506642'].map(photo) },
  { type: 'hours', total: 208, months: [6, 9, 12, 14, 11, 17, 22, 19, 16, 24, 38, 20] },
  { type: 'clock', peak: 22, share: 64, hours: [9, 6, 3, 1, 0, 0, 1, 3, 5, 4, 4, 5, 7, 6, 5, 6, 8, 10, 13, 17, 22, 27, 31, 18] },
  { type: 'people', people: [
    { name: 'Kai', avatar: photo('701717185720155462'), minutes: 2460 }, { name: 'Noor', avatar: photo('693413673891637586'), minutes: 1680 },
    { name: 'Teo', avatar: photo('320248223522487843'), minutes: 1140 }, { name: 'Suki', avatar: photo('617837642704542503'), minutes: 720 },
    { name: 'Ade', avatar: photo('1102748658780737099'), minutes: 540 }] },
  { type: 'night', picture: photo('547609635962676610'), host: 'Kai', title: 'Late drive', minutes: 192, at: '2026-11-14T22:00:00Z' },
  { type: 'post', picture: photo('642255596907030140'), text: 'Golden hour from the bridge', views: 18400, likes: 1312, comments: 204, reposts: 96 },
  { type: 'builds', posted: 9, live: 6, ideas: [{ title: 'Hold to preview a Short', at: '2026-03-10', live: true }, { title: 'Quieter chat on small lives', at: '2026-05-10', live: true }, { title: 'Pin a song to my profile', at: '2026-08-10', live: true }, { title: 'Bigger reply box', at: '2026-10-10', live: true }] },
  { type: 'badge', steps: [{ tier: 'Crab', at: '2026-01-12' }, { tier: 'Piranha', at: '2026-03-12' }, { tier: 'Octopus', at: '2026-07-12' }, { tier: 'Dolphin', at: '2026-11-12' }] },
  { type: 'games', played: 9, games: [{ name: 'Street Slayer', cover: '/arcade/street-slayer.webp', best: '84%' }] },
  { type: 'tips', sent: 12400, earned: 31800, people: 23, months: [300, 500, 400, 900, 700, 1200, 1500, 1100, 900, 1600, 2300, 1000] },
  { type: 'card', picture: photo('366621225937192975'), stats: [{ kind: 'hours', value: 208 }, { kind: 'lives', value: 47 }, { kind: 'ideas', value: 6 }], tier: 'Dolphin', invite: 'https://riftn.com/r/MIRA2026' },
];

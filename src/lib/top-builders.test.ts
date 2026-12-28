import { describe, it, expect } from 'vitest';
import { builderDays, rankBuilders, periodStart, type BuilderRequestRow, type BuilderCommentRow } from './top-builders';
import { ASSISTANT_ADDRESS } from './assistant';

describe('Build reply points', () => {
  const request = {
    id: 'own', author_wallet_address: '0xA', status: 'open', vote_count: 0,
    created_at: '2026-11-01', updated_at: '2026-11-01',
  };
  const exchange = (date: string) => [
    { feature_request_id: 'own', wallet_address: ASSISTANT_ADDRESS, created_at: date + 'T12:00:00Z' },
    { feature_request_id: 'own', wallet_address: '0xa', created_at: date + 'T12:01:00Z' },
  ];
  it('counts one response per assistant turn, up to 10 per build across months', () => {
    const days = Array.from({ length: 12 }, (_, i) => `2026-12-${String(i + 1).padStart(2, '0')}`);
    const rows = [
      ...exchange('2026-11-20'),
      exchange('2026-11-21')[1],
      ...days.flatMap(exchange),
      ...exchange('2027-01-02'),
    ].reverse();
    expect(rankBuilders([request], rows, 0, [])[0]).toMatchObject({ replies: 10, points: 50 });
    expect(rankBuilders([request], rows, Date.parse('2026-12-01'), [])[0]).toMatchObject({ replies: 9, points: 45 });
  });

  it('keeps build replies outside the comment ceiling', () => {
    const other = { ...request, id: 'other', author_wallet_address: '0xb' };
    const comments = Array.from({ length: 25 }, () => ({
      feature_request_id: 'other', wallet_address: '0xa', created_at: '2026-12-14',
    }));
    expect(rankBuilders([request, other], [...comments, ...exchange('2026-12-15')], 0, [])[0])
      .toMatchObject({ comments: 25, replies: 1, points: 45 });
  });
});

const profiles = [
  { address: '0xa', username: 'ann' },
  { address: '0xb', username: 'bob' },
  { address: '0xc', username: 'cat' },
];

const req = (id: string, wallet: string, status: string, votes: number, created: string, updated = created): BuilderRequestRow => ({
  id, author_wallet_address: wallet,
  status, vote_count: votes, created_at: created, updated_at: updated,
});

describe('a month of the board', () => {
  it('counts December votes on an older request without moving its November ship award', () => {
    const row = {
      id: 'old', author_wallet_address: '0xa', status: 'shipped',
      created_at: '2026-10-10', updated_at: '2026-12-03', shipped_at: '2026-11-02',
      vote_count: 7, period_votes: 2,
    };
    expect(rankBuilders([row], [], Date.parse('2026-12-01'), [])[0]).toMatchObject({
      shipped: 0, votes: 2, points: 2,
    });
    expect(rankBuilders([row], [], 0, [])[0]).toMatchObject({ shipped: 1, votes: 7, points: 17 });
  });
});

describe('rankBuilders', () => {
  it('scores ships, upvotes and comments on other people\'s requests', () => {
    const requests = [
      req('1', '0xa', 'shipped', 3, '2026-10-02T00:00:00Z'),
      req('2', '0xb', 'open', 1, '2026-10-03T00:00:00Z'),
    ];
    const comments: BuilderCommentRow[] = [
      { wallet_address: '0xB', feature_request_id: '1', created_at: '2026-10-04T00:00:00Z' },
      { wallet_address: '0xa', feature_request_id: '1', created_at: '2026-10-04T00:00:00Z' }, // own request: no points
    ];
    const [ann, bob] = rankBuilders(requests, comments, 0, profiles);
    expect(ann).toMatchObject({ username: 'ann', shipped: 1, votes: 3, comments: 0, points: 13 });
    expect(bob).toMatchObject({ username: 'bob', shipped: 0, votes: 1, comments: 1, points: 3 });
  });

  it('keeps scores and history on their wallets when two handles swap', () => {
    const createdAt = '2026-11-03T00:00:00Z';
    const requests = [
      {
        id: '1', author_wallet_address: '0xa', author_username: 'old', author_avatar: 'old-avatar',
        status: 'shipped', vote_count: 6, created_at: createdAt, updated_at: createdAt,
      },
      {
        id: '2', author_wallet_address: '0xb', author_username: 'new', author_avatar: null,
        status: 'open', vote_count: 3, created_at: createdAt, updated_at: createdAt,
      },
    ];
    const comments = [
      { wallet_address: '0xA', username: 'old', feature_request_id: '2', created_at: createdAt },
      { wallet_address: '0xa', username: 'new', feature_request_id: '1', created_at: createdAt },
    ];
    const profiles = [
      { address: '0xB', username: 'old', avatarImageUrl: 'other-avatar' },
      { address: '0xA', username: 'new', avatarImageUrl: 'current-avatar' },
    ];

    for (const since of [0, periodStart('month', new Date('2026-11-26T12:00:00'))]) {
      const [original, other] = rankBuilders(requests, comments, since, profiles);
      expect(original).toMatchObject({
        wallet: '0xa', username: 'new', avatar: 'current-avatar', shipped: 1, votes: 6, comments: 1, points: 18,
      });
      expect(other).toMatchObject({ wallet: '0xb', username: 'old', avatar: 'other-avatar', points: 3 });
    }
    expect(rankBuilders(requests, comments, 0, [profiles[0]])[0]).toMatchObject({
      wallet: '0xa', username: null, avatar: null, points: 18,
    });
  });

  it('leaves team accounts out and caps comment points', () => {
    const requests = [req('1', '0x9324840523a5d17dd12a2f11a9472e5a199c1937', 'shipped', 50, '2026-10-01T00:00:00Z')];
    const comments = Array.from({ length: 30 }, () => ({ wallet_address: '0xc', feature_request_id: '1', created_at: '2026-10-05T00:00:00Z' }));
    const out = rankBuilders(requests, comments, 0, profiles);
    expect(out.map((b) => b.username)).toEqual(['cat']);
    expect(out[0].commentPoints).toBe(40);
  });

  it('this month counts ships by ship day', () => {
    const since = periodStart('month', new Date('2026-11-15T12:00:00'));
    const requests = [req('1', '0xa', 'shipped', 0, '2026-09-01T00:00:00Z', '2026-11-03T00:00:00Z')];
    expect(rankBuilders(requests, [], since, profiles)[0].points).toBe(10);
    expect(rankBuilders(requests, [], periodStart('month', new Date('2026-12-15T12:00:00')), profiles)).toMatchObject([{ username: 'ann', points: 0 }]);
  });

  it('keeps everyone on the list even with 0 points this period', () => {
    const since = periodStart('month', new Date('2026-11-15T12:00:00'));
    const requests = [
      req('1', '0xa', 'open', 4, '2026-11-02T00:00:00Z'),
      req('2', '0xb', 'open', 9, '2026-08-01T00:00:00Z'),
    ];
    const comments: BuilderCommentRow[] = [
      { wallet_address: '0xc', feature_request_id: '1', created_at: '2026-07-01T00:00:00Z' },
    ];
    const out = rankBuilders(requests, comments, since, profiles);
    expect(out.map((b) => [b.username, b.points])).toEqual([['ann', 4], ['bob', 0], ['cat', 0]]);
  });
});

describe('builderDays', () => {
  const request = (id: string, wallet: string, day: string) => ({
    id, author_wallet_address: wallet, status: 'open', vote_count: 0, created_at: `${day}T10:00:00Z`, updated_at: day,
  });
  it('adds up to the requests, comments and replies the board counts', () => {
    const requests = [request('own', '0xA', '2026-12-01'), request('other', '0xB', '2026-12-02')];
    const comments = [
      { feature_request_id: 'other', wallet_address: '0xa', created_at: '2026-12-02T23:59:00Z' },
      { feature_request_id: 'own', wallet_address: '0xa', created_at: '2026-12-03T09:00:00Z' },
      { feature_request_id: 'own', wallet_address: ASSISTANT_ADDRESS, created_at: '2026-12-03T10:00:00Z' },
      { feature_request_id: 'own', wallet_address: '0xa', created_at: '2026-12-04T10:00:00Z' },
    ];
    const days = builderDays(requests, comments);
    expect(days.get('0xa')).toEqual({ '2026-12-01': 1, '2026-12-02': 1, '2026-12-04': 1 });
    expect(days.get('0xb')).toEqual({ '2026-12-02': 1 });
    expect(days.has(ASSISTANT_ADDRESS)).toBe(false);
  });
});

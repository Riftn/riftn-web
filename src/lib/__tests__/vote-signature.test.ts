import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { recoverMessageAddress } from 'viem';
import { privateKeyToAccount } from 'viem/accounts';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const signer = privateKeyToAccount(`0x${'11'.repeat(32)}`);
const provider = vi.hoisted(() => ({ isWeb3Auth: false }));
const signAsAccount = vi.hoisted(() => vi.fn());
vi.mock('@/lib/contracts/aa-utils', () => ({ getActiveProvider: vi.fn(async () => ({ provider: null, ...provider })) }));
vi.mock('@/lib/follow-graph', () => ({ signAsAccount }));

import { signVote } from '../vote-signature';
import { freshSignedAt, voteMessage, VOTE_SIGNATURE_WINDOW_MS } from '../../../supabase/functions/_shared/vote-message';

const read = (path: string) => readFileSync(resolve(__dirname, '..', '..', '..', path), 'utf8');
const vote = { board: 'governance' as const, proposalId: '0A2B5D7E-0000-4000-8000-000000000001', voteType: 1 as const, wallet: signer.address };

beforeEach(() => {
  signAsAccount.mockImplementation((message: string) => signer.signMessage({ message }));
});

describe('signed votes', () => {
  it('signs words the server can rebuild from the request', async () => {
    const { signature, signedAt } = await signVote(vote);
    const message = voteMessage({ ...vote, proposalId: vote.proposalId.toLowerCase(), wallet: signer.address.toLowerCase(), signedAt });
    expect(await recoverMessageAddress({ message, signature: signature as `0x${string}` })).toBe(signer.address);
    expect(freshSignedAt(signedAt)).toBe(signedAt);
  });

  it('says a different thing for every side, answer, board and proposal', () => {
    const signedAt = '2026-12-25T12:00:00.000Z';
    const said = [
      { ...vote, signedAt },
      { ...vote, voteType: -1 as const, signedAt },
      { ...vote, voteType: 0 as const, signedAt },
      { ...vote, optionIndex: 0, signedAt },
      { ...vote, optionIndex: 1, signedAt },
      { ...vote, board: 'dao' as const, signedAt },
      { ...vote, proposalId: vote.proposalId.replace('1', '2'), signedAt },
    ].map(voteMessage);
    expect(new Set(said).size).toBe(said.length);
  });

  it('refuses an old, future or malformed time', () => {
    const now = Date.parse('2026-12-25T12:00:00.000Z');
    const at = (ms: number) => new Date(now + ms).toISOString();
    expect(freshSignedAt(at(-60_000), now)).toBe(at(-60_000));
    expect(freshSignedAt(at(-VOTE_SIGNATURE_WINDOW_MS - 1), now)).toBeNull();
    expect(freshSignedAt(at(VOTE_SIGNATURE_WINDOW_MS + 1), now)).toBeNull();
    expect(freshSignedAt('25 Dec 2026 12:00', now)).toBeNull();
    expect(freshSignedAt(undefined, now)).toBeNull();
  });

  it('is checked before either board writes a vote', () => {
    const governance = read('supabase/functions/governance-vote/index.ts');
    const dao = read('supabase/functions/dao-proposals/index.ts');
    for (const [source, write] of [[governance, '.from("governance_votes")'], [dao, 'db.from("dao_proposal_votes")']] as const) {
      const check = source.indexOf('if (!proven.ok) return');
      expect(check).toBeGreaterThan(0);
      expect(source.indexOf(write)).toBeGreaterThan(check);
      expect(source).toContain('...proven.proof');
    }
  });
});

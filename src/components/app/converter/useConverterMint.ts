import { useCallback, useEffect, useRef, useState } from 'react';
import { getMintFee, getPostQuota } from '@/lib/api/dehub';
import { getNFTInfo } from '@/lib/api/dehub/feed';
import { getMintStorage, type EditionChoice } from '@/lib/api/dehub/content';
import { mintTakesCoins } from '@/lib/chains/own-gas';
import type { YoutubeImportStatusResponse } from '@/lib/api/dehub/youtube-import';
import { getDefaultChainId } from '@/lib/chains/default-chain';
import { isSmartWalletSession } from '@/lib/connection-source';
import { paysMintStorage } from '@/hooks/use-mint-storage';
import { useMintExistingPost } from '@/hooks/use-mint-existing-post';

/** Imports whose creator switched Mint on, by job id, on this device. */
const KEY = 'dehub:converter:mint';
/** Full or fractions and the royalty picked for those imports, by job id. */
const EDITIONS = 'dehub:converter:editions';

function read(): string[] {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || '[]');
    return Array.isArray(saved) ? saved.map(String) : [];
  } catch {
    return [];
  }
}

function write(ids: string[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(ids.slice(-200)));
  } catch {
    // No storage: the finished tile still has its own Mint link.
  }
}

export const wantsMint = (jobId: string | number) => read().includes(String(jobId));

function readEditions(): Record<string, EditionChoice> {
  try {
    const saved = JSON.parse(localStorage.getItem(EDITIONS) || '{}');
    return saved && typeof saved === 'object' && !Array.isArray(saved) ? saved : {};
  } catch {
    return {};
  }
}

export function markForMint(jobIds: (string | number)[], edition?: EditionChoice) {
  if (edition) {
    const waiting = new Set(read());
    const kept = Object.entries(readEditions()).filter(([id]) => waiting.has(id));
    try {
      localStorage.setItem(EDITIONS, JSON.stringify(Object.fromEntries([...kept, ...jobIds.map(id => [String(id), edition])])));
    } catch {
      // No storage: the mint sheet asks again.
    }
  }
  write([...new Set([...read(), ...jobIds.map(String)])]);
}

/** True for one caller only, so two open tabs never mint the same post. */
function takeMint(jobId: string): boolean {
  const ids = read();
  if (!ids.includes(jobId)) return false;
  write(ids.filter(id => id !== jobId));
  return true;
}

/** Every price has to be read and be zero. Anything unknown asks first. */
export async function isFreeMint(chainId: number, postType: string): Promise<boolean> {
  if (!isSmartWalletSession()) return false;
  const [fee, storage, quota] = await Promise.all([
    getMintFee(chainId),
    paysMintStorage(postType) ? getMintStorage(postType) : null,
    getPostQuota().catch(() => null),
  ]);
  if (!fee || fee.ownGas || mintTakesCoins(fee)) return false;
  if (paysMintStorage(postType) && (!storage || storage.chargeable)) return false;
  return !(quota && Number(quota.mintsPerDay) > 0 && quota.homeMintsRemaining === 0);
}

/** Posts minted from this page since it was opened, or being minted now. */
const mintedHere = new Set<string>();

/** Whether a finished import still has something to mint. */
export function canMint(job: YoutubeImportStatusResponse): boolean {
  const tokenId = job.result?.createdTokenId;
  return job.state === 'completed' && !!tokenId && (job.postStatus ?? 'signed') === 'signed'
    && !mintedHere.has(String(tokenId)) && !wantsMint(job.jobId);
}

export interface MintAsk { tokenId: string; postType: string; edition?: EditionChoice }

/**
 * Mints finished imports whose Mint switch was on, one at a time. A free mint
 * goes straight through; one that costs something waits in `ask` for the sheet.
 * `paused` holds it back while another dialog is open.
 */
export function useConverterMint(imports: YoutubeImportStatusResponse[], paused = false) {
  const { mint: mintPost, isMinting } = useMintExistingPost();
  const [ask, setAsk] = useState<MintAsk | null>(null);
  const [turn, setTurn] = useState(0);
  const busy = useRef(false);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; };
  }, []);

  const mint = useCallback(async (...args: Parameters<typeof mintPost>) => {
    const id = String(args[0]);
    mintedHere.add(id);
    const ok = await mintPost(...args);
    if (!ok) mintedHere.delete(id);
    if (alive.current) setTurn(n => n + 1);
    return ok;
  }, [mintPost]);

  useEffect(() => {
    if (paused || busy.current || ask || isMinting) return;
    const wanted = new Set(read());
    if (!wanted.size) return;
    const job = imports.find(j => wanted.has(String(j.jobId)) && j.state === 'completed' && j.result?.createdTokenId);
    if (!job) return;
    busy.current = true;
    const id = String(job.jobId);
    const tokenId = String(job.result!.createdTokenId);
    void (async () => {
      try {
        // Already on the profile before this import: not a new post to mint.
        if (job.result!.duplicate) {
          takeMint(id);
          return;
        }
        // The post itself says what it is; the mint price goes by that.
        const post = await getNFTInfo(tokenId).catch(() => null);
        const postType = post?.postType || job.mediaKind || 'video';
        const chainId = Number(getDefaultChainId());
        const edition = readEditions()[id];
        const free = await isFreeMint(chainId, postType).catch(() => false);
        // Left the page meanwhile: it is picked up on the next visit.
        if (!alive.current || !takeMint(id)) return;
        if (free) await mint(tokenId, chainId, chainId, edition);
        else setAsk({ tokenId, postType, edition });
      } finally {
        busy.current = false;
        if (alive.current) setTurn(n => n + 1);
      }
    })();
  }, [imports, paused, ask, isMinting, mint, turn]);

  const close = useCallback(() => setAsk(null), []);
  return { ask, close, mint, isMinting };
}

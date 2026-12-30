/**
 * The Tide Crown community Cup, for the game's frame.
 *
 * The game runs in a sandboxed frame with no account of its own, so it asks
 * this page to speak to Riftn for it:
 *
 *   { source: '<exitSource>', type: 'cup', id, op: 'status' | 'run' | 'enter' | 'give' | 'moves' | 'signin', ... }
 *     ->  { source: 'arcade-cup', id, ok: true, data }  or  { ..., ok: false, code, error }
 *
 * Only five fixed requests can be made this way and the frame never sees the
 * account's token. Entering is free. `give` adds Tokens to the Cup's pot, a
 * gift to the winners that buys nothing: because it spends Tokens, this page
 * asks the player to confirm the amount itself before sending it, so the
 * frame alone can never spend anything. Scores are worked out on the server
 * from the moves, never taken from the frame. API: riftn-backend
 * src/tide-cup.
 */
import { useEffect, type RefObject } from 'react';
import { apiCall, getAuthToken } from '@/lib/api/dehub';
import { askConfirm } from '@/lib/ask';
import { askSignIn } from '@/lib/ask-sign-in';

interface CupMessage {
  source?: string;
  type?: string;
  id?: unknown;
  op?: string;
  from?: unknown;
  moves?: unknown;
  tokens?: unknown;
  ref?: unknown;
}

const BASE = '/api/tide-cup';
// One batch of moves is small; anything bigger is not from the game.
const MAX_BATCH = 400;

async function answer(message: CupMessage): Promise<unknown> {
  switch (message.op) {
    case 'status':
      return apiCall(BASE);
    case 'run':
      return apiCall(`${BASE}/run`, { requiresAuth: true });
    case 'enter':
      return apiCall(`${BASE}/enter`, { method: 'POST', body: {}, requiresAuth: true });
    case 'give': {
      const tokens = Number(message.tokens);
      if (!Number.isInteger(tokens) || tokens < 1) throw Object.assign(new Error(), { errorCode: 'BAD_AMOUNT' });
      // Asked here, outside the frame, so only the player can spend their Tokens.
      const sure = await askConfirm(
        `Add ${tokens.toLocaleString('en-US')} Tokens to the Tide Crown Cup pot? This is a gift to the winners. It does not enter you, give extra runs or change any score.`,
        { action: 'Add Tokens' },
      );
      if (!sure) throw Object.assign(new Error(), { errorCode: 'CANCELLED' });
      return apiCall(`${BASE}/give`, { method: 'POST', body: { tokens, ref: String(message.ref ?? '') }, requiresAuth: true });
    }
    case 'moves': {
      const moves = Array.isArray(message.moves) ? message.moves.slice(0, MAX_BATCH) : [];
      return apiCall(`${BASE}/moves`, { method: 'POST', body: { from: Number(message.from) || 0, moves }, requiresAuth: true });
    }
    default:
      throw Object.assign(new Error(), { errorCode: 'UNKNOWN' });
  }
}

export function useTideCup(source: string | undefined, frame: RefObject<HTMLIFrameElement>): void {
  useEffect(() => {
    if (!source) return;
    const onMessage = (event: MessageEvent<CupMessage | null>) => {
      const message = event.data;
      const game = frame.current?.contentWindow;
      if (!game || event.source !== game || message?.source !== source || message.type !== 'cup') return;
      const id = message.id;
      if (typeof id !== 'number') return;
      const reply = (body: Record<string, unknown>) => game.postMessage({ source: 'arcade-cup', id, ...body }, '*');
      const signedOut = !getAuthToken();
      if (message.op === 'signin' || (signedOut && message.op !== 'status')) {
        askSignIn();
        reply({ ok: false, code: 'SIGN_IN' });
        return;
      }
      answer(message).then(
        (data) => reply({ ok: true, data }),
        (err: { message?: string; errorCode?: string } | null) => reply({
          ok: false,
          code: typeof err?.errorCode === 'string' ? err.errorCode : 'FAILED',
          error: typeof err?.message === 'string' ? err.message.slice(0, 200) : undefined,
        }),
      );
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [source, frame]);
}

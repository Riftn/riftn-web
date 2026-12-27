/** The connection dropped, as opposed to the server saying no. */
export class ConnectionLostError extends Error {
  override name = 'ConnectionLostError';
}

const WAITS_MS = [3_000, 8_000, 20_000];
/** The longest a wait holds on for a device with no signal at all. */
const OFFLINE_MS = 120_000;
const STEP_MS = 500;

/**
 * Sends again when the connection drops on the way, so a weak signal does not
 * end in "Upload failed". Only for sends that carry an idempotencyKey: the
 * first one may have arrived with only its answer lost.
 */
export async function sendAgainWhenLost<T>(send: () => Promise<T>): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await send();
    } catch (error) {
      if (!(error instanceof ConnectionLostError) || attempt >= WAITS_MS.length) throw error;
      for (let waited = 0; waited < WAITS_MS[attempt] || (!navigator.onLine && waited < OFFLINE_MS); waited += STEP_MS) {
        await new Promise((resolve) => setTimeout(resolve, STEP_MS));
      }
    }
  }
}

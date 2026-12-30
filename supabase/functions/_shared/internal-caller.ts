/** The Riftn API, known by the shared internal secret (constant-time compare). */
export function internalCaller(req: Request): boolean {
  const secret = Deno.env.get("INTERNAL_SERVICE_SECRET");
  const got = req.headers.get("x-internal-secret") ?? "";
  if (!secret || got.length !== secret.length) return false;
  let diff = 0;
  for (let i = 0; i < secret.length; i++) diff |= secret.charCodeAt(i) ^ got.charCodeAt(i);
  return diff === 0;
}

/**
 * A live's subtitles are made by the API, which hears the live itself and has
 * already checked who may read them. Only it may name a live.
 */
export const LIVE_ROOM = /^live:[0-9a-f]{24}$/i;

/**
 * Voice tools are free to use, and each run still costs Riftn money at the
 * provider. The hourly limits stop a runaway tab. This stops a script that
 * runs all day, and a row of fresh accounts on one connection.
 */
import { callerIp, checkRateLimit, jsonResponse, serviceClient } from './auth.ts';

const DAY_MS = 24 * 60 * 60 * 1000;
/** Homes, offices and phone networks share one address between people. */
const PER_CONNECTION = 3;

/**
 * Take `units` from today's allowance of `tool`. Null when there was enough
 * left, otherwise the answer to send back.
 */
export async function freeAllowanceSpent(
  req: Request,
  wallet: string,
  tool: string,
  perDay: number,
  units = 1,
): Promise<Response | null> {
  const db = serviceClient();
  const take = (bucket: string, limit: number) => checkRateLimit(db, bucket, `${tool}-day`, { limit, windowMs: DAY_MS });
  for (let unit = 0; unit < units; unit++) {
    const [mine, shared] = await Promise.all([
      take(wallet, perDay),
      take(`ip:${callerIp(req)}`, perDay * PER_CONNECTION),
    ]);
    if (!mine.allowed || !shared.allowed) {
      return jsonResponse({ error: 'Today\'s free runs of this tool are used up. Try again tomorrow.', code: 'DAILY_LIMIT' }, 429);
    }
  }
  return null;
}

/**
 * Raw network and runtime errors, recognised so nobody ever reads one.
 *
 * Browsers word a dropped request in their own English: Chrome "Failed to
 * fetch", Safari "Load failed", Firefox "NetworkError when attempting to fetch
 * resource.", React Native "Network request failed". Callers that put
 * `error.message` into a toast showed exactly that, often with the error's
 * name in front ("TypeError: Failed to fetch").
 */

const NETWORK_PATTERNS: RegExp[] = [
  /failed to fetch/i,
  /network ?request failed/i,
  /networkerror/i,
  /\bnetwork error\b/i,
  /(^|:\s*)load failed\.?$/i,
  /network connection was lost/i,
  /internet connection appears to be offline/i,
  /\bnet::err_/i,
  /\berr_(internet_disconnected|network_changed|connection_(refused|reset|closed|timed_out)|name_not_resolved)\b/i,
  /\bfetch failed\b/i,
  /\b(econnrefused|econnreset|etimedout|enotfound)\b/i,
  /socket hang up/i,
  /\btimeout of \d+ms exceeded\b/i,
  /failed to send a request to the edge function/i,
];

/** A JavaScript error name at the start of a message, or after a colon. */
const RAW_ERROR_NAME = /(^|:\s*)(TypeError|ReferenceError|SyntaxError|RangeError|EvalError|URIError|InternalError|DOMException|AbortError)\b/;

/** What the functions client says when the server answered with an error it did not read out. */
const RAW_FUNCTION_ERROR = /returned a non-2xx status code|relay error invoking the edge function/i;

/** Text that is a browser's or a runtime's network failure. */
export function isNetworkErrorText(text: string): boolean {
  return NETWORK_PATTERNS.some((re) => re.test(text));
}

/** An error (or anything thrown) that means the request never got an answer. */
export function isNetworkError(error: unknown): boolean {
  if (!error) return false;
  if (typeof error === 'string') return isNetworkErrorText(error);
  const e = error as { name?: unknown; message?: unknown; details?: unknown; isTimeout?: unknown };
  // Our own time limit ran out. Asked by flag: its words change with the language.
  if (e.isTimeout === true) return true;
  const parts = [e.message, e.details].filter((p): p is string => typeof p === 'string');
  if (e.name === 'TypeError' && parts.some((p) => /fetch|load failed|network/i.test(p))) return true;
  return parts.some(isNetworkErrorText);
}

/**
 * What a framework or gateway answers by itself when it is overloaded or down.
 * Only the stock phrase: a limit the API explains in its own words stays.
 */
const SERVER_BUSY =
  /^(?:\[?[a-z]*(?:exception|error)\s*:\s*)?(?:(?:error\s*)?(?:429|50[0234])\s*:?\s*)?(?:too many requests|internal server error|bad gateway|service (?:temporarily )?unavailable|gateway time-?out)[.!\]]*$|^\s*<(?:!doctype|html)\b/i;

/** A stock "too many requests" / 5xx answer that says nothing useful to a person. */
export function isServerBusyText(text: string): boolean {
  return SERVER_BUSY.test(text.trim());
}

/**
 * What kind of raw text this is, if any: a network failure, a server that is
 * overloaded or down, some other system error (a JavaScript error name,
 * "[object Object]"), or null for an ordinary message that can be shown as
 * written.
 */
export function rawErrorKind(text: string): 'network' | 'busy' | 'system' | null {
  if (isServerBusyText(text)) return 'busy';
  if (isNetworkErrorText(text)) return 'network';
  if (RAW_ERROR_NAME.test(text) || RAW_FUNCTION_ERROR.test(text) || /\[object \w+\]/.test(text) || /^(undefined|null)$/i.test(text.trim())) return 'system';
  return null;
}

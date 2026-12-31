/**
 * What a page prints in place when something failed.
 *
 * Toasts already swap a raw browser, runtime or gateway message for one plain,
 * translated line. A page or a drawer that printed `error.message` itself still
 * showed "Edge Function returned a non-2xx status code". Both go through here.
 */
import i18next from 'i18next';
import { rawErrorKind } from '@/lib/network-error';

/** A raw system message becomes one plain translated line; a reason written for people stays. */
export function friendlyErrorText(text: string, i18n: Pick<typeof i18next, 't'> = i18next): string {
  const kind = rawErrorKind(text);
  if (kind === 'network') return i18n.t('copy.481859b689b0', { defaultValue: 'Check your connection and try again.' });
  if (kind === 'busy') return i18n.t('errors.serverBusy', { defaultValue: 'Riftn is busy right now. Try again in a moment.' });
  if (kind === 'system') return i18n.t('common.somethingWentWrong', { defaultValue: 'Something went wrong' });
  return text;
}

/** The reason in plain words, or `fallback` when there is none. */
export function errorLine(error: unknown, fallback?: string): string {
  const message = typeof error === 'string' ? error : (error as { message?: unknown } | null | undefined)?.message;
  if (typeof message === 'string' && message.trim()) {
    if (fallback && rawErrorKind(message) === 'system') return fallback;
    return friendlyErrorText(message);
  }
  return fallback || i18next.t('common.somethingWentWrong', { defaultValue: 'Something went wrong' });
}

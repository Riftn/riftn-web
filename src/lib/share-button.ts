/**
 * The "Share to Riftn" button other websites add (riftn.com/share).
 *
 * The link is https://riftn.com/share?url=&text=&title=. It opens the same
 * picker as the phone's share menu (see lib/shared-in).
 */
export const SHARE_PAGE_URL = 'https://riftn.com/share';

/** The Riftn mark on a 48 grid, one decimal, to keep the copied code short. */
export const SHARE_MARK = 'M20.5 47.1C20.4 47.1 19.8 46.9 19.2 46.7C18 46.3 17.2 46 16.7 45.8C14.5 44.8 13 43.7 11.4 42.2C10.3 41 9.5 40 8.6 38.6C7.9 37.4 7.2 35.7 6.9 34.4C6.5 33.2 6.4 32.4 6.2 31.2C6.2 30.6 6.2 29.5 6.2 20.9L6.2 11.2L8 11.2C9.8 11.2 9.8 11.2 10.1 11.3C11.3 11.6 12.1 12.4 12.4 13.6L12.5 13.9L12.5 22.2C12.6 27.3 12.6 30.6 12.6 30.8C12.8 32.1 13.2 33.5 13.8 34.7C14.1 35.3 14.3 35.7 14.8 36.3C15.9 37.8 17.1 38.9 18.9 39.8C19.3 40 19.5 40.1 19.8 40.4C20.2 40.8 20.6 41.3 20.8 41.9C20.9 42.3 20.9 42.5 20.9 44.9L20.9 47.2L20.8 47.2C20.8 47.2 20.6 47.2 20.5 47.1ZM27.2 47.2C27.1 47.2 27.1 46.1 27.1 44.9C27.1 42.8 27.1 42.5 27.2 42.2C27.4 41.5 27.7 40.9 28.2 40.5C28.5 40.2 28.7 40 29.2 39.7C31.2 38.7 32.6 37.4 33.7 35.6C34.7 34.1 35.2 32.6 35.4 30.7C35.5 30.1 35.5 29.7 35.5 22.1C35.5 14.4 35.5 14.1 35.6 13.8C35.7 13.4 35.8 13.2 35.9 12.9C36.4 12.1 37.1 11.5 38.1 11.2C38.4 11.2 38.5 11.1 40.1 11.1C41.4 11.1 41.8 11.2 41.8 11.2C41.9 11.3 41.9 29.3 41.9 30.4C41.7 32.5 41.3 34.4 40.5 36.3C40.1 37.4 39.1 39.2 38.3 40.2C37.6 41.1 37.4 41.4 36.6 42.2C35.3 43.5 33.9 44.5 32.4 45.3C32.2 45.4 31.9 45.5 31.9 45.5C31.2 45.9 30.6 46.1 28.7 46.7C27.3 47.2 27.2 47.2 27.2 47.2ZM21.1 24.3C21.1 24.3 21.1 21.5 21.1 13.6L21.1 2.8L21.2 2.5C21.5 1.7 22.1 1.1 23.1 0.8C23.5 0.6 23.8 0.6 25.7 0.6C27.1 0.6 27.5 0.6 27.6 0.6C27.6 0.7 27.6 3.1 27.6 11.2C27.6 22.3 27.6 22.1 27.4 22.6C27.2 23.3 26.5 23.9 25.6 24.2C25 24.4 25 24.4 23 24.4C21.5 24.4 21.1 24.4 21.1 24.3Z';

export type ShareButtonLook = 'dark' | 'light';
export const SHARE_BUTTON_LOOKS: Record<ShareButtonLook, { background: string; color: string; border: string }> = {
  dark: { background: '#0b0b0b', color: '#fff', border: '1px solid #3a3a40' },
  light: { background: '#fff', color: '#0b0b0b', border: '1px solid #c9c9cf' },
};

const escapeHtml = (value: string) =>
  value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function shareLink({ url = '', text = '', title = '' }: { url?: string; text?: string; title?: string }): string {
  const params = new URLSearchParams();
  if (url.trim()) params.set('url', url.trim());
  if (text.trim()) params.set('text', text.trim());
  if (title.trim()) params.set('title', title.trim());
  const query = params.toString();
  return query ? `${SHARE_PAGE_URL}?${query}` : SHARE_PAGE_URL;
}

/** Self-contained HTML. Without a fixed page, the button shares whichever page it sits on. */
export function shareButtonCode({ url = '', text = '', label, look }: { url?: string; text?: string; label: string; look: ShareButtonLook }): string {
  const colours = SHARE_BUTTON_LOOKS[look];
  const message = text.trim() ? `+'&${new URLSearchParams({ text: text.trim() })}'` : '';
  const thisPage = url.trim()
    ? ''
    : ` onclick="this.href='${SHARE_PAGE_URL}?url='+encodeURIComponent(location.href)+'&amp;title='+encodeURIComponent(document.title)${escapeHtml(message)}"`;
  const style = `display:inline-flex;align-items:center;gap:8px;box-sizing:border-box;height:42px;padding:0 14px;border-radius:10px;border:${colours.border};background:${colours.background};color:${colours.color};font:600 14px/1 system-ui,sans-serif;text-decoration:none`;
  return `<a href="${escapeHtml(shareLink({ url, text }))}" target="_blank" rel="noopener"${thisPage} style="${style}"><svg width="18" height="18" viewBox="0 0 48 48" fill="currentColor" aria-hidden="true"><path d="${SHARE_MARK}"/></svg>${escapeHtml(label)}</a>`;
}

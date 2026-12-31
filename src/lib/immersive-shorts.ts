// Shorts owns its URL. A hidden Home instance cannot restore a tab over it.
export function immersiveShortsEntry(theme: string, pathname: string, search: string) {
  if (theme !== 'immersive') return null;
  const path = pathname.replace(/\/+$/, '') || '/';
  const id = new URLSearchParams(search).get('short') || undefined;
  if (path === '/shorts' || (id && (path === '/app' || path === '/'))) return { id };
  return null;
}

export function initialSlide(ids: string[], requested?: string) {
  return requested ? ids.indexOf(requested) : ids.length ? 0 : -1;
}

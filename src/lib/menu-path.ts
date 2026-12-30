// Cloudflare redirects /app/explore to /explore on a full page load.
// Client navigation and saved menu rows still use /app/explore. Match the
// row without rewriting the URL, search parameters or browser history.
export function menuPath(pathname: string): string {
  return pathname === '/explore' || pathname === '/explore/' || pathname === '/app/explore/'
    ? '/app/explore'
    : pathname;
}

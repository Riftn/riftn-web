/** Post detail only. Info, reactions and other subpages have their own layouts. */
export function isPostPagePath(pathname: string): boolean {
  return /^\/(?:(?:app\/)?(?:post|video|newpost)\/[^/]+|posts\/[^/]+(?:\/b(?:\/[^/]+)?)?)\/*$/i.test(pathname);
}

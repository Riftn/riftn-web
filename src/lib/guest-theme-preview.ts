import { isReservedUsername } from './reserved-usernames';

/** A link can preview a layout for the current guest visit only. */
export function guestThemePreview(path: string, search: string, signedIn: boolean, loading: boolean) {
  if (signedIn || loading || !search.includes('previewTheme=')) return undefined;
  const choice = new URLSearchParams(search).get('previewTheme');
  if (choice === 'immersive') return 'immersive' as const;
  const handle = /^\/([\w.-]+)\/?$/.exec(path)?.[1];
  if (choice === 'scroller' && handle && !isReservedUsername(handle)) return 'scroller' as const;
  return undefined;
}

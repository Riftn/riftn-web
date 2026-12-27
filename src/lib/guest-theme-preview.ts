import { isReservedUsername } from './reserved-usernames';

/** Check before startup can write the default or clear a signed-out override.
 * An existing Winter default might be deliberate. Leave it alone as well. */
export function freshThemeVisit(read: (key: string) => string | null): boolean {
  try {
    return ['dehub.theme', 'dehub.defaultTheme', 'dehub.prefs.lastWallet', 'dehub.winterNotice']
      .every(key => read(key) === null);
  } catch {
    return false;
  }
}

/** A link can preview a layout for the current guest visit only. */
export function guestThemePreview(path: string, search: string, signedIn: boolean, loading: boolean) {
  if (signedIn || loading || !search.includes('previewTheme=')) return undefined;
  const choice = new URLSearchParams(search).get('previewTheme');
  if (choice === 'immersive') return 'immersive' as const;
  const handle = /^\/([\w.-]+)\/?$/.exec(path)?.[1];
  if (choice === 'scroller' && handle && !isReservedUsername(handle)) return 'scroller' as const;
  return undefined;
}

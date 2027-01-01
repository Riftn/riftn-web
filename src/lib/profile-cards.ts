/**
 * Which stream cards sit on your own profile (Requests c131a094). The streamer
 * level card is kept in the public `customs` blob under `streamerLevelVisibility`
 * (`hidden`, absent = shown), the same key and values as the app's
 * libs/profile-cards. The pet card uses the pet's own `showOnProfile` switch.
 */
export const STREAMER_LEVEL_VISIBILITY_KEY = 'streamerLevelVisibility';

export function streamerLevelShown(customs: Record<string, unknown> | null | undefined): boolean {
  return customs?.[STREAMER_LEVEL_VISIBILITY_KEY] !== 'hidden';
}

/** The writer's books on their profile. Public `customs`, same key on web and the app; absent = shown. */
export const BOOKS_ROW_VISIBILITY_KEY = 'booksRowVisibility';

export function booksRowShown(customs: unknown): boolean {
  return (customs as Record<string, unknown> | null | undefined)?.[BOOKS_ROW_VISIBILITY_KEY] !== 'hidden';
}

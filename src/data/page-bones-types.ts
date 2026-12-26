/** The page shapes' types, on their own so the build (vite.config.ts) can read them without the app's code. */
export type BonesSize = 'phone' | 'tablet' | 'desktop' | 'wide';
export type BonesLook = BonesSize | `scene-${BonesSize}` | `immersive-${BonesSize}`;
/** [measured width, height, has phone pill, "x,y,w,h,radius,kind;…"] with x and w in tenths of a percent. */
export type BonesEntry = [number, number, number, string];
export type PageShapes = Record<string, BonesEntry>;
/** Words that take the place of a grey bar, by the bar's number: [text, CSS `font` without the family, where it starts (`24px` or `center`), its top in px, CSS `letter-spacing`]. */
export type BonesWords = Record<number, [string, string, string, number, string?]>;

/** The page shapes' types, on their own so the build (vite.config.ts) can read them without the app's code. */
export type BonesSize = 'phone' | 'tablet' | 'desktop' | 'wide';
export type BonesLook = BonesSize | `scene-${BonesSize}` | `immersive-${BonesSize}`;
/** [measured width, height, has phone pill, "x,y,w,h,radius,kind;…"] with x and w in tenths of a percent. */
export type BonesEntry = [number, number, number, string];
export type PageShapes = Record<string, BonesEntry>;
/** Words that take the place of a grey bar, by the bar's number: [text, CSS `font` without the family, where it starts (`24px` or `center`), its top in px, more CSS]. Null for a bar that stood for a further line of them. */
export type BonesWords = Record<number, [string, string, string, number, string?] | null>;
/** The page's first picture, in place of the grey one: [address, the bar's number, CSS]. */
export type BonesPicture = [string, number, string];

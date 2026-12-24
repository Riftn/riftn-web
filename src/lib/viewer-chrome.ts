/** Shared glass material for controls drawn over video. */
export const VIEWER_CONTROL = 'viewer-control w-10 h-10 rounded-xl border border-white/[0.32] bg-[rgba(40,40,42,0.64)] bg-gradient-to-b from-white/10 to-white/[0.02] backdrop-blur-sm flex items-center justify-center text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]';

/** A bare round control for the phone Shorts player row (no box, no border). */
export const PHONE_VIEWER_CONTROL = 'flex size-11 max-[350px]:w-10 shrink-0 items-center justify-center rounded-full text-white active:bg-white/15 focus-visible:ring-2 focus-visible:ring-white';

/** The same glass as a labelled button, for an action on a still slide. */
export const VIEWER_PILL = 'viewer-control h-10 px-4 rounded-xl border border-white/[0.32] bg-[rgba(40,40,42,0.64)] bg-gradient-to-b from-white/10 to-white/[0.02] backdrop-blur-sm inline-flex items-center justify-center gap-2 text-sm font-semibold text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]';

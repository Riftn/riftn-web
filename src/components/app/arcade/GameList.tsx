import type { ReactNode } from 'react';

/** Page section on an Arcade page: the house box, a plain row group on Legacy. */
export const arcadePane = { 'data-page-bento': '', 'data-kit-section': '' } as const;
/** One game in a list: the whole row opens it. */
export const gameRow = 'flex w-full items-center gap-3 py-3 text-left';

/** A named list of games in one box. */
export function GameList({ title, children }: { title: ReactNode; children: ReactNode }) {
  return (
    <section {...arcadePane} className="rounded-xl bg-zinc-900 px-4 pb-1 pt-4">
      <h2 className="text-sm font-semibold text-white">{title}</h2>
      <div className="divide-y divide-white/[0.06]">{children}</div>
    </section>
  );
}

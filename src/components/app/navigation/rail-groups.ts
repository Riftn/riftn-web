/**
 * The open desktop rail's sections: the everyday pages on top, then the same
 * groups as the phone menu (menu-groups.ts), each under its name. A page moved
 * to another group on the phone is in that group here too, and the other way.
 */
import type { NavItem } from '@/types/app.types';
import type { MenuGroupMoveTarget, MenuGroupMoves } from '@/lib/menu-group-moves';
import { desktopMenuGroupOf } from './menu-groups';

export type RailSection = 'top' | MenuGroupMoveTarget;

/** Above the groups, with no name over them. */
const RAIL_TOP: ReadonlySet<string> = new Set(['Home', 'Profile', 'Explore', 'Notifications', 'Messages']);

export function railSectionOf(item: NavItem, id: string, moves: MenuGroupMoves, savedTop: readonly string[]): RailSection {
  if (item.path === '/app') return 'top';
  if (savedTop.includes(id) || (RAIL_TOP.has(item.label) && !savedTop.includes(`!${id}`))) return 'top';
  return moves[id] ?? (desktopMenuGroupOf(item) as MenuGroupMoveTarget | null) ?? 'riftn';
}

/** Rows in section order, each section keeping the order it came in. */
export function sortBySection<T>(rows: readonly T[], sectionOf: (row: T) => RailSection, sections: readonly RailSection[]): T[] {
  return sections.flatMap((section) => rows.filter((row) => sectionOf(row) === section));
}

/**
 * Arcade used to sit in Discover, so an order dragged before it joined Main
 * still has it among other groups' rows, which would drop it to the end of
 * Main. Put it above Communities until the person places it in Main themselves.
 */
export function settleArcade<T>(rows: T[], isArcade: (row: T) => boolean, isCommunities: (row: T) => boolean, sectionOf: (row: T) => RailSection): T[] {
  const at = rows.findIndex(isArcade);
  if (at < 0 || sectionOf(rows[at]) !== 'main') return rows;
  const placed = [rows[at - 1], rows[at + 1]].some((row) => row !== undefined && ['top', 'main'].includes(sectionOf(row)));
  if (placed) return rows;
  const rest = rows.filter((_, i) => i !== at);
  const target = rest.findIndex(isCommunities);
  return target < 0 ? rows : [...rest.slice(0, target), rows[at], ...rest.slice(target)];
}

/**
 * The section a dragged row is over: the one of the row it last passed, so
 * moving it to the first or last place of its own group keeps it there.
 */
export function draggedSection(
  id: string,
  before: readonly string[],
  now: readonly string[],
  sectionOf: (id: string) => RailSection,
): RailSection {
  const from = before.indexOf(id);
  const to = now.indexOf(id);
  if (from < 0 || to < 0 || from === to) return sectionOf(id);
  const passed = to > from ? now[to - 1] : now[to + 1];
  return passed ? sectionOf(passed) : sectionOf(id);
}

/** The saved top list once a row went in or out of the top block. */
export function withTop(savedTop: readonly string[], item: NavItem, id: string, inTop: boolean): string[] {
  const rest = savedTop.filter((saved) => saved !== id && saved !== `!${id}`);
  if (RAIL_TOP.has(item.label) === inTop) return rest;
  return [...rest, inTop ? id : `!${id}`];
}

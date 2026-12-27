import { AD_CPM_USD } from './povr';

/** A campaign budget typed on /advertise: whole dollars, $1 to $9,999. */
export function budgetUsd(value: string | null) {
  return value && /^[1-9]\d{0,3}$/.test(value) ? Number(value) : null;
}

/** How many views a budget buys. */
export const viewsFor = (usd: number) => Math.floor((usd * 1000) / AD_CPM_USD);

/** A whole budget spread over up to 10 days, never under $1 a day. */
export function spreadBudget(budget: number) {
  const days = Math.min(10, budget);
  return { days, daily: budget / days };
}

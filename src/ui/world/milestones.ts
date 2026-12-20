import { MILESTONES } from '../../game/config';

/** How many owned-count milestones (25, 50, 100, ...) a count has passed. */
export function milestonesReached(n: number): number {
  let k = 0;
  for (const m of MILESTONES) if (n >= m) k++;
  return k;
}

// Small UI-only signals for feedback that the engine's events do not carry.

type Spend = { amount: number; currency: 'notes' | 'gems' };
const spendFns = new Set<(s: Spend) => void>();

/** Something was bought: the cost floats off the number it came from. */
export function spent(amount: number, currency: Spend['currency'] = 'notes'): void {
  if (!(amount > 0)) return;
  for (const f of spendFns) f({ amount, currency });
}

export function onSpent(fn: (s: Spend) => void): () => void {
  spendFns.add(fn);
  return () => spendFns.delete(fn);
}

/** Quiet time for the plate: pops and prompts hold still until this time (performance.now ms). */
export const spotlight = { until: 0 };

export function holdSpotlight(ms: number): void {
  spotlight.until = Math.max(spotlight.until, performance.now() + ms);
}

export function inSpotlight(): boolean {
  return performance.now() < spotlight.until;
}

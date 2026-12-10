// A confirm sheet starts its ceremony before the action (so the bridges stand back first), then
// commits the action. What the action actually granted is written back into the ceremony's data
// here, so the ceremony shows and announces the real gain, not an estimate.

import { game } from '../game.svelte';

export function settleCeremony(patch: Record<string, unknown>): void {
  const c = game.ui.ceremony;
  if (!c) return;
  c.data = { ...(c.data ?? {}), ...patch };
}

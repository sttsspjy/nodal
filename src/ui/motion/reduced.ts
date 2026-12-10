// The effective reduced-motion flag, readable without importing Svelte state.
// The shell keeps it in step with game.ui.reducedMotion (system preference or the setting).

let reduced = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

export function isReduced(): boolean {
  return reduced;
}

export function setReduced(on: boolean): void {
  reduced = on;
}

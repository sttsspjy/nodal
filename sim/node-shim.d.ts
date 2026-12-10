// Minimal Node typings for the simulator (no @types/node in this project).
declare module 'node:fs' {
  export function writeFileSync(path: string, data: string, encoding?: string): void;
  export function mkdirSync(path: string, opts?: { recursive?: boolean }): void;
}
declare const process: {
  argv: string[];
  exitCode?: number;
  hrtime: { bigint(): bigint };
};

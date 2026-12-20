import { describe, it, expect } from 'vitest';
import { newGame } from '../../game/state';
import { pack, cellAt, roomBounds, viewBounds, viewFor, skyDiscRadius, AREAS, WORKSHOP } from './layout';

describe('world layout', () => {
  it('packs every object inside its area, shrinking them when it is full', () => {
    const area = AREAS.harp;
    for (const n of [1, 10, 88, 200, 1600]) {
      const p = pack(area, 11, 31, n);
      expect(p.s).toBeLessThanOrEqual(1);
      const out: [number, number] = [0, 0];
      for (const i of [0, n - 1]) {
        cellAt(p, area, i, out);
        expect(out[0]).toBeGreaterThanOrEqual(area.x0 - 1e-6);
        expect(out[0]).toBeLessThanOrEqual(area.x1 + 1e-6);
        expect(out[1]).toBeGreaterThanOrEqual(area.y0 - 1e-6);
        expect(out[1]).toBeLessThanOrEqual(area.y1 + 1e-6);
      }
    }
    expect(pack(area, 11, 31, 10).s).toBe(1);
    expect(pack(area, 11, 31, 400).s).toBeLessThan(1);
  });

  it('pulls the camera back as each workshop instrument is revealed', () => {
    const s = newGame(1);
    let last = roomBounds(s);
    let width = last.x1 - last.x0;
    for (const id of WORKSHOP.slice(1)) {
      s.voices[id].revealed = true;
      const b = roomBounds(s);
      const w = Math.max(b.x1 - b.x0, (b.y1 - b.y0) * 1.6);
      expect(w).toBeGreaterThanOrEqual(Math.max(width, (last.y1 - last.y0) * 1.6) - 1e-6);
      width = b.x1 - b.x0;
      last = b;
    }
    // Forks past the bench open the wall rack: wider again.
    s.voices.fork.owned = 200;
    expect(roomBounds(s).x0).toBeLessThan(last.x0);
  });

  it('picks the place for each stage and widens the galaxy with depth', () => {
    const s = newGame(1);
    expect(viewFor(s)).toBe('room');
    s.movement = 2;
    expect(viewFor(s)).toBe('earth');
    s.movement = 3;
    expect(viewFor(s)).toBe('sky');
    const shallow = viewBounds(s);
    s.depth = 40;
    const deep = viewBounds(s);
    expect(deep.x1 - deep.x0).toBeGreaterThan(shallow.x1 - shallow.x0);
    expect(skyDiscRadius({ depth: 57, maxDepth: 57 })).toBeGreaterThan(skyDiscRadius({ depth: 0, maxDepth: 0 }));
  });
});

import { describe, expect, it } from 'vitest';
import { roads } from '../web/src/engine/lanes.ts';

/** Two road ribbons as the bake writes them: left/right vertex pairs, int16 metres*16, along*4. */
function tile(ribbons: { x: number; along0: number; n: number; mat?: number }[]) {
  const p: number[] = [], a: number[] = [];
  for (const r of ribbons) for (let i = 0; i < r.n; i++) {
    const z = i * 20, al = (r.along0 + i * 20) * 4;
    p.push((r.x - 5) * 16, 0, z * 16, al, (r.x + 5) * 16, 0, z * 16, al);
    a.push(r.mat ?? 31, 0, 40, 2, r.mat ?? 31, 255, 40, 2);
  }
  return [Int16Array.from(p), Uint8Array.from(a)] as const;
}

describe('road centrelines from ground ribbons', () => {
  it('splits ribbons, keeps lengths, offsets by the tile centre', () => {
    const [p, a] = tile([{ x: 0, along0: 0, n: 4 }, { x: 15, along0: 500, n: 3 }]);
    const r = roads(p, a, 1000, -2000, 1);
    expect(r.map((q) => q.len)).toEqual([60, 40]);
    expect(r[0].p[0]).toBe(1000); expect(r[1].p[0]).toBe(1015); expect(r[0].p[2]).toBe(-2000);
    expect(r[0].hw).toBe(5); expect(r[0].info).toBe(2); expect([r[0].p[3], r[0].p[4]]).toEqual([1, 0]);
  });
  it('ignores ribbons that are not drivable roads', () => {
    const [p, a] = tile([{ x: 0, along0: 0, n: 4, mat: 33 }]);
    expect(roads(p, a, 0, 0, 1)).toEqual([]);
  });
});

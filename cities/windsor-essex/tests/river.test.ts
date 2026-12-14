import { describe, expect, it } from 'vitest';
import { change, levels } from '../adapters/water/river.ts';

describe('river level', () => {
  it('reads NOAA rows and drops bad ones', () => {
    const r = levels({ data: [{ t: '2026-12-14 00:00', v: '0.649' }, { t: '2026-12-14 00:06', v: '' }, { t: '2026-12-14 01:00', v: '0.709' }] });
    expect(r).toEqual([{ t: Date.parse('2026-12-14T00:00:00Z'), v: 0.649 }, { t: Date.parse('2026-12-14T01:00:00Z'), v: 0.709 }]);
    expect(change(r)).toBeCloseTo(0.06, 3);
  });
  it('calls a short record steady', () => { expect(change([{ t: 0, v: 1 }, { t: 6 * 60e3, v: 1.1 }])).toBe(0); });
});

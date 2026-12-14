import { describe, expect, it } from 'vitest';
import { nextAtWindsor, number, type Train } from '../adapters/transit/via.ts';

const stop = (code: string, at: string, diffMin = 0) => ({ code, station: code, estimated: at, arrival: { estimated: at }, departure: { estimated: at }, diffMin });
const now = Date.parse('2026-12-13T20:00:00-05:00');

describe('VIA Rail', () => {
  it('reads train numbers', () => { expect(number('75')).toBe('75'); expect(number('1 (12-13)')).toBe('1'); });
  it('finds the next trains at Windsor each way', () => {
    const all: Record<string, Train> = {
      78: { from: 'WINDSOR', to: 'TORONTO', departed: true, times: [stop('WDON', '2026-12-13T17:40:00-05:00')] },
      80: { from: 'WINDSOR', to: 'TORONTO', departed: false, times: [stop('WDON', '2026-12-13T21:10:00-05:00')] },
      75: { from: 'TORONTO', to: 'WINDSOR', departed: true, times: [stop('TRTO', '2026-12-13T17:36:00-05:00'), stop('WDON', '2026-12-13T21:52:00-05:00', 12)] },
      79: { from: 'TORONTO', to: 'WINDSOR', departed: true, arrived: true, times: [stop('WDON', '2026-12-13T21:00:00-05:00')] },
    };
    expect(nextAtWindsor(all, now, true).map((x) => x[0])).toEqual(['80']);
    expect(nextAtWindsor(all, now, false).map((x) => x[0])).toEqual(['75']);
  });
});

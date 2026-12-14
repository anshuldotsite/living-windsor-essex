import { describe, expect, it } from 'vitest';
import { minutes, parse } from '../adapters/roads/border.ts';

describe('border waits', () => {
  it('reads the wait in minutes', () => {
    expect(minutes('No Delay')).toBe(0);
    expect(minutes('15 minutes')).toBe(15);
    expect(minutes('1 hour 5 minutes')).toBe(65);
    expect(minutes('Not Applicable')).toBeUndefined();
    expect(minutes('Closed')).toBeUndefined();
  });
  it('keeps only the Windsor crossings', () => {
    const csv = '﻿Customs Office;; Location;; Last updated;; Commercial Flow - Canada bound;; Commercial Flow - U.S. bound;; Travellers Flow - Canada bound;; Travellers Flow - U.S. bound;;\n' +
      'St. Stephen;; St. Stephen, NB/Calais, ME;; 2026-12-13 20:51 AST;; Not Applicable;; --;; No Delay;; --;; \n' +
      'Ambassador Bridge;; Windsor, ON/Detroit, MI;; 2026-12-13 19:15 EST;; 20 minutes;; --;; No Delay;; --;; \n';
    const r = parse(csv);
    expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({ office: 'Ambassador Bridge', commercial: '20 minutes', travellers: 'No Delay', at: Date.parse('2026-12-13T19:15:00-05:00') });
  });
});

import { defineAdapter, localTime } from '../../../../server/src/core/adapter.ts';
import { readings } from '../../../../server/src/adapters/env/_readings.ts';

/**
 * Waits to enter Canada at the three Windsor crossings, from the CBSA's published table. CBSA only gives the
 * Canada-bound side; the U.S.-bound column is always "--".
 */
const URL = 'https://www.cbsa-asfc.gc.ca/bwt-taf/bwt-eng.csv';
// the Canadian inspection plaza of each crossing, from OpenStreetMap (barrier=border_control)
const CROSSINGS: Record<string, { label: string; lat: number; lon: number }> = {
  'Windsor and Detroit Tunnel': { label: 'Detroit–Windsor Tunnel', lat: 42.3156, lon: -83.0362 },
  'Ambassador Bridge': { label: 'Ambassador Bridge', lat: 42.3013, lon: -83.0659 },
  'Gordie Howe International Bridge': { label: 'Gordie Howe Bridge', lat: 42.2755, lon: -83.0898 },
};

/** Minutes of wait, 0 for no delay, undefined when there is no number (closed, not applicable, "--"). */
export function minutes(s: string): number | undefined {
  const t = s.trim().toLowerCase();
  if (t === 'no delay') return 0;
  const h = /(\d+)\s*h/.exec(t), m = /(\d+)\s*min/.exec(t);
  return h || m ? (h ? +h[1] * 60 : 0) + (m ? +m[1] : 0) : undefined;
}

export interface Row { office: string; at?: number; commercial: string; travellers: string }
export function parse(csv: string): Row[] {
  return csv.replace(/^﻿/, '').split(/\r?\n/).slice(1).map((l) => l.split(';;').map((c) => c.trim()))
    .filter((c) => c.length >= 6 && CROSSINGS[c[0]])
    .map((c) => ({ office: c[0], at: localTime(c[2].replace(/\s+[A-Z]{3}$/, '')), commercial: c[3], travellers: c[5] }));
}

export default defineAdapter({
  id: 'border-cbsa',
  intervalMs: 5 * 60e3,
  staleAfterMs: 90 * 60e3,
  async poll(ctx) {
    const rows = parse(await ctx.text(URL));
    if (!rows.length) throw new Error('no Windsor crossings in the CBSA table');
    ctx.setEntities(rows.map((r) => {
      const c = CROSSINGS[r.office], car = minutes(r.travellers), truck = minutes(r.commercial);
      return {
        id: `border-cbsa:${r.office}`, kind: 'sign', source: 'border-cbsa', basis: 'observed', label: `${c.label}, into Canada`, lat: c.lat, lon: c.lon, t: r.at ?? Date.now(),
        props: { readings: readings([['Cars', car, 'min'], ['Trucks', truck, 'min']]), status: car === 0 ? 'No delay' : car != null ? `${car} min for cars` : r.travellers, url: 'https://www.cbsa-asfc.gc.ca/bwt-taf/menu-eng.html' },
      };
    }));
  },
});

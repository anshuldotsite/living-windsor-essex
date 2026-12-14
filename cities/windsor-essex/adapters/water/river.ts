import { defineAdapter } from '../../../../server/src/core/adapter.ts';
import { readings } from '../../../../server/src/adapters/env/_readings.ts';

/**
 * The Detroit River level at NOAA's Fort Wayne gauge (station 9044036), on the Detroit bank across from Sandwich.
 * Shown as a gauge only: the Great Lakes have no tide, so it does not set the scene's water like a sea city's `tide`.
 * Heights are above Low Water Datum, the charting level here.
 */
const STATION = 9044036, AT = { lat: 42.2989, lon: -83.0926 };
const URL = `https://api.tidesandcurrents.noaa.gov/api/prod/datagetter?product=water_level&station=${STATION}&range=3&datum=LWD&units=metric&time_zone=gmt&format=json&application=open-data-client`;

export interface Level { t: number; v: number }
export function levels(d: { data?: { t: string; v: string }[] }): Level[] {
  return (d.data ?? []).map((r) => ({ t: Date.parse(r.t.replace(' ', 'T') + ':00Z'), v: parseFloat(r.v) })).filter((r) => Number.isFinite(r.t) && Number.isFinite(r.v));
}
/** metres an hour, against the reading about an hour earlier so the six-minute wobble is not read as a trend */
export function change(rows: Level[]): number {
  const last = rows.at(-1); if (!last) return 0;
  const before = [...rows].reverse().find((r) => last.t - r.t >= 60 * 60e3);
  return before ? (last.v - before.v) / ((last.t - before.t) / 3600e3) : 0;
}

export default defineAdapter({
  id: 'river-detroit',
  intervalMs: 6 * 60e3,
  staleAfterMs: 45 * 60e3,
  async poll(ctx) {
    const rows = levels(await ctx.json(URL)), last = rows.at(-1);
    if (!last) throw new Error('no water level');
    const rate = change(rows), status = Math.abs(rate) < 0.02 ? 'steady' : rate > 0 ? 'rising' : 'falling';
    ctx.setEntities([{
      id: `river-detroit:${STATION}`, kind: 'gauge', source: 'river-detroit', basis: 'observed', label: 'Detroit River at Fort Wayne', ...AT, t: last.t,
      props: { readings: readings([['Water level', last.v, 'm above low water datum'], ['Change', rate, 'm an hour']]), status, url: `https://tidesandcurrents.noaa.gov/stationhome.html?id=${STATION}` },
    }]);
  },
});

import { defineAdapter } from '../../../../server/src/core/adapter.ts';
import { readings } from '../../../../server/src/adapters/env/_readings.ts';
import type { Entity } from '../../../../shared/model.ts';
import { CITY } from '../../../../shared/city.ts';
import { change, type Level } from './river.ts';

/**
 * The county's creeks and rivers at Environment Canada's real-time hydrometric stations (Little River, Turkey Creek,
 * Canard River, Ruscom River...). Levels are above each station's own gauge datum, so only the change says much:
 * a creek rising fast after rain is the thing to see.
 */
const B = CITY.bounds;
const name = (s: string) => s.toLowerCase().replace(/\b(\w)/g, (c) => c.toUpperCase()).replace(/\b(At|Near|Above|Below)\b/g, (w) => w.toLowerCase());

interface Row { station: string; name: string; lat: number; lon: number; t: number; level?: number; flow?: number }
export function rows(d: { features?: any[] }): Row[] {
  return (d.features ?? []).map((f) => ({ station: f.properties.STATION_NUMBER, name: f.properties.STATION_NAME, lon: f.geometry?.coordinates?.[0], lat: f.geometry?.coordinates?.[1], t: Date.parse(f.properties.DATETIME), level: f.properties.LEVEL ?? undefined, flow: f.properties.DISCHARGE ?? undefined }))
    .filter((r) => r.station && Number.isFinite(r.t) && Number.isFinite(r.lat));
}
export function gauges(list: Row[]): Entity[] {
  const by = new Map<string, Row[]>(); for (const r of list) by.set(r.station, [...(by.get(r.station) ?? []), r]);
  const out: Entity[] = [];
  for (const [id, rs] of by) {
    rs.sort((a, b) => a.t - b.t); const last = rs.at(-1)!, lv: Level[] = rs.filter((r) => r.level != null).map((r) => ({ t: r.t, v: r.level! }));
    const rate = change(lv), status = lv.length < 2 ? undefined : Math.abs(rate) < 0.02 ? 'steady' : rate > 0 ? 'rising' : 'falling';
    out.push({
      id: `creeks-ec:${id}`, kind: 'gauge', source: 'creeks-ec', basis: 'observed', label: name(last.name), lat: last.lat, lon: last.lon, t: last.t,
      props: { readings: readings([['Water level', last.level, 'm above gauge datum'], ['Flow', last.flow, 'm³/s'], ['Change', lv.length > 1 ? rate : undefined, 'm an hour']]), status, url: `https://wateroffice.ec.gc.ca/report/real_time_e.html?stn=${id}` },
    });
  }
  return out;
}

export default defineAdapter({
  id: 'creeks-ec',
  intervalMs: 10 * 60e3,
  staleAfterMs: 3 * 3600e3,
  async poll(ctx) {
    const from = new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 19) + 'Z';
    const d = await ctx.json(`https://api.weather.gc.ca/collections/hydrometric-realtime/items?bbox=${B.west},${B.south},${B.east},${B.north}&datetime=${from}/..&limit=5000&f=json`, { timeoutMs: 40000 });
    const list = gauges(rows(d)); if (!list.length) throw new Error('no hydrometric readings');
    ctx.setEntities(list);
  },
});

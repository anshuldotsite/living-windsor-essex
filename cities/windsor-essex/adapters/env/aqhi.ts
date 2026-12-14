import { defineAdapter } from '../../../../server/src/core/adapter.ts';
import { readings } from '../../../../server/src/adapters/env/_readings.ts';
import type { Entity } from '../../../../shared/model.ts';
import { CITY } from '../../../../shared/city.ts';

/** The Air Quality Health Index at Environment Canada's Windsor stations, hourly. */
const B = CITY.bounds;
/** Canada's AQHI bands */
export const risk = (v: number) => (v > 10 ? 'very high' : v >= 7 ? 'high' : v >= 4 ? 'moderate' : 'low');

export function stations(d: { features?: any[] }): Entity[] {
  return (d.features ?? []).filter((f) => f.properties?.latest && Number.isFinite(f.properties.aqhi)).map((f) => {
    const p = f.properties, v = Math.round(p.aqhi * 10) / 10;
    return { id: `aqhi-ec:${p.location_id}`, kind: 'sensor', source: 'aqhi-ec', basis: 'observed', label: `Air quality, ${p.location_name_en}`, lat: f.geometry.coordinates[1], lon: f.geometry.coordinates[0], t: Date.parse(p.observation_datetime),
      props: { readings: readings([['Air Quality Health Index', v, `${risk(v)} risk`]]), aqhi: v, risk: risk(v), url: 'https://weather.gc.ca/airquality/pages/onaq-008_e.html' } } as Entity;
  });
}

export default defineAdapter({
  id: 'aqhi-ec',
  intervalMs: 15 * 60e3,
  staleAfterMs: 3 * 3600e3,
  async poll(ctx) {
    const list = stations(await ctx.json(`https://api.weather.gc.ca/collections/aqhi-observations-realtime/items?bbox=${B.west},${B.south},${B.east},${B.north}&latest=true&f=json`, { timeoutMs: 40000 }));
    if (!list.length) throw new Error('no AQHI stations reporting');
    ctx.setEntities(list);
  },
});

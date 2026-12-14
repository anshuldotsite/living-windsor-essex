import { defineAdapter } from '../../../../server/src/core/adapter.ts';
import { inBounds, type Entity } from '../../../../shared/model.ts';
import { CITY } from '../../../../shared/city.ts';

/**
 * VIA Rail trains on the Windsor–Toronto line, from the data behind VIA's own train status page. Trains are drawn while
 * they are inside the county; Windsor station carries the next train each way.
 */
const URL = 'https://tsimobile.viarail.ca/data/allData.json', WINDSOR = 'WDON', STATION = { lat: 42.32506, lon: -83.00713 };
const KMH = 1 / 3.6;

interface Stop { code: string; station: string; estimated?: string; scheduled?: string; diffMin?: number; arrival?: { estimated?: string }; departure?: { estimated?: string } }
export interface Train { lat?: number; lng?: number; speed?: number; direction?: number; poll?: string; departed?: boolean; arrived?: boolean; from: string; to: string; times: Stop[] }

const title = (s: string) => s.toLowerCase().replace(/(^|[\s-])\S/g, (c) => c.toUpperCase());
const hm = (t: number) => new Date(t).toLocaleTimeString('en-CA', { timeZone: CITY.tz, hour: '2-digit', minute: '2-digit', hour12: false });
const late = (m?: number) => (!m || m < 3 ? 'on time' : `${m} min late`);

/** the train number from keys like "75" or "1 (12-13)" */
export const number = (k: string) => k.split(' ')[0];

/** trains that have not yet left (or reached) Windsor, soonest first, as [number, time at Windsor, the stop] */
export function nextAtWindsor(all: Record<string, Train>, now: number, leaving: boolean): [string, number, Stop][] {
  const out: [string, number, Stop][] = [];
  for (const [k, tr] of Object.entries(all)) {
    if (tr.arrived || (leaving ? tr.from : tr.to) !== 'WINDSOR') continue;
    const s = tr.times?.find((x) => x.code === WINDSOR), at = Date.parse((leaving ? s?.departure?.estimated : s?.arrival?.estimated) ?? s?.estimated ?? '');
    if (s && Number.isFinite(at) && at > now) out.push([number(k), at, s]);
  }
  return out.sort((a, b) => a[1] - b[1]);
}

/** VIA's Toronto - Windsor route, the line baked by via_line.py: trains that carry it run on the track */
const ROUTE = '119-618';

export default defineAdapter({
  id: 'via-rail',
  intervalMs: 60e3,
  staleAfterMs: 10 * 60e3,
  async poll(ctx) {
    const all = await ctx.json<Record<string, Train>>(URL), now = Date.now(), out: Entity[] = [];
    if (!all || typeof all !== 'object' || !Object.keys(all).length) throw new Error('no trains');
    for (const [k, tr] of Object.entries(all)) {
      if (tr.arrived || !tr.departed || tr.lat == null || tr.lng == null || !inBounds(tr.lat, tr.lng)) continue;
      const t = Date.parse(tr.poll ?? '') || now; if (now - t > 10 * 60e3) continue;
      const next = tr.times?.find((s) => Date.parse(s.estimated ?? '') > now);
      out.push({
        id: `via-rail:${number(k)}`, kind: 'amtrak', source: 'via-rail', basis: 'observed', label: `VIA ${number(k)}`,
        lat: tr.lat, lon: tr.lng, heading: tr.direction, speed: tr.speed != null ? tr.speed * KMH : undefined, t, expires: now + 5 * 60e3,
        props: { to: title(tr.to), stop: next ? `${next.station}, ${hm(Date.parse(next.estimated!))} (${late(next.diffMin)})` : undefined, status: 'IN_TRANSIT_TO', train: number(k), agency: 'VIA Rail', route: ROUTE, url: `https://reservia.viarail.ca/tsi/GetTrainStatus.aspx?l=en&TsiCCode=VIA&TsiTrainNumber=${number(k)}` },
      });
    }
    const dep = nextAtWindsor(all, now, true)[0], arr = nextAtWindsor(all, now, false)[0];
    out.push({
      id: 'via-rail:WDON', kind: 'station', source: 'via-rail', basis: 'observed', label: 'Windsor station (VIA Rail)', ...STATION, t: now,
      props: {
        names: ['VIA Rail'],
        // for rules: the next train each way as numbers
        leave: dep ? { train: dep[0], t: dep[1], late: dep[2].diffMin ?? 0 } : undefined,
        arrive: arr ? { train: arr[0], t: arr[1], late: arr[2].diffMin ?? 0 } : undefined,
        info: {
          'Next to Toronto': dep ? `VIA ${dep[0]} at ${hm(dep[1])}, ${late(dep[2].diffMin)}` : 'None left today',
          'Next from Toronto': arr ? `VIA ${arr[0]} at ${hm(arr[1])}, ${late(arr[2].diffMin)}` : 'None left today',
        },
        url: 'https://www.viarail.ca/en/explore-our-destinations/stations/ontario/windsor',
      },
    });
    ctx.setEntities(out);
  },
});

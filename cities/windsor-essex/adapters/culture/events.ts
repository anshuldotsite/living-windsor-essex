import { defineAdapter, plain } from '../../../../server/src/core/adapter.ts';
import { inBounds, type CityEvent, type EventKind } from '../../../../shared/model.ts';

/**
 * What's on in the county, from Tourism Windsor Essex Pelee Island's public events calendar (The Events Calendar's
 * REST API, no key): concerts at the Colosseum, Spitfires and shows at the WFCU Centre, festivals, markets.
 * The feed gives venues by name and address only, so pins come from the venue table below, whose positions are
 * read from OpenStreetMap. An event at a venue not in it is listed without a pin, never placed by guess.
 */
const API = 'https://www.visitwindsoressex.com/wp-json/tribe/events/v1/events';

// [name pattern, display name, lat, lon]: positions from the OpenStreetMap layers this city is baked from
const VENUES: [RegExp, string, number, number][] = [
  [/wfcu/i, 'WFCU Centre', 42.31866, -82.92771],
  [/colosseum|caesars/i, 'Caesars Windsor', 42.31996, -83.03431],
  [/capitol theatre/i, 'Capitol Theatre', 42.31688, -83.04008],
  [/chrysler theatre/i, 'Chrysler Theatre', 42.31882, -83.04205],
  [/willistead/i, 'Willistead Manor', 42.31819, -83.01051],
  [/walkerville brew/i, 'Walkerville Brewery', 42.32387, -83.01161],
  [/transportation museum/i, 'Canadian Transportation Museum', 42.07823, -82.8251],
  [/jackson park/i, 'Jackson Park', 42.29376, -83.02199],
  [/devonshire mall/i, 'Devonshire Mall', 42.27479, -83.002],
  [/park house museum/i, 'Park House Museum', 42.10367, -83.11345],
  [/point pelee/i, 'Point Pelee National Park', 41.93162, -82.51303],
  [/art gallery of windsor/i, 'Art Gallery of Windsor', 42.31835, -83.04448],
  [/assumption/i, 'Assumption Church', 42.30736, -83.0697],
  [/festival plaza/i, 'Festival Plaza', 42.32121, -83.03458],
  [/dieppe gardens/i, 'Dieppe Gardens', 42.31958, -83.04233],
  [/lakepoint family church/i, 'LakePoint Family Church', 42.05901, -82.57832],
];

const KIND: [RegExp, EventKind][] = [
  [/spitfires|hockey|basketball|soccer|football|baseball|\bvs\.?\b|game day/i, 'sports'], [/fireworks/i, 'fireworks'], [/parade/i, 'parade'],
  [/market|bazaar/i, 'market'], [/festival|fest\b|lights|carnival/i, 'festival'], [/film|movie|screening/i, 'film'],
  [/concert|music|live at|symphony|pops|band|jazz|choir/i, 'concert'], [/theatre|theater|comedy|musical|ballet|dance|play\b/i, 'theater'],
  [/museum|gallery|exhibit/i, 'museum'],
];
const kindOf = (s: string): EventKind => KIND.find(([r]) => r.test(s))?.[1] ?? 'community';
const utc = (s?: string) => (s ? Date.parse(s.replace(' ', 'T') + 'Z') : NaN);

interface Tribe { id: number; title: string; url?: string; all_day?: boolean; utc_start_date?: string; utc_end_date?: string; modified_utc?: string; is_virtual?: boolean; categories?: { name: string }[]; venue?: { venue?: string; address?: string; city?: string } | [] }
export function events(list: Tribe[], now = Date.now(), days = 7): CityEvent[] {
  const out: CityEvent[] = [], seen = new Set<string>();
  for (const e of list) {
    const title = plain(plain(e.title), 110), start = utc(e.utc_start_date), end0 = utc(e.utc_end_date);
    if (!title || !Number.isFinite(start) || e.is_virtual || start > now + days * 86400e3) continue;
    const end = end0 > start ? end0 : undefined, over = end ?? start + (e.all_day ? 86400e3 : 3 * 3600e3);
    if (over < now) continue;
    const v = e.venue && !Array.isArray(e.venue) ? e.venue : undefined, vname = plain(plain(v?.venue ?? ''), 80);
    const hit = VENUES.find(([r]) => r.test(vname));
    if (hit && !inBounds(hit[2], hit[3])) continue;
    const key = `${title.toLowerCase()}|${Math.floor(start / 6e5)}`; if (seen.has(key)) continue; seen.add(key);
    out.push({
      id: `tourism-events:${e.id}`, kind: kindOf(`${title} ${(e.categories ?? []).map((c) => c.name).join(' ')}`), source: 'tourism-events', title,
      place: hit?.[1] ?? (vname ? [vname, v?.city].filter(Boolean).join(', ') : undefined), lat: hit?.[2], lon: hit?.[3],
      t: utc(e.modified_utc) || now, start, end, expires: over + 6 * 3600e3, severity: 0, basis: 'scheduled',
      url: e.url && /^https:\/\/www\.visitwindsoressex\.com\//.test(e.url) ? e.url : undefined, props: e.all_day ? { allDay: true } : {},
    });
  }
  return out;
}

export default defineAdapter({
  id: 'tourism-events',
  intervalMs: 3 * 3600e3,
  staleAfterMs: 12 * 3600e3,
  async poll(ctx) {
    const day = (d: number) => new Date(Date.now() + d * 86400e3).toISOString().slice(0, 10), all: Tribe[] = [];
    for (let page = 1; page <= 4; page++) {
      const d = await ctx.json(`${API}?per_page=50&page=${page}&start_date=${day(-1)}&end_date=${day(8)}`, { timeoutMs: 40000 });
      all.push(...(d.events ?? []));
      if (!(d.total_pages > page)) break;
      await new Promise((r) => setTimeout(r, 10000)); // the site's robots.txt asks for 10 s between requests
    }
    ctx.setEvents(events(all));
  },
});

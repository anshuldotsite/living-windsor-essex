import { defineAdapter, plain } from '../../../../server/src/core/adapter.ts';
import { inBounds, type CityEvent, type Entity } from '../../../../shared/model.ts';

/**
 * Ontario 511 (the Ministry of Transportation's traveller information): construction, closures and collisions on the
 * highways in the county, and its traffic cameras. Needs a free developer key (ONTARIO_511_KEY); 10 calls a minute.
 * The key only goes in the list requests: camera stills are public images, so the browser never sees it.
 */
const API = 'https://511on.ca/api/v2/get/';
const url = (what: string, key: string) => `${API}${what}?format=json&key=${encodeURIComponent(key)}`;
const road = (s: string) => s.replace(/^HWY\s*/i, 'Highway ').replace(/\bCR\s*(\d+)/i, 'County Road $1');

interface Ev { ID: number; RoadwayName?: string; DirectionOfTravel?: string; Description?: string; Reported?: number; LastUpdated?: number; StartDate?: number; PlannedEndDate?: number | null; LanesAffected?: string; Latitude: number; Longitude: number; EventType?: string; IsFullClosure?: boolean }
export function events(list: Ev[], now = Date.now()): CityEvent[] {
  const out: CityEvent[] = [], seen = new Set<string>();
  for (const e of list) {
    if (!inBounds(e.Latitude, e.Longitude)) continue;
    const start = e.StartDate ? e.StartDate * 1000 : undefined, end = e.PlannedEndDate ? e.PlannedEndDate * 1000 : undefined;
    if ((end && end < now) || (start && start > now + 12 * 3600e3)) continue;
    const crash = e.EventType === 'accidentsAndIncidents', closed = !!e.IsFullClosure, where = /between (.+?)(,|\.|$)/.exec(e.Description ?? '')?.[1];
    const what = crash ? 'Collision' : closed ? 'Closed' : e.EventType === 'roadwork' ? 'Construction' : 'Restriction';
    const dir = e.DirectionOfTravel && !/unknown|both|all/i.test(e.DirectionOfTravel) ? ` ${e.DirectionOfTravel.toLowerCase()}` : '';
    const lanes = !closed && e.LanesAffected ? `, ${e.LanesAffected.replace(/Lane\(s\)/, 'lanes').replace(/\b1 (\w+) lanes/i, '1 $1 lane').toLowerCase()}` : '';
    // MTO often files one work zone twice under different ids
    const same = [what, e.RoadwayName, dir, lanes, where, e.Latitude.toFixed(4), e.Longitude.toFixed(4)].join('|'); if (seen.has(same)) continue; seen.add(same);
    out.push({
      id: `on511:${e.ID}`, kind: crash ? 'crash' : closed ? 'road-closure' : 'construction', source: 'on511',
      title: `${what}: ${road(e.RoadwayName ?? 'road')}${dir}${lanes}`, detail: plain(e.Description ?? '', 400), place: where && where.split(' and ').filter((x, i, a) => a.indexOf(x) === i).join(' to '),
      lat: e.Latitude, lon: e.Longitude, t: (e.LastUpdated ?? e.Reported ?? now / 1000) * 1000, start, end, severity: crash || closed ? 2 : 1,
      basis: crash ? 'observed' : 'scheduled', url: 'https://511on.ca/', expires: end ?? now + 6 * 3600e3, props: { road: e.RoadwayName, lanes: e.LanesAffected, closed },
    });
  }
  return out;
}

interface Cam { Id: number; Roadway?: string; Location?: string; Latitude: number; Longitude: number; Views?: { Id: number; Url: string; Status?: string; Description?: string }[] }
export function cameras(list: Cam[], now = Date.now()): Entity[] {
  return list.filter((c) => inBounds(c.Latitude, c.Longitude)).flatMap((c) => {
    const v = c.Views?.find((x) => x.Status === 'Enabled' && !/down/i.test(x.Description ?? '')) ?? c.Views?.find((x) => x.Status === 'Enabled');
    if (!v || !/^https:\/\/511on\.ca\//.test(v.Url)) return [];
    return [{ id: `on511-cameras:${c.Id}`, kind: 'camera', source: 'on511-cameras', basis: 'observed', label: road(c.Location ?? c.Roadway ?? 'Traffic camera'), lat: c.Latitude, lon: c.Longitude, t: now,
      props: { image: v.Url, url: 'https://511on.ca/cctv', attribution: 'Ontario 511', status: `${v.Description ?? 'Traffic camera'}, a new still every few minutes`, views: c.Views?.length } } as Entity];
  });
}

const roadEvents = defineAdapter({
  id: 'on511',
  intervalMs: 5 * 60e3,
  staleAfterMs: 30 * 60e3,
  requires: ['ONTARIO_511_KEY'],
  async poll(ctx) {
    const d = await ctx.json(url('event', ctx.secret('ONTARIO_511_KEY')!));
    if (!Array.isArray(d)) throw new Error('Ontario 511: unexpected response');
    ctx.setEvents(events(d));
  },
});

const cams = defineAdapter({
  id: 'on511-cameras',
  intervalMs: 6 * 3600e3,
  staleAfterMs: 24 * 3600e3,
  requires: ['ONTARIO_511_KEY'],
  async poll(ctx) {
    const d = await ctx.json(url('cameras', ctx.secret('ONTARIO_511_KEY')!));
    if (!Array.isArray(d)) throw new Error('Ontario 511: unexpected response');
    ctx.setEntities(cameras(d));
  },
});

export default [roadEvents, cams];

import { describe, expect, it } from 'vitest';
import { cameras, events } from '../adapters/roads/ontario511.ts';

const now = Date.parse('2026-12-14T03:00:00Z'), s = (iso: string) => Date.parse(iso) / 1000;
const ev = (o: object) => ({ ID: 1, RoadwayName: 'HWY 401', DirectionOfTravel: 'Eastbound', Description: 'Daily Construction on HWY 401 Eastbound  between Gracey Side Road and Gracey Side Road, Windsor. 2 Left Lane(s).', LastUpdated: s('2026-12-13T12:00:00Z'), StartDate: s('2026-12-13T12:00:00Z'), PlannedEndDate: s('2026-12-20T12:00:00Z'), LanesAffected: '2 Left Lane(s)', Latitude: 42.258, Longitude: -82.507, EventType: 'roadwork', IsFullClosure: false, ...o });

describe('Ontario 511 events', () => {
  it('words construction plainly, with the place once', () => {
    const [e] = events([ev({})], now);
    expect(e.title).toBe('Construction: Highway 401 eastbound, 2 left lanes');
    expect(e.kind).toBe('construction');
    expect(e.place).toBe('Gracey Side Road');
  });
  it('marks closures and collisions as significant', () => {
    const [c, k] = events([ev({ ID: 2, IsFullClosure: true }), ev({ ID: 3, EventType: 'accidentsAndIncidents', LanesAffected: '1 Right Lane(s)' })], now);
    expect([c.kind, c.title, c.severity]).toEqual(['road-closure', 'Closed: Highway 401 eastbound', 2]);
    expect([k.kind, k.title, k.basis]).toEqual(['crash', 'Collision: Highway 401 eastbound, 1 right lane', 'observed']);
  });
  it('shows a work zone filed twice only once', () => expect(events([ev({ ID: 4 }), ev({ ID: 5 })], now).length).toBe(1));
  it('leaves out finished work, work far off, and anything outside the county', () => {
    expect(events([ev({ PlannedEndDate: s('2026-12-13T00:00:00Z') }), ev({ StartDate: s('2026-12-20T00:00:00Z') }), ev({ Latitude: 43.65, Longitude: -79.38 })], now)).toEqual([]);
  });
});

describe('Ontario 511 cameras', () => {
  const cam = (o: object) => ({ Id: 6, Location: 'Highway 3 at Pulford Street', Latitude: 42.257, Longitude: -83.038, Views: [{ Id: 16, Url: 'https://511on.ca/map/Cctv/16', Status: 'Enabled', Description: 'Looking Down' }, { Id: 17, Url: 'https://511on.ca/map/Cctv/17', Status: 'Enabled', Description: 'Looking North' }], ...o });
  it('shows a view along the road, not straight down', () => expect(cameras([cam({})], now)[0].props.image).toBe('https://511on.ca/map/Cctv/17'));
  it('skips cameras with nothing enabled, or images from anywhere else', () => {
    expect(cameras([cam({ Views: [{ Id: 1, Url: 'https://511on.ca/map/Cctv/1', Status: 'Disabled' }] }), cam({ Views: [{ Id: 2, Url: 'https://example.com/x.jpg', Status: 'Enabled' }] })], now)).toEqual([]);
  });
});

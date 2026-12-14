import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { tilesDir } from '../../../server/src/core/load.ts';
import { localTime } from '../../../server/src/core/adapter.ts';
import { Intelligence } from '../../../server/src/intel/engine.ts';
import { Store } from '../../../server/src/core/store.ts';
import type { Entity } from '../../../shared/model.ts';
import { RULES } from '../rules.ts';

// What is true of Windsor-Essex in particular. The tests every city must pass are in tests/.

describe('time', () => {
  it('reads times in Windsor across DST', () => {
    expect(localTime('2026-12-13 19:15')).toBe(Date.parse('2026-12-13T19:15:00-05:00'));
    expect(localTime('2026-07-01 08:00')).toBe(Date.parse('2026-07-01T08:00:00-04:00'));
  });
});

const city = tilesDir();
describe.skipIf(!existsSync(city + '/meta.json'))('baked city', () => {
  const places = existsSync(city + '/places.json') ? new Set(JSON.parse(readFileSync(city + '/places.json', 'utf8')).places.map((p: { n: string }) => p.n)) : new Set();
  it('covers the county out to Leamington and Pelee Island', () => { for (const n of ['Windsor', 'Tecumseh', 'Amherstburg', 'Kingsville', 'Leamington', 'Pelee Island']) expect(places.has(n)).toBe(true); });
  it('leaves Detroit out', () => expect(places.has('Detroit')).toBe(false));
  it('has the nine municipalities as its areas', () => expect(JSON.parse(readFileSync(city + '/meta.json', 'utf8')).hoods.map((h: { n: string }) => h.n).sort()).toEqual(['Amherstburg', 'Essex', 'Kingsville', 'LaSalle', 'Lakeshore', 'Leamington', 'Pelee Island', 'Tecumseh', 'Windsor']));
});

describe('intelligence', () => {
  const now = Date.now();
  const sign = (id: string, source: string, label: string, cars?: number, trucks?: number): Entity => ({ id, kind: 'sign', source, basis: 'observed', label, lat: 42.31, lon: -83.07, t: now - 6e5, props: { readings: [cars != null && { name: 'Cars', value: cars, unit: 'min' }, trucks != null && { name: 'Trucks', value: trucks, unit: 'min' }].filter(Boolean) } });
  const run = (f: (s: Store) => void) => { const s = new Store(); f(s); new Intelligence(s, null, RULES).tick(now); return [...s.observations.values()]; };

  it('says nothing on a normal day', () => expect(run((s) => {
    s.putEntity(sign('a', 'border-cbsa', 'Ambassador Bridge, into Canada', 0, 5));
    s.putEntity({ id: 'river-detroit:9044036', kind: 'gauge', source: 'river-detroit', basis: 'observed', label: 'Detroit River at Fort Wayne', lat: 42.3, lon: -83.09, t: now, props: { readings: [{ name: 'Change', value: 0.01, unit: 'm an hour' }] } });
    s.setEnv({ key: 'weather', value: { gustMps: 3, tempC: 4 }, t: now, source: 'weather-now', basis: 'observed' });
  })).toEqual([]));

  it('notes a long wait, and a clear crossing beside it as correlation', () => {
    const o = run((s) => { s.putEntity(sign('a', 'border-cbp', 'Ambassador Bridge, into the U.S.', 35, 40)); s.putEntity(sign('g', 'border-cbp', 'Gordie Howe Bridge, into the U.S.', 0)); s.putEntity(sign('c', 'border-cbsa', 'Gordie Howe Bridge, into Canada', 0)); });
    const w = o.find((x) => x.id === 'wait:a');
    expect(w?.text).toBe('Cars wait 35 min to go into the U.S. on the Ambassador Bridge, while the Gordie Howe Bridge has little or no delay.');
    expect(w?.certainty).toBe('correlation');
    expect(o.find((x) => x.id === 'truck:a')?.text).toBe('Trucks wait 40 min to go into the U.S. on the Ambassador Bridge.');
  });

  it('does not compare crossings in the other direction', () => {
    const o = run((s) => { s.putEntity(sign('a', 'border-cbsa', 'Ambassador Bridge, into Canada', 25)); s.putEntity(sign('g', 'border-cbp', 'Gordie Howe Bridge, into the U.S.', 0)); });
    expect(o.find((x) => x.id === 'wait:a')?.certainty).toBe('observed');
  });

  it('notes a fast-rising river, with wind as correlation, not cause', () => {
    const o = run((s) => {
      s.putEntity({ id: 'river-detroit:9044036', kind: 'gauge', source: 'river-detroit', basis: 'observed', label: 'Detroit River at Fort Wayne', lat: 42.3, lon: -83.09, t: now, props: { readings: [{ name: 'Change', value: 0.08, unit: 'm an hour' }] } });
      s.setEnv({ key: 'weather', value: { gustMps: 18 }, t: now, source: 'weather-now', basis: 'observed' });
    }).find((x) => x.id === 'river');
    expect(o?.text).toBe('The Detroit River is rising 8 cm an hour at Fort Wayne, with gusts to 65 km/h.');
    expect(o?.certainty).toBe('correlation');
    expect(o?.text).not.toMatch(/caus|because|due to/i);
  });

  it('notes a late VIA train due soon, and not an on-time one', () => {
    const o = run((s) => s.putEntity({ id: 'via-rail:WDON', kind: 'station', source: 'via-rail', basis: 'observed', label: 'Windsor station (VIA Rail)', lat: 42.325, lon: -83.007, t: now, props: { arrive: { train: '75', t: now + 20 * 60e3, late: 16 }, leave: { train: '78', t: now + 30 * 60e3, late: 2 } } }));
    expect(o.map((x) => x.id)).toEqual(['via:arrive:75']);
    expect(o[0].text).toMatch(/^VIA 75 from Toronto is due in Windsor at \d\d:\d\d, 16 min late\.$/);
  });

  it('notes a fast-rising creek, with a warning beside it as correlation', () => {
    const creek: Entity = { id: 'creeks-ec:02GH011', kind: 'gauge', source: 'creeks-ec', basis: 'observed', label: 'Little River at Windsor', lat: 42.31, lon: -82.93, t: now, props: { readings: [{ name: 'Change', value: 0.3, unit: 'm an hour' }] } };
    const quiet = run((s) => s.putEntity({ ...creek, id: 'q', props: { readings: [{ name: 'Change', value: 0.05, unit: 'm an hour' }] } }));
    expect(quiet).toEqual([]);
    const o = run((s) => { s.putEntity(creek); s.putEvent({ id: 'w', kind: 'weather-alert', source: 'ec-alerts', title: 'Rainfall warning', t: now, end: now + 6 * 3600e3, severity: 2, basis: 'estimated', props: { event: 'rainfall warning' } }); }).find((x) => x.id.startsWith('creek:'));
    expect(o?.text).toBe('Little River at Windsor is rising 30 cm an hour, during a rainfall warning.');
    expect(o?.certainty).toBe('correlation');
  });

  it('notes high-risk air and not low-risk air', () => {
    const st = (id: string, aqhi: number): Entity => ({ id, kind: 'sensor', source: 'aqhi-ec', basis: 'observed', label: `Air quality, ${id}`, lat: 42.3, lon: -83, t: now, props: { aqhi, risk: aqhi >= 7 ? 'high' : 'low' } });
    const o = run((s) => { s.putEntity(st('Windsor West', 8)); s.putEntity(st('Windsor Downtown', 3)); });
    expect(o.map((x) => x.text)).toEqual(['Air quality is high risk in Windsor West: AQHI 8.']);
  });

  it('calls out a heavy jet low over the county but not a routine one', () => {
    const plane = (id: string, type: string, typeName: string): Entity => ({ id, kind: 'aircraft', source: 'aircraft', basis: 'observed', label: id, lat: 42.28, lon: -82.9, alt: 900, t: now, props: { type, typeName } });
    const o = run((s) => { s.putEntity(plane('a', 'B748', 'Boeing 747-8')); s.putEntity(plane('b', 'A320', 'Airbus A320')); }).filter((x) => x.id.startsWith('heavy:'));
    expect(o.map((x) => x.text)).toEqual(['A Boeing 747-8 is low over Windsor-Essex.']);
  });
});

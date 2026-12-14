import { describe, expect, it } from 'vitest';
import { gauges, rows } from '../adapters/water/creeks.ts';
import { risk, stations } from '../adapters/env/aqhi.ts';
import { alerts } from '../adapters/env/alerts.ts';

const reading = (e: { props: Record<string, unknown> }, n: string) => (e.props.readings as { name: string; value: number }[]).find((r) => r.name === n)?.value;
const hydro = (t: string, level: number, flow: number | null = null) => ({ geometry: { coordinates: [-82.9285, 42.30986] }, properties: { STATION_NUMBER: '02GH011', STATION_NAME: 'LITTLE RIVER AT WINDSOR', DATETIME: t, LEVEL: level, DISCHARGE: flow } });

describe('creek levels', () => {
  it('names the station plainly and reads the change over the last hour', () => {
    const [g] = gauges(rows({ features: [hydro('2026-12-14T01:00:00Z', 1.0), hydro('2026-12-14T01:30:00Z', 1.1), hydro('2026-12-14T02:00:00Z', 1.2, 0.5)] }));
    expect(g.label).toBe('Little River at Windsor');
    expect(g.props.status).toBe('rising');
    expect(reading(g, 'Change')).toBeCloseTo(0.2);
    expect(reading(g, 'Flow')).toBe(0.5);
  });
  it('makes no claim of a trend from one reading', () => expect(gauges(rows({ features: [hydro('2026-12-14T02:00:00Z', 1.2)] }))[0].props.status).toBeUndefined());
});

describe('air quality', () => {
  it('uses the AQHI risk bands', () => expect([1, 3.9, 4, 6.9, 7, 10, 10.5].map(risk)).toEqual(['low', 'low', 'moderate', 'moderate', 'high', 'high', 'very high']));
  it('keeps only the latest observation per station', () => {
    const f = (latest: boolean, aqhi: number) => ({ geometry: { coordinates: [-83.06, 42.28] }, properties: { latest, aqhi, location_id: 'FCNJT', location_name_en: 'Windsor West', observation_datetime: '2026-12-14T03:00:00Z' } });
    const s = stations({ features: [f(false, 9), f(true, 1.75)] });
    expect(s.map((e) => [e.label, e.props.aqhi, e.props.risk])).toEqual([['Air quality, Windsor West', 1.8, 'low']]);
  });
});

describe('weather warnings', () => {
  const now = Date.parse('2026-12-14T03:00:00Z');
  const a = (region: string, status = 'issued', type = 'warning') => ({ properties: { alert_code: 'SQ', alert_type: type, alert_name_en: 'snow squall warning', publication_datetime: '2026-12-14T02:00:00Z', validity_datetime: '2026-12-14T02:00:00Z', event_end_datetime: '2026-12-14T18:00:00Z', alert_text_en: 'Snow squalls with local snowfall of 15 cm.\n\nWhat: ...', feature_name_en: region, status_en: status } });
  it('lists an alert once with every region it covers', () => {
    const e = alerts({ features: [a('Windsor - Leamington - Essex County'), a('Chatham-Kent - Rondeau Park')] }, now);
    expect(e.length).toBe(1);
    expect(e[0].title).toMatch(/^Snow squall warning until Mon \d\d:\d\d$/);
    expect(e[0].place).toBe('Windsor - Leamington - Essex County; Chatham-Kent - Rondeau Park');
    expect(e[0].severity).toBe(2);
  });
  it('drops cancelled and finished alerts', () => {
    expect(alerts({ features: [a('Windsor', 'cancelled')] }, now)).toEqual([]);
    expect(alerts({ features: [a('Windsor')] }, Date.parse('2026-12-15T00:00:00Z'))).toEqual([]);
  });
});

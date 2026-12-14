import { defineAdapter, plain } from '../../../../server/src/core/adapter.ts';
import type { CityEvent } from '../../../../shared/model.ts';
import { CITY } from '../../../../shared/city.ts';

/** Environment Canada's public weather warnings, watches and statements for regions that touch the county. */
const B = CITY.bounds;
const clock = (t: number) => new Intl.DateTimeFormat('en-CA', { timeZone: CITY.tz, weekday: 'short', hour: '2-digit', minute: '2-digit', hour12: false }).format(t);

export function alerts(d: { features?: any[] }, now = Date.now()): CityEvent[] {
  const out = new Map<string, CityEvent>();
  for (const f of d.features ?? []) {
    const p = f.properties ?? {}; if (/cancel|ended/i.test(p.status_en ?? '')) continue;
    const end = Date.parse(p.event_end_datetime) || Date.parse(p.expiration_datetime) || undefined; if (end && end < now) continue;
    const t = Date.parse(p.publication_datetime) || now, kind = String(p.alert_type ?? ''), key = `${p.alert_code}:${p.publication_datetime}`;
    const e = out.get(key);
    // one alert covers several regions: list each once
    if (e) { if (!String(e.place).includes(p.feature_name_en)) e.place += '; ' + p.feature_name_en; continue; }
    const name = String(p.alert_name_en ?? 'weather alert'), first = String(p.alert_text_en ?? '').split('\n')[0].trim();
    out.set(key, {
      id: `ec-alerts:${key}`, kind: /air quality/i.test(name) ? 'air-quality' : 'weather-alert', source: 'ec-alerts',
      title: name[0].toUpperCase() + name.slice(1) + (end ? ` until ${clock(end)}` : ''), detail: plain([first, p.alert_text_en].filter(Boolean).join(' ').replace(/\n+/g, ' '), 700),
      place: p.feature_name_en, t, start: Date.parse(p.validity_datetime) || t, end, severity: kind === 'warning' ? 2 : 1, basis: 'estimated',
      url: 'https://weather.gc.ca/warnings/index_e.html?prov=on', expires: end, props: { event: name, type: kind, colour: p.risk_colour_en ?? undefined },
    });
  }
  return [...out.values()];
}

export default defineAdapter({
  id: 'ec-alerts',
  intervalMs: 5 * 60e3,
  staleAfterMs: 30 * 60e3,
  async poll(ctx) {
    ctx.setEvents(alerts(await ctx.json(`https://api.weather.gc.ca/collections/weather-alerts/items?bbox=${B.west},${B.south},${B.east},${B.north}&limit=200&f=json`, { timeoutMs: 40000 })));
  },
});

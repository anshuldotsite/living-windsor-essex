import type { Entity } from '../../shared/model.ts';
import { distM } from '../../server/src/core/adapter.ts';
import type { Rule } from '../../server/src/intel/engine.ts';
import { CITY } from '../../shared/city.ts';

// What Windsor-Essex notices across its sources. Each note says what the data shows; two facts side by side are a
// correlation, never a cause; a normal day says nothing.

const T = (t: number) => new Date(t).toLocaleTimeString('en-CA', { timeZone: CITY.tz, hour: '2-digit', minute: '2-digit', hour12: false });
const MIN = 60e3, H = 3600e3, YQG = { lat: 42.2756, lon: -82.9556 };
const reading = (e: Entity, name: string) => (e.props.readings as { name: string; value: number }[] | undefined)?.find((r) => r.name === name)?.value;
const crossing = (e: Entity) => e.label.replace(/, into (Canada|the U\.S\.)$/, '');
const heading = (e: Entity) => (e.source === 'border-cbp' ? 'into the U.S.' : 'into Canada');
// heavy or uncommon types worth a word; the everyday jets into Detroit and Windsor are not
const HEAVY = /^(A38|B74|A34|A35|B77|B78|MD11|A124|A225|C5|C17)/;

export const RULES: Rule[] = [
  { id: 'border', run(c) {
    const signs = c.entities('sign').filter((e) => (e.source === 'border-cbsa' || e.source === 'border-cbp') && c.now - e.t < 3 * H);
    for (const dir of ['border-cbsa', 'border-cbp']) {
      const all = signs.filter((e) => e.source === dir);
      for (const e of all) {
        const car = reading(e, 'Cars'), truck = reading(e, 'Trucks');
        if (car != null && car >= 20) {
          // the other crossings the same way, when they are clear: two facts side by side
          const clear = all.filter((o) => o !== e && reading(o, 'Cars') != null && reading(o, 'Cars')! <= 5);
          c.emit({ id: `wait:${e.id}`, kind: 'traffic', text: `Cars wait ${car} min to go ${heading(e)} on the ${crossing(e)}${clear.length ? `, while the ${clear.map(crossing).join(' and the ')} ${clear.length > 1 ? 'have' : 'has'} little or no delay` : ''}.`, certainty: clear.length ? 'correlation' : 'observed', lat: e.lat, lon: e.lon, weight: Math.min(0.9, 0.5 + car / 120), evidence: [e, ...clear] });
        }
        if (truck != null && truck >= 30) c.emit({ id: `truck:${e.id}`, kind: 'traffic', text: `Trucks wait ${truck} min to go ${heading(e)} on the ${crossing(e)}.`, certainty: 'observed', lat: e.lat, lon: e.lon, weight: 0.55, evidence: [e] });
      }
    }
  } },
  { id: 'river', run(c) {
    const g = c.entities('gauge').find((e) => e.source === 'river-detroit'); if (!g || c.now - g.t > 2 * H) return;
    const rate = reading(g, 'Change'), w = c.env('weather');
    if (rate == null || Math.abs(rate) < 0.05) return;
    const gust = (w?.gustMps ?? 0) > 13;
    c.emit({ id: 'river', kind: 'harbor', text: `The Detroit River is ${rate > 0 ? 'rising' : 'falling'} ${Math.round(Math.abs(rate) * 100)} cm an hour at Fort Wayne${gust ? `, with gusts to ${Math.round(w.gustMps * 3.6)} km/h` : ''}.`, certainty: gust ? 'correlation' : 'observed', lat: g.lat, lon: g.lon, weight: Math.min(0.85, 0.45 + Math.abs(rate) * 3), evidence: [g], sources: gust ? ['weather-now'] : [] });
  } },
  { id: 'creeks', run(c) {
    // a creek rising fast is the flood signal; with a warning in force the two are side by side, not cause and effect
    const warn = c.events('weather-alert').filter((e) => e.source === 'ec-alerts' && (!e.end || e.end > c.now))[0];
    for (const g of c.entities('gauge').filter((e) => e.source === 'creeks-ec' && c.now - e.t < 4 * H)) {
      const rate = reading(g, 'Change'); if (rate == null || rate < 0.15) continue;
      c.emit({ id: 'creek:' + g.id, kind: 'harbor', text: `${g.label} is rising ${Math.round(rate * 100)} cm an hour${warn ? `, during a ${warn.props.event}` : ''}.`, certainty: warn ? 'correlation' : 'observed', lat: g.lat, lon: g.lon, weight: Math.min(0.9, 0.5 + rate), evidence: warn ? [g, warn] : [g] });
    }
  } },
  { id: 'air', run(c) {
    const bad = c.entities('sensor').filter((e) => e.source === 'aqhi-ec' && Number(e.props.aqhi) >= 7 && c.now - e.t < 3 * H).sort((a, b) => Number(b.props.aqhi) - Number(a.props.aqhi));
    if (bad.length) c.emit({ id: 'aqhi', kind: 'weather', text: `Air quality is ${bad[0].props.risk} risk in ${bad.map((e) => e.label.replace(/^Air quality, /, '')).join(' and ')}: AQHI ${bad[0].props.aqhi}.`, certainty: 'observed', lat: bad[0].lat, lon: bad[0].lon, weight: Number(bad[0].props.aqhi) > 10 ? 0.9 : 0.7, evidence: bad });
  } },
  { id: 'via', run(c) {
    const s = c.entities('station').find((e) => e.id === 'via-rail:WDON'); if (!s) return;
    for (const [k, way] of [['arrive', 'from Toronto is due in Windsor'], ['leave', 'to Toronto is due out of Windsor']] as const) {
      const n = s.props[k] as { train: string; t: number; late: number } | undefined;
      if (!n || n.late < 15 || n.t - c.now > 90 * MIN) continue;
      c.emit({ id: `via:${k}:${n.train}`, kind: 'transit', text: `VIA ${n.train} ${way} at ${T(n.t)}, ${n.late} min late.`, certainty: 'observed', lat: s.lat, lon: s.lon, weight: Math.min(0.8, 0.4 + n.late / 100), evidence: [s], expires: n.t + 10 * MIN });
    }
  } },
  { id: 'aircraft', run(c) {
    for (const a of c.entities('aircraft')) {
      const ty = String(a.props.type ?? ''); if (!HEAVY.test(ty) || a.props.onGround === true || Number(a.alt) > 3000) continue;
      if (distM(a.lat, a.lon, YQG.lat, YQG.lon) > 40000) continue;
      c.emit({ id: 'heavy:' + a.id, kind: 'air', text: `${/^[AEIOU]/.test(String(a.props.typeName ?? ty)) ? 'An' : 'A'} ${a.props.typeName ?? ty}${a.props.airline ? ` of ${a.props.airline}` : ''} is low over Windsor-Essex.`, certainty: 'observed', lat: a.lat, lon: a.lon, weight: 0.6, evidence: [a] });
    }
  } },
];

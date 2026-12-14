import { describe, expect, it } from 'vitest';
import { events } from '../adapters/culture/events.ts';

const now = Date.parse('2026-12-14T03:00:00Z');
const ev = (o: object) => ({ id: 1, title: 'Kim Mitchell &#038; David Wilcox Live at Caesars Windsor', utc_start_date: '2026-12-18 00:30:00', utc_end_date: '2026-12-18 00:30:00', url: 'https://www.visitwindsoressex.com/event/x/', venue: { venue: 'The Colosseum at Caesars Windsor', city: 'Windsor' }, categories: [{ name: 'Concerts' }], ...o });

describe('Tourism Windsor Essex events', () => {
  it('pins a Colosseum concert at Caesars, with the title cleaned', () => {
    const [e] = events([ev({})], now);
    expect([e.title, e.kind, e.place, e.lat]).toEqual(['Kim Mitchell & David Wilcox Live at Caesars Windsor', 'concert', 'Caesars Windsor', 42.31996]);
  });
  it('calls a Spitfires game sports and pins it at the WFCU Centre', () => {
    const [e] = events([ev({ title: 'Windsor Spitfires vs. London Knights', categories: [], venue: { venue: 'THE WFCU CENTRE' } })], now);
    expect([e.kind, e.place]).toEqual(['sports', 'WFCU Centre']);
  });
  it('lists an unknown venue by name, without guessing a pin', () => {
    const [e] = events([ev({ venue: { venue: 'Cherry Rock Lounge', city: 'Windsor' } })], now);
    expect([e.place, e.lat]).toEqual(['Cherry Rock Lounge, Windsor', undefined]);
  });
  it('drops past, far-off, virtual and repeated listings', () => {
    expect(events([ev({ utc_start_date: '2026-12-10 00:00:00', utc_end_date: '' }), ev({ utc_start_date: '2027-01-30 00:00:00' }), ev({ is_virtual: true }), ev({ id: 2 }), ev({ id: 3 })], now).length).toBe(1);
  });
});

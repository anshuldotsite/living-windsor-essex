import { describe, expect, it } from 'vitest';
import { wait, when, type Port } from '../adapters/roads/cbp.ts';

const lane = (operational_status: string, delay_minutes: string, update_time = '') => ({ update_time, operational_status, delay_minutes, lanes_open: '4' });

describe('CBP waits', () => {
  it('reads minutes and leaves closed lanes empty', () => {
    expect(wait(lane('no delay', '0'))).toBe(0);
    expect(wait(lane('delay', '25'))).toBe(25);
    expect(wait(lane('Lanes Closed', ''))).toBeUndefined();
  });
  it('takes the time of the last update in Windsor time', () => {
    const p = { port_number: '380001', date: '12/13/2026', time: '20:51:43', port_status: 'Open', commercial_vehicle_lanes: { standard_lanes: lane('no delay', '5') }, passenger_vehicle_lanes: { standard_lanes: lane('no delay', '0', 'At 8:00 pm EST') } } as Port;
    expect(when(p)).toBe(Date.parse('2026-12-13T20:00:00-05:00'));
    p.passenger_vehicle_lanes.standard_lanes.update_time = 'At 12:15 am EST';
    expect(when(p)).toBe(Date.parse('2026-12-13T00:15:00-05:00'));
  });
});

import { afterEach, describe, expect, it, vi } from 'vitest';
import { nextOccurrence } from './next-occurrence.js';

const at = (iso: string) => new Date(iso);
const next = (
  reminders: Parameters<typeof nextOccurrence>[0],
  timeZone: string,
  after: string,
) => nextOccurrence(reminders, timeZone, at(after))?.at.toISOString() ?? null;

describe('nextOccurrence', () => {
  afterEach(() => void vi.useRealTimers());

  it('returns the earliest time still to come today, in the patient’s time zone', () => {
    const reminders = [{ time: '19:30' }, { time: '07:30' }, { time: '12:00' }];
    // 08:00 in Vienna
    expect(next(reminders, 'Europe/Vienna', '2026-12-22T07:00:00Z')).toBe(
      '2026-12-22T11:00:00.000Z',
    );
  });

  it('moves on to tomorrow after the last time of the day', () => {
    expect(
      next([{ time: '07:30' }], 'Europe/Vienna', '2026-12-22T20:00:00Z'),
    ).toBe('2026-12-23T06:30:00.000Z');
  });

  it('is strictly later than the given moment, so a reminder is not sent twice', () => {
    expect(
      next([{ time: '07:30' }], 'Europe/Vienna', '2026-12-22T06:30:00Z'),
    ).toBe('2026-12-23T06:30:00.000Z');
  });

  it('uses the local date when it differs from the UTC date', () => {
    // 00:10 on the 23rd in Madrid, still the 22nd in UTC
    expect(
      next([{ time: '00:30' }], 'Europe/Madrid', '2026-12-22T23:10:00Z'),
    ).toBe('2026-12-22T23:30:00.000Z');
  });

  it('keeps the local time when the clocks change', () => {
    // Clocks go forward in the night to 2027-03-28
    expect(
      next([{ time: '08:00' }], 'Europe/Vienna', '2027-03-27T12:00:00Z'),
    ).toBe('2027-03-28T06:00:00.000Z');
  });

  it('still reminds on the day a local time does not exist', () => {
    // 02:30 is skipped on 2027-03-28 and becomes 03:30 summer time
    expect(
      next([{ time: '02:30' }], 'Europe/Vienna', '2027-03-27T12:00:00Z'),
    ).toBe('2027-03-28T01:30:00.000Z');
  });

  it.each(['2027-10-31T00:30:00Z', '2027-10-31T01:15:00Z'])(
    'reminds once on the day a local time happens twice, with the clock at %s',
    (now) => {
      vi.setSystemTime(now);
      // 02:30 happens at 00:30Z and again at 01:30Z on 2027-10-31
      const reminders = [{ time: '02:30' }];
      expect(next(reminders, 'Europe/Vienna', '2027-10-30T12:00:00Z')).toBe(
        '2027-10-31T00:30:00.000Z',
      );
      expect(next(reminders, 'Europe/Vienna', '2027-10-31T00:30:00Z')).toBe(
        '2027-11-01T01:30:00.000Z',
      );
    },
  );

  it('waits for the from date', () => {
    expect(
      next(
        [{ time: '13:00', from: '2027-01-10' }],
        'Europe/Vienna',
        '2026-12-22T07:00:00Z',
      ),
    ).toBe('2027-01-10T12:00:00.000Z');
  });

  it('includes the until date and stops after it', () => {
    const reminders = [{ time: '13:00', until: '2026-12-24' }];
    expect(next(reminders, 'Europe/Vienna', '2026-12-23T12:00:00Z')).toBe(
      '2026-12-24T12:00:00.000Z',
    );
    expect(next(reminders, 'Europe/Vienna', '2026-12-24T12:00:00Z')).toBeNull();
  });

  it('carries on with the open-ended reminders when others have ended', () => {
    const reminders = [
      { time: '08:00', until: '2026-12-22' },
      { time: '09:00' },
    ];
    expect(next(reminders, 'Europe/Vienna', '2026-12-22T12:00:00Z')).toBe(
      '2026-12-23T08:00:00.000Z',
    );
  });

  it('tells which reminder it is, as the patient set it', () => {
    // 02:30 does not exist on this date
    expect(
      nextOccurrence(
        [{ time: '08:00' }, { time: '02:30' }],
        'Europe/Vienna',
        at('2027-03-27T12:00:00Z'),
      )?.time,
    ).toBe('02:30');
  });
});

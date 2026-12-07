import { Reminder, ReminderDay, Weekday } from '@shared/models';
import { Clock, FixedClock, SystemClock } from './clock';
import {
  currentWeek,
  nextReminderAt,
  startOfWeek,
  todayInBogota,
  upcomingReminderTimes,
  toBogotaDateString,
  toBogotaDateTime,
  weekdayInBogota,
} from './bogota-time';

// 2026-12-05 is a Saturday. Bogotá is UTC-5.
const SAT_10AM = new Date('2026-12-05T10:00:00-05:00');

function reminder(overrides: Partial<Reminder> = {}): Reminder {
  return {
    id: 1,
    userId: 3,
    frequencyMinutes: 60,
    startTime: '08:00',
    endTime: '17:00',
    active: true,
    ...overrides,
  };
}

function days(...weekdays: Weekday[]): ReminderDay[] {
  return weekdays.map((weekday, index) => ({ id: index + 1, reminderId: 1, weekday }));
}

const iso = (date: Date | null) => date?.toISOString() ?? null;

describe('Clock', () => {
  it('FixedClock returns the same instant until set', () => {
    const clock: Clock = new FixedClock(SAT_10AM);
    expect(clock.now().getTime()).toBe(SAT_10AM.getTime());
    (clock as FixedClock).set('2026-01-01T00:00:00Z');
    expect(clock.now().toISOString()).toBe('2026-01-01T00:00:00.000Z');
  });

  it('SystemClock returns the real current time', () => {
    const before = Date.now();
    const now = new SystemClock().now().getTime();
    expect(now).toBeGreaterThanOrEqual(before);
    expect(now).toBeLessThanOrEqual(Date.now());
  });
});

describe('Bogotá date helpers', () => {
  it('todayInBogota / toBogotaDateString use the Bogotá calendar day, not UTC', () => {
    // 23:30 in Bogotá is already the next day in UTC.
    const lateEvening = new Date('2026-12-05T23:30:00-05:00');
    expect(lateEvening.toISOString()).toContain('2026-12-06');
    expect(todayInBogota(lateEvening)).toBe('2026-12-05');
    expect(toBogotaDateString(lateEvening)).toBe('2026-12-05');
    // 02:00 UTC is still the previous evening in Bogotá.
    expect(toBogotaDateString(new Date('2026-12-06T02:00:00Z'))).toBe('2026-12-05');
  });

  it('toBogotaDateTime returns YYYY-MM-DDTHH:mm without zone or seconds', () => {
    expect(toBogotaDateTime(new Date('2026-12-05T20:30:45Z'))).toBe('2026-12-05T15:30');
    expect(toBogotaDateTime(new Date('2026-12-06T05:00:00Z'))).toBe('2026-12-06T00:00');
    expect(toBogotaDateTime(new Date('2026-12-06T04:59:00Z'))).toBe('2026-12-05T23:59');
  });

  it('weekdayInBogota maps to the API weekday names', () => {
    expect(weekdayInBogota(SAT_10AM)).toBe('saturday');
    expect(weekdayInBogota(new Date('2026-12-07T08:00:00-05:00'))).toBe('monday');
    expect(weekdayInBogota(new Date('2026-12-06T23:59:00-05:00'))).toBe('sunday');
  });

  it('startOfWeek returns the Monday of the week', () => {
    expect(startOfWeek(SAT_10AM)).toBe('2026-11-30');
    expect(startOfWeek(new Date('2026-12-07T00:00:00-05:00'))).toBe('2026-12-07');
    expect(startOfWeek(new Date('2026-12-06T23:59:00-05:00'))).toBe('2026-11-30');
    // Crosses a year boundary: Friday 2027-01-01 belongs to the week of Monday 2026-12-28.
    expect(startOfWeek(new Date('2027-01-01T12:00:00-05:00'))).toBe('2026-12-28');
  });

  it('currentWeek returns Monday and Sunday', () => {
    expect(currentWeek(SAT_10AM)).toEqual({ startDate: '2026-11-30', endDate: '2026-12-06' });
    expect(currentWeek(new Date('2027-01-01T12:00:00-05:00'))).toEqual({
      startDate: '2026-12-28',
      endDate: '2027-01-03',
    });
  });
});

describe('nextReminderAt', () => {
  it('returns the next slot of today, strictly after now', () => {
    // Saturday 10:00 → alerts at 08:00, 09:00, 10:00, 11:00 ... so the next is 11:00.
    expect(iso(nextReminderAt(reminder(), days('saturday'), SAT_10AM))).toBe(
      new Date('2026-12-05T11:00:00-05:00').toISOString(),
    );
    // Between slots.
    expect(
      iso(nextReminderAt(reminder(), days('saturday'), new Date('2026-12-05T10:20:00-05:00'))),
    ).toBe(new Date('2026-12-05T11:00:00-05:00').toISOString());
  });

  it('returns the first slot when now is before the start time', () => {
    expect(
      iso(nextReminderAt(reminder(), days('saturday'), new Date('2026-12-05T06:00:00-05:00'))),
    ).toBe(new Date('2026-12-05T08:00:00-05:00').toISOString());
  });

  it('does not alert at endTime: the last slot is the last one before it', () => {
    // Slots: 08:00 ... 16:00 (17:00 is excluded). At 16:00 sharp the next day applies.
    expect(
      iso(
        nextReminderAt(
          reminder(),
          days('saturday', 'monday'),
          new Date('2026-12-05T16:00:00-05:00'),
        ),
      ),
    ).toBe(new Date('2026-12-07T08:00:00-05:00').toISOString());
  });

  it('moves to the next matching weekday after today', () => {
    // Saturday evening, reminder on Monday and Wednesday → Monday 08:00.
    expect(
      iso(
        nextReminderAt(
          reminder(),
          days('monday', 'wednesday'),
          new Date('2026-12-05T18:00:00-05:00'),
        ),
      ),
    ).toBe(new Date('2026-12-07T08:00:00-05:00').toISOString());
  });

  it("wraps the week: a reminder only on today's weekday, already finished, fires next week", () => {
    expect(
      iso(nextReminderAt(reminder(), days('saturday'), new Date('2026-12-05T18:00:00-05:00'))),
    ).toBe(new Date('2026-12-12T08:00:00-05:00').toISOString());
  });

  it('wraps from Sunday night to Monday of the following week', () => {
    expect(
      iso(nextReminderAt(reminder(), days('monday'), new Date('2026-12-06T23:30:00-05:00'))),
    ).toBe(new Date('2026-12-07T08:00:00-05:00').toISOString());
  });

  it('uses Bogotá weekday even when UTC is already the next day', () => {
    // Saturday 21:00 in Bogotá = Sunday 02:00 UTC. A Sunday reminder must fire on Sunday Bogotá time.
    expect(
      iso(nextReminderAt(reminder(), days('sunday'), new Date('2026-12-05T21:00:00-05:00'))),
    ).toBe(new Date('2026-12-06T08:00:00-05:00').toISOString());
  });

  it('respects frequencies that do not divide the range evenly', () => {
    const r = reminder({ startTime: '08:00', endTime: '09:00', frequencyMinutes: 45 });
    // Slots 08:00 and 08:45.
    expect(iso(nextReminderAt(r, days('saturday'), new Date('2026-12-05T08:10:00-05:00')))).toBe(
      new Date('2026-12-05T08:45:00-05:00').toISOString(),
    );
    expect(iso(nextReminderAt(r, days('saturday'), new Date('2026-12-05T08:45:00-05:00')))).toBe(
      new Date('2026-12-12T08:00:00-05:00').toISOString(),
    );
  });

  it('returns null for inactive reminders, no days or an empty range', () => {
    expect(nextReminderAt(reminder({ active: false }), days('saturday'), SAT_10AM)).toBeNull();
    expect(nextReminderAt(reminder(), [], SAT_10AM)).toBeNull();
    expect(
      nextReminderAt(
        reminder({ startTime: '10:00', endTime: '10:00' }),
        days('saturday'),
        SAT_10AM,
      ),
    ).toBeNull();
  });
});

describe('upcomingReminderTimes', () => {
  const iso2 = (dates: Date[]) => dates.map((d) => d.toISOString());

  it('lists the alerts of the range on the reminder weekdays, in Bogotá time', () => {
    // Saturday 10:00 Bogotá; only Saturday and Monday, 08:00–10:00 every hour.
    const times = upcomingReminderTimes(
      reminder({ endTime: '10:00' }),
      days('saturday', 'monday'),
      SAT_10AM,
      { horizonDays: 7, maxCount: 50 },
    );
    // Today's alerts (08:00, 09:00) are past; 10:00 is not strictly after `now`.
    expect(iso2(times)).toEqual(['2026-12-07T13:00:00.000Z', '2026-12-07T14:00:00.000Z']);
  });

  it('is independent of the device time zone (UTC-5 all year)', () => {
    // 23:30 Bogotá on Saturday is already Sunday in UTC.
    const late = new Date('2026-12-05T23:30:00-05:00');
    const times = upcomingReminderTimes(
      reminder({ startTime: '23:45', endTime: '23:59', frequencyMinutes: 15 }),
      days('saturday'),
      late,
      { horizonDays: 1, maxCount: 5 },
    );
    expect(iso2(times)).toEqual(['2026-12-06T04:45:00.000Z']);
  });

  it('respects the horizon and the maximum count', () => {
    const hourly = reminder({ startTime: '08:00', endTime: '12:00' });
    const all = days('monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday');
    const oneDay = upcomingReminderTimes(hourly, all, SAT_10AM, { horizonDays: 1, maxCount: 99 });
    expect(oneDay).toHaveLength(1); // only 11:00 is left today
    const capped = upcomingReminderTimes(hourly, all, SAT_10AM, { horizonDays: 7, maxCount: 3 });
    expect(capped).toHaveLength(3);
  });

  it('matches nextReminderAt for its first alert', () => {
    const r = reminder({ frequencyMinutes: 45 });
    const d = days('monday', 'friday');
    const [first] = upcomingReminderTimes(r, d, SAT_10AM, { horizonDays: 8, maxCount: 1 });
    expect(first?.toISOString()).toBe(nextReminderAt(r, d, SAT_10AM)?.toISOString());
  });

  it('is empty for inactive reminders, no days or an empty range', () => {
    const opts = { horizonDays: 7, maxCount: 10 };
    expect(
      upcomingReminderTimes(reminder({ active: false }), days('monday'), SAT_10AM, opts),
    ).toEqual([]);
    expect(upcomingReminderTimes(reminder(), [], SAT_10AM, opts)).toEqual([]);
    expect(
      upcomingReminderTimes(
        reminder({ startTime: '10:00', endTime: '10:00' }),
        days('monday'),
        SAT_10AM,
        opts,
      ),
    ).toEqual([]);
  });
});

import type { Reminder, ReminderDay, Weekday } from '@shared/models';
import { MAX_PENDING_NOTIFICATIONS, planNativeNotifications } from './native-schedule';
import type { ScheduledReminder } from './reminders-feed';

// Monday 07:00 in Bogotá (UTC-5).
const MONDAY_7AM = new Date('2026-12-07T07:00:00-05:00');
const EVERY_DAY: Weekday[] = [
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
  'sunday',
];

function item(
  id: number,
  weekdays: Weekday[],
  overrides: Partial<Reminder> = {},
): ScheduledReminder {
  const reminder: Reminder = {
    id,
    userId: 3,
    frequencyMinutes: 60,
    startTime: '08:00',
    endTime: '11:00',
    active: true,
    ...overrides,
  };
  const days: ReminderDay[] = weekdays.map((weekday, index) => ({
    id: id * 10 + index,
    reminderId: id,
    weekday,
  }));
  return { reminder, days };
}

describe('planNativeNotifications', () => {
  it('plans the alerts of the next days for the weekdays and range of the reminder', () => {
    const plan = planNativeNotifications([item(1, ['monday', 'wednesday'])], MONDAY_7AM);
    expect(plan.map((p) => p.at.toISOString())).toEqual([
      '2026-12-07T13:00:00.000Z', // Mon 08:00 Bogotá
      '2026-12-07T14:00:00.000Z',
      '2026-12-07T15:00:00.000Z',
      '2026-12-09T13:00:00.000Z', // Wed 08:00
      '2026-12-09T14:00:00.000Z',
      '2026-12-09T15:00:00.000Z',
    ]);
  });

  it('skips the alerts of today that already passed', () => {
    const plan = planNativeNotifications(
      [item(1, ['monday'])],
      new Date('2026-12-07T09:30:00-05:00'),
    );
    expect(plan.map((p) => p.at.toISOString()).slice(0, 1)).toEqual(['2026-12-07T15:00:00.000Z']);
    expect(plan).toHaveLength(1);
  });

  it('stays inside the planning horizon of 7 days', () => {
    const plan = planNativeNotifications([item(1, EVERY_DAY)], MONDAY_7AM);
    expect(plan).toHaveLength(7 * 3);
    const last = plan[plan.length - 1].at;
    expect(last.toISOString()).toBe('2026-12-13T15:00:00.000Z');
  });

  it('never exceeds the iOS limit of 64 pending notifications', () => {
    const busy = item(1, EVERY_DAY, { frequencyMinutes: 15, startTime: '06:00', endTime: '22:00' });
    const plan = planNativeNotifications([busy], MONDAY_7AM);
    expect(plan).toHaveLength(MAX_PENDING_NOTIFICATIONS);
    // The 64 earliest ones, in order.
    const times = plan.map((p) => p.at.getTime());
    expect(times).toEqual([...times].sort((a, b) => a - b));
  });

  it('shares the budget among all active reminders', () => {
    const busy = item(1, EVERY_DAY, { frequencyMinutes: 15, startTime: '06:00', endTime: '22:00' });
    const other = item(2, EVERY_DAY, {
      frequencyMinutes: 15,
      startTime: '06:00',
      endTime: '22:00',
    });
    const plan = planNativeNotifications([busy, other], MONDAY_7AM);
    expect(plan).toHaveLength(64);
    expect(plan.filter((p) => p.reminderId === 1)).toHaveLength(32);
    expect(plan.filter((p) => p.reminderId === 2)).toHaveLength(32);
  });

  it('gives the unused share of a small reminder to the busy ones', () => {
    const busy = item(1, EVERY_DAY, { frequencyMinutes: 15, startTime: '06:00', endTime: '22:00' });
    const small = item(2, ['monday'], { startTime: '08:00', endTime: '09:00' });
    const plan = planNativeNotifications([busy, small], MONDAY_7AM);
    expect(plan).toHaveLength(64);
    expect(plan.filter((p) => p.reminderId === 2)).toHaveLength(1);
    expect(plan.filter((p) => p.reminderId === 1)).toHaveLength(63);
  });

  it('honors a custom limit', () => {
    expect(planNativeNotifications([item(1, EVERY_DAY)], MONDAY_7AM, 5)).toHaveLength(5);
  });

  it('uses unique integer ids', () => {
    const plan = planNativeNotifications(
      [item(1, EVERY_DAY, { frequencyMinutes: 15 }), item(7, EVERY_DAY, { frequencyMinutes: 15 })],
      MONDAY_7AM,
    );
    const ids = plan.map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.every((id) => Number.isInteger(id) && id < 2 ** 31)).toBe(true);
  });

  it('plans nothing without reminders, inactive ones or days', () => {
    expect(planNativeNotifications([], MONDAY_7AM)).toEqual([]);
    expect(planNativeNotifications([item(1, ['monday'], { active: false })], MONDAY_7AM)).toEqual(
      [],
    );
    expect(planNativeNotifications([item(1, [])], MONDAY_7AM)).toEqual([]);
  });
});

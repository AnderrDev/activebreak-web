import type { ReminderDay, Weekday } from '@shared/models';
import { diffReminderDays, sortDays } from './reminder-days-diff';

const day = (id: number, weekday: Weekday): ReminderDay => ({ id, reminderId: 5, weekday });

describe('diffReminderDays', () => {
  it('adds everything when nothing is saved', () => {
    expect(diffReminderDays([], ['friday', 'monday'])).toEqual({
      toRemove: [],
      toAdd: ['monday', 'friday'],
    });
  });

  it('removes the unselected days and adds the new ones', () => {
    const current = [day(1, 'monday'), day(2, 'wednesday'), day(3, 'friday')];
    expect(diffReminderDays(current, ['wednesday', 'saturday'])).toEqual({
      toRemove: [day(1, 'monday'), day(3, 'friday')],
      toAdd: ['saturday'],
    });
  });

  it('does nothing when the selection is the same', () => {
    const current = [day(1, 'monday'), day(2, 'tuesday')];
    expect(diffReminderDays(current, ['tuesday', 'monday'])).toEqual({ toRemove: [], toAdd: [] });
  });

  it('sorts days by week order', () => {
    expect(sortDays([day(1, 'sunday'), day(2, 'monday'), day(3, 'wednesday')])).toEqual([
      day(2, 'monday'),
      day(3, 'wednesday'),
      day(1, 'sunday'),
    ]);
  });
});

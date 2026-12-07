import { WEEKDAYS } from '@shared/models/enums';
import type { ReminderDay, Weekday } from '@shared/models';

/** What must change in the API so the saved days match the selection. */
export interface ReminderDaysDiff {
  /** Saved days that are no longer selected (one `DELETE /reminder-days/:id` each). */
  toRemove: ReminderDay[];
  /** Selected weekdays not saved yet (one bulk `POST /reminder-days`), in week order. */
  toAdd: Weekday[];
}

/** There is no `PUT` for days: compare the saved ones with the selection (guide §12.3). */
export function diffReminderDays(
  current: readonly ReminderDay[],
  selected: readonly Weekday[],
): ReminderDaysDiff {
  const wanted = new Set(selected);
  const saved = new Set(current.map((day) => day.weekday));
  return {
    toRemove: current.filter((day) => !wanted.has(day.weekday)),
    toAdd: WEEKDAYS.filter((weekday) => wanted.has(weekday) && !saved.has(weekday)),
  };
}

/** Days sorted by week order (the API returns them by creation order). */
export function sortDays(days: readonly ReminderDay[]): ReminderDay[] {
  return [...days].sort((a, b) => WEEKDAYS.indexOf(a.weekday) - WEEKDAYS.indexOf(b.weekday));
}

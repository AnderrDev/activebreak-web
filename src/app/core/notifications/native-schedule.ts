import { upcomingReminderTimes } from '../time/bogota-time';
import type { ScheduledReminder } from './reminders-feed';

/** iOS keeps at most 64 pending local notifications; Android has no such limit but we match it. */
export const MAX_PENDING_NOTIFICATIONS = 64;
/** How many days ahead notifications are planned (they are replanned whenever the app opens). */
export const PLANNING_HORIZON_DAYS = 7;
/** Ids are `reminderId * ID_STRIDE + slot`; the stride must exceed the pending limit. */
const ID_STRIDE = 100;

export interface PlannedNotification {
  /** 32-bit integer id (Android requires it); unique per reminder and slot. */
  id: number;
  reminderId: number;
  at: Date;
}

/**
 * Chooses which alerts to hand to the OS: the upcoming ones of every active reminder, at most
 * `limit` in total. The budget is shared round-robin (first alert of each reminder, then the second
 * of each...), so a 15-minute reminder cannot starve a daily one; a reminder with fewer alerts than
 * its share leaves the rest to the others. Result sorted by time.
 */
export function planNativeNotifications(
  items: readonly ScheduledReminder[],
  now: Date,
  limit: number = MAX_PENDING_NOTIFICATIONS,
  horizonDays: number = PLANNING_HORIZON_DAYS,
): PlannedNotification[] {
  const cap = Math.min(limit, ID_STRIDE);
  const queues = items.map(({ reminder, days }) => ({
    reminderId: reminder.id,
    times: upcomingReminderTimes(reminder, days, now, { horizonDays, maxCount: cap }),
  }));

  const planned: PlannedNotification[] = [];
  for (let slot = 0; planned.length < cap; slot += 1) {
    let added = false;
    for (const { reminderId, times } of queues) {
      const at = times[slot];
      if (at === undefined || planned.length >= cap) continue;
      planned.push({ id: reminderId * ID_STRIDE + slot, reminderId, at });
      added = true;
    }
    if (!added) break;
  }
  return planned.sort((a, b) => a.at.getTime() - b.at.getTime() || a.id - b.id);
}

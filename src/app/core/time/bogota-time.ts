import { WEEKDAYS } from '@shared/models/enums';
import type { Reminder, ReminderDay, Weekday } from '@shared/models';

// America/Bogota is UTC-5 all year (no daylight saving), so «Bogotá wall time» is the instant
// shifted by -5 h read with the UTC getters. This does not depend on the browser's time zone.
const BOGOTA_OFFSET_MS = 5 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
const MINUTE_MS = 60 * 1000;

const pad = (n: number): string => String(n).padStart(2, '0');

/** Date whose UTC fields are the wall-clock fields in Bogotá. */
function wall(instant: Date): Date {
  return new Date(instant.getTime() - BOGOTA_OFFSET_MS);
}

function formatDate(wallDate: Date): string {
  return `${wallDate.getUTCFullYear()}-${pad(wallDate.getUTCMonth() + 1)}-${pad(wallDate.getUTCDate())}`;
}

/** 'YYYY-MM-DD' of the given instant in Bogotá (for goals). Never uses `toISOString()` of the local day. */
export function toBogotaDateString(instant: Date): string {
  return formatDate(wall(instant));
}

/** Today's date in Bogotá as 'YYYY-MM-DD'. Pass `clock.now()` to be testable. */
export function todayInBogota(now: Date = new Date()): string {
  return toBogotaDateString(now);
}

/** 'YYYY-MM-DDTHH:mm' in Bogotá (format of `performedAt`, no zone, no seconds). */
export function toBogotaDateTime(instant: Date): string {
  const w = wall(instant);
  return `${formatDate(w)}T${pad(w.getUTCHours())}:${pad(w.getUTCMinutes())}`;
}

/** Weekday of the instant in Bogotá. */
export function weekdayInBogota(instant: Date): Weekday {
  return WEEKDAYS[(wall(instant).getUTCDay() + 6) % 7] as Weekday;
}

/** Monday of the week that contains the instant, as 'YYYY-MM-DD' (Bogotá). */
export function startOfWeek(instant: Date = new Date()): string {
  const w = wall(instant);
  const daysSinceMonday = (w.getUTCDay() + 6) % 7;
  return formatDate(new Date(w.getTime() - daysSinceMonday * DAY_MS));
}

/** Monday and Sunday of the current week (to suggest a weekly goal). */
export function currentWeek(instant: Date = new Date()): { startDate: string; endDate: string } {
  const startDate = startOfWeek(instant);
  const monday = Date.parse(`${startDate}T00:00:00Z`);
  return { startDate, endDate: formatDate(new Date(monday + 6 * DAY_MS)) };
}

/** Minutes since midnight of an 'HH:mm' string. */
function toMinutes(time: string): number {
  const [hours = 0, minutes = 0] = time.split(':').map(Number);
  return hours * 60 + minutes;
}

/**
 * Next instant, strictly after `now`, at which `reminder` must notify, or null when it never will
 * (inactive, no days, or an empty time range). Alerts happen at start, start + f, start + 2f...
 * while they are earlier than `endTime`, only on the reminder's weekdays, in Bogotá time.
 */
export function nextReminderAt(
  reminder: Reminder,
  days: readonly ReminderDay[],
  now: Date,
): Date | null {
  if (!reminder.active || reminder.frequencyMinutes <= 0) return null;
  const weekdays = new Set(days.map((day) => day.weekday));
  if (weekdays.size === 0) return null;

  const start = toMinutes(reminder.startTime);
  const end = toMinutes(reminder.endTime);
  if (end <= start) return null;

  const nowWall = wall(now);
  const todayWallMidnight = Date.UTC(
    nowWall.getUTCFullYear(),
    nowWall.getUTCMonth(),
    nowWall.getUTCDate(),
  );

  // Today plus the next seven days always contains the next matching weekday (wraps the week).
  for (let offset = 0; offset <= 7; offset += 1) {
    const dayWallMidnight = todayWallMidnight + offset * DAY_MS;
    const weekday = WEEKDAYS[(new Date(dayWallMidnight).getUTCDay() + 6) % 7] as Weekday;
    if (!weekdays.has(weekday)) continue;
    for (let minute = start; minute < end; minute += reminder.frequencyMinutes) {
      const instant = dayWallMidnight + minute * MINUTE_MS + BOGOTA_OFFSET_MS;
      if (instant > now.getTime()) return new Date(instant);
    }
  }
  return null;
}

/**
 * Alert instants of `reminder`, strictly after `now` and within the next `horizonDays` days
 * (counting today), oldest first and at most `maxCount`. Same rules as `nextReminderAt`: weekdays of
 * the reminder, start, start + f, start + 2f... while earlier than `endTime`, Bogotá time.
 */
export function upcomingReminderTimes(
  reminder: Reminder,
  days: readonly ReminderDay[],
  now: Date,
  options: { horizonDays: number; maxCount: number },
): Date[] {
  const result: Date[] = [];
  if (!reminder.active || reminder.frequencyMinutes <= 0 || options.maxCount <= 0) return result;
  const weekdays = new Set(days.map((day) => day.weekday));
  const start = toMinutes(reminder.startTime);
  const end = toMinutes(reminder.endTime);
  if (weekdays.size === 0 || end <= start) return result;

  const nowWall = wall(now);
  const todayWallMidnight = Date.UTC(
    nowWall.getUTCFullYear(),
    nowWall.getUTCMonth(),
    nowWall.getUTCDate(),
  );
  for (let offset = 0; offset < options.horizonDays; offset += 1) {
    const dayWallMidnight = todayWallMidnight + offset * DAY_MS;
    const weekday = WEEKDAYS[(new Date(dayWallMidnight).getUTCDay() + 6) % 7] as Weekday;
    if (!weekdays.has(weekday)) continue;
    for (let minute = start; minute < end; minute += reminder.frequencyMinutes) {
      const instant = dayWallMidnight + minute * MINUTE_MS + BOGOTA_OFFSET_MS;
      if (instant <= now.getTime()) continue;
      result.push(new Date(instant));
      if (result.length >= options.maxCount) return result;
    }
  }
  return result;
}

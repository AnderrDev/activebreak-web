import {
  nextReminderAt,
  toBogotaDateString,
  toBogotaDateTime,
  weekdayInBogota,
} from '@core/time/bogota-time';
import {
  ActiveBreak,
  ActivityRecord,
  Goal,
  HealthLevel,
  Reminder,
  ReminderDay,
  WEEKDAY_LABELS,
  WEEKDAY_SHORT_LABELS,
  WEEKDAYS,
} from '@shared/models';

const DAY_MS = 24 * 60 * 60 * 1000;
const MONTHS = [
  'enero',
  'febrero',
  'marzo',
  'abril',
  'mayo',
  'junio',
  'julio',
  'agosto',
  'septiembre',
  'octubre',
  'noviembre',
  'diciembre',
];
const SHORT_MONTHS = [
  'ene',
  'feb',
  'mar',
  'abr',
  'may',
  'jun',
  'jul',
  'ago',
  'sep',
  'oct',
  'nov',
  'dic',
];

// ─── Date helpers ────────────────────────────────────────────────────────────

/** «Viernes, 5 de diciembre» for the instant, in Bogotá. */
export function formatLongDate(now: Date): string {
  const [, month = '1', day = '1'] = toBogotaDateString(now).split('-');
  return `${WEEKDAY_LABELS[weekdayInBogota(now)]}, ${Number(day)} de ${MONTHS[Number(month) - 1]}`;
}

/** «1 – 7 dic» / «24 nov – 2 dic» from 'YYYY-MM-DD' dates (no `Date`, no time zone shifts). */
export function formatShortRange(startDate: string, endDate: string): string {
  const [, startMonth = '1', startDay = '1'] = startDate.split('-');
  const [, endMonth = '1', endDay = '1'] = endDate.split('-');
  const start = `${Number(startDay)} ${SHORT_MONTHS[Number(startMonth) - 1]}`;
  const end = `${Number(endDay)} ${SHORT_MONTHS[Number(endMonth) - 1]}`;
  if (startMonth !== endMonth) return `${start} – ${end}`;
  return startDay === endDay ? end : `${Number(startDay)} – ${end}`;
}

/** First word of the name, for the greeting. */
export function firstName(name: string | undefined): string {
  return name?.trim().split(/\s+/)[0] ?? '';
}

// ─── Goal of the week ────────────────────────────────────────────────────────

/**
 * The goal to highlight: the active goal that contains today (in progress or already completed,
 * so a met goal is shown instead of inviting the user to create an overlapping one). Otherwise an
 * active goal in progress. The status comes from the API; nothing is calculated here.
 */
export function pickCurrentGoal(goals: readonly Goal[], today: string): Goal | null {
  const active = goals.filter((goal) => goal.active && goal.status !== 'expired');
  return (
    active.find((goal) => goal.startDate <= today && today <= goal.endDate) ??
    active.find((goal) => goal.status === 'in_progress') ??
    null
  );
}

/** «faltan 3 pausas completadas» / «falta 1 pausa completada» / «¡meta alcanzada!». */
export function remainingText(goal: Pick<Goal, 'targetBreaks' | 'completedBreaks'>): string {
  const left = goal.targetBreaks - goal.completedBreaks;
  if (left <= 0) return 'meta alcanzada';
  return left === 1 ? 'falta 1 pausa completada' : `faltan ${left} pausas completadas`;
}

// ─── Next reminder ───────────────────────────────────────────────────────────

export interface NextReminder {
  reminder: Reminder;
  days: ReminderDay[];
  at: Date;
}

/** The reminder that will notify first, among all the reminders with their days. */
export function pickNextReminder(
  reminders: readonly Reminder[],
  daysByReminder: Readonly<Record<number, readonly ReminderDay[]>>,
  now: Date,
): NextReminder | null {
  let best: NextReminder | null = null;
  for (const reminder of reminders) {
    const days = [...(daysByReminder[reminder.id] ?? [])];
    const at = nextReminderAt(reminder, days, now);
    if (at !== null && (best === null || at < best.at)) best = { reminder, days, at };
  }
  return best;
}

/** «Hoy», «Mañana» or the weekday («Lunes») of the instant, relative to `now` in Bogotá. */
export function dayLabel(at: Date, now: Date): string {
  const day = toBogotaDateString(at);
  const today = toBogotaDateString(now);
  if (day === today) return 'Hoy';
  if (day === toBogotaDateString(new Date(now.getTime() + DAY_MS))) return 'Mañana';
  return WEEKDAY_LABELS[weekdayInBogota(at)];
}

/** Days of a reminder as «L a V», «L, X, V» or «Todos los días». */
export function formatWeekdays(days: readonly Pick<ReminderDay, 'weekday'>[]): string {
  const indexes = [...new Set(days.map((day) => WEEKDAYS.indexOf(day.weekday)))].sort(
    (a, b) => a - b,
  );
  if (indexes.length === 0) return 'Sin días';
  if (indexes.length === 7) return 'Todos los días';
  const label = (index: number): string => WEEKDAY_SHORT_LABELS[WEEKDAYS[index]!];

  // Runs of three or more consecutive days collapse into «L a V».
  const parts: string[] = [];
  for (let i = 0; i < indexes.length;) {
    let j = i;
    while (j + 1 < indexes.length && indexes[j + 1] === indexes[j]! + 1) j += 1;
    if (j - i >= 2) {
      parts.push(`${label(indexes[i]!)} a ${label(indexes[j]!)}`);
    } else {
      for (let k = i; k <= j; k += 1) parts.push(label(indexes[k]!));
    }
    i = j + 1;
  }
  return parts.join(', ');
}

// ─── Today and recent activity ───────────────────────────────────────────────

export interface TodayTotals {
  /** Records of today (completed or not). */
  records: number;
  completed: number;
  /** Sum of `actualDurationMinutes` of today's records. */
  minutes: number;
}

/** Totals of the records performed today (Bogotá). */
export function todayTotals(records: readonly ActivityRecord[], today: string): TodayTotals {
  const ofToday = records.filter(
    (record) => toBogotaDateString(new Date(record.performedAt)) === today,
  );
  return {
    records: ofToday.length,
    completed: ofToday.filter((record) => record.completed).length,
    minutes: ofToday.reduce((sum, record) => sum + record.actualDurationMinutes, 0),
  };
}

export interface RecentActivity {
  id: number;
  name: string;
  completed: boolean;
  /** «Hoy 09:30», «Ayer 16:00» or «03/12 15:30». */
  when: string;
  minutes: number;
}

/** The latest `limit` records (newest first) with the break name and a friendly date. */
export function recentActivity(
  records: readonly ActivityRecord[],
  names: ReadonlyMap<number, string>,
  now: Date,
  limit = 3,
): RecentActivity[] {
  const today = toBogotaDateString(now);
  const yesterday = toBogotaDateString(new Date(now.getTime() - DAY_MS));
  return [...records]
    .sort((a, b) => Date.parse(b.performedAt) - Date.parse(a.performedAt))
    .slice(0, limit)
    .map((record) => {
      const [date = '', time = ''] = toBogotaDateTime(new Date(record.performedAt)).split('T');
      const [, month = '', day = ''] = date.split('-');
      const dayText = date === today ? 'Hoy' : date === yesterday ? 'Ayer' : `${day}/${month}`;
      return {
        id: record.id,
        name: names.get(record.breakId) ?? 'Pausa',
        completed: record.completed,
        when: `${dayText} ${time}`,
        minutes: record.actualDurationMinutes,
      };
    });
}

// ─── Suggested break ─────────────────────────────────────────────────────────

/** Active breaks that match the user's level (low → low, medium → medium, high → high), or all. */
export function suggestionCandidates(
  breaks: readonly ActiveBreak[],
  level: HealthLevel | undefined,
): ActiveBreak[] {
  const active = breaks.filter((item) => item.active);
  const matching = level ? active.filter((item) => item.intensity === level) : [];
  return matching.length > 0 ? matching : active;
}

/** Candidate number `offset` (wraps around), or null when the catalog is empty. */
export function pickSuggestion(
  breaks: readonly ActiveBreak[],
  level: HealthLevel | undefined,
  offset = 0,
): ActiveBreak | null {
  const candidates = suggestionCandidates(breaks, level);
  return candidates.length === 0 ? null : (candidates[offset % candidates.length] ?? null);
}

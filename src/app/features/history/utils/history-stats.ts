import { toBogotaDateString } from '@core/time/bogota-time';
import { ActivityRecord } from '@shared/models';

export type HistoryRange = '7d' | '30d' | 'all';

export interface HistoryStats {
  /** Records inside the range. */
  total: number;
  completed: number;
  /** Rounded 0-100; 0 when there are no records. */
  completedPercentage: number;
  /** Sum of `actualDurationMinutes`. */
  minutes: number;
  /** Distinct Bogotá days with at least one record. */
  activeDays: number;
  /** Days of the range (7, 30, or since the first record for «Todo»; 0 without records). */
  rangeDays: number;
}

const DAY_MS = 24 * 60 * 60 * 1000;
const RANGE_DAYS: Record<Exclude<HistoryRange, 'all'>, number> = { '7d': 7, '30d': 30 };

function dayNumber(date: string): number {
  return Math.floor(Date.parse(`${date}T00:00:00Z`) / DAY_MS);
}

/** Bogotá calendar day ('YYYY-MM-DD') of a record. */
export function recordDay(record: Pick<ActivityRecord, 'performedAt'>): string {
  return toBogotaDateString(new Date(record.performedAt));
}

/** First day of the range, as 'YYYY-MM-DD' (today and the previous N-1 days). Null for «Todo». */
export function rangeStart(range: HistoryRange, today: string): string | null {
  if (range === 'all') return null;
  const start = new Date((dayNumber(today) - (RANGE_DAYS[range] - 1)) * DAY_MS);
  return start.toISOString().slice(0, 10);
}

/** Records of the range, in Bogotá calendar days: «7 días» is today plus the 6 previous days. */
export function filterByRange(
  records: readonly ActivityRecord[],
  range: HistoryRange,
  today: string,
): ActivityRecord[] {
  const start = rangeStart(range, today);
  return start === null ? [...records] : records.filter((record) => recordDay(record) >= start);
}

/** The four statistics of the screen for the records of a range (already filtered). */
export function computeStats(
  records: readonly ActivityRecord[],
  range: HistoryRange,
  today: string,
): HistoryStats {
  const days = records.map(recordDay);
  const completed = records.filter((record) => record.completed).length;
  const first = days.reduce<string | null>(
    (min, day) => (min === null || day < min ? day : min),
    null,
  );
  return {
    total: records.length,
    completed,
    completedPercentage: records.length === 0 ? 0 : Math.round((completed / records.length) * 100),
    minutes: records.reduce((sum, record) => sum + record.actualDurationMinutes, 0),
    activeDays: new Set(days).size,
    rangeDays:
      range === 'all'
        ? first === null
          ? 0
          : Math.max(1, dayNumber(today) - dayNumber(first) + 1)
        : RANGE_DAYS[range],
  };
}

export interface DayGroup {
  /** Bogotá calendar day, 'YYYY-MM-DD'. */
  day: string;
  /** «Hoy», «Ayer» or «viernes 4 de diciembre» (styled uppercase by the screen). */
  label: string;
  records: ActivityRecord[];
}

const DAY_LABEL = new Intl.DateTimeFormat('es-CO', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  timeZone: 'UTC',
});

/** Label of a Bogotá calendar day relative to `today`. */
export function dayLabel(day: string, today: string): string {
  if (day === today) return 'Hoy';
  if (dayNumber(day) === dayNumber(today) - 1) return 'Ayer';
  return DAY_LABEL.format(new Date(`${day}T12:00:00Z`)).replace(',', '');
}

/** Groups records (already sorted newest first) by Bogotá day, keeping that order. */
export function groupByDay(records: readonly ActivityRecord[], today: string): DayGroup[] {
  const groups: DayGroup[] = [];
  for (const record of records) {
    const day = recordDay(record);
    const last = groups[groups.length - 1];
    if (last?.day === day) last.records.push(record);
    else groups.push({ day, label: dayLabel(day, today), records: [record] });
  }
  return groups;
}

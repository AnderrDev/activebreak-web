import { Goal } from '@shared/models';

const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

interface DateParts {
  year: string;
  month: string;
  day: number;
}

function parts(date: string): DateParts {
  const [year = '', month = '1', day = '1'] = date.split('-');
  return { year, month: MONTHS[Number(month) - 1] ?? '', day: Number(day) };
}

/**
 * Compact range of a goal from its 'YYYY-MM-DD' dates (no `Date`, so no time zone shifts):
 * «1 – 7 dic 2026», «24 nov – 2 dic 2026» or «30 dic 2026 – 5 ene 2027».
 */
export function formatGoalRange(startDate: string, endDate: string): string {
  const start = parts(startDate);
  const end = parts(endDate);
  if (start.year !== end.year) {
    return `${start.day} ${start.month} ${start.year} – ${end.day} ${end.month} ${end.year}`;
  }
  if (start.month !== end.month) {
    return `${start.day} ${start.month} – ${end.day} ${end.month} ${end.year}`;
  }
  return start.day === end.day
    ? `${start.day} ${start.month} ${start.year}`
    : `${start.day} – ${end.day} ${end.month} ${end.year}`;
}

/** Only goals in progress can be edited; the API answers 409 to the rest. */
export function canEditGoal(goal: Pick<Goal, 'status' | 'active'>): boolean {
  return goal.active && goal.status === 'in_progress';
}

/** «1 pausa completada» / «10 pausas completadas». */
export function goalTitle(targetBreaks: number): string {
  return `${targetBreaks} ${targetBreaks === 1 ? 'pausa completada' : 'pausas completadas'}`;
}

/** Card title: «Meta: 1 pausa» / «Meta: 5 pausas» (it names the target, not the progress). */
export function goalCardTitle(targetBreaks: number): string {
  return `Meta: ${targetBreaks} ${targetBreaks === 1 ? 'pausa' : 'pausas'}`;
}

/** Progress line: «1 completada · 100 %» / «3 completadas · 60 %». */
export function goalProgressText(completedBreaks: number, percentage: number): string {
  return `${completedBreaks} ${completedBreaks === 1 ? 'completada' : 'completadas'} · ${percentage} %`;
}

import { WEEKDAYS, WEEKDAY_LABELS } from '@shared/models';
import type { Weekday } from '@shared/models';

/**
 * Human text of a set of weekdays: «Lunes a viernes», «Martes y jueves», «Sábado»,
 * «Lunes, miércoles y viernes», «Todos los días». Three or more consecutive days read as a range.
 */
export function describeDays(weekdays: readonly Weekday[]): string {
  const indexes = WEEKDAYS.map((weekday, index) =>
    weekdays.includes(weekday) ? index : -1,
  ).filter((index) => index >= 0);
  if (indexes.length === 0) return 'Sin días';
  if (indexes.length === 7) return 'Todos los días';

  const lower = (index: number): string => WEEKDAY_LABELS[WEEKDAYS[index]].toLowerCase();
  const first = indexes[0];
  const last = indexes[indexes.length - 1];
  let text: string;
  if (indexes.length >= 3 && last - first === indexes.length - 1) {
    text = `${lower(first)} a ${lower(last)}`;
  } else {
    const names = indexes.map(lower);
    text =
      names.length === 1
        ? names[0]
        : `${names.slice(0, -1).join(', ')} y ${names[names.length - 1]}`;
  }
  return text.charAt(0).toUpperCase() + text.slice(1);
}

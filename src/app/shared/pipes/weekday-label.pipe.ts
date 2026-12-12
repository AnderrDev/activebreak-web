import { Pipe, PipeTransform } from '@angular/core';
import { Weekday, WEEKDAY_LABELS, WEEKDAY_SHORT_LABELS } from '../models';

/** `'monday'` → «Lunes»; with `'short'` → «L». */
@Pipe({ name: 'weekdayLabel' })
export class WeekdayLabelPipe implements PipeTransform {
  transform(value: Weekday | null | undefined, format: 'long' | 'short' = 'long'): string {
    if (!value) return '';
    return format === 'short' ? WEEKDAY_SHORT_LABELS[value] : WEEKDAY_LABELS[value];
  }
}

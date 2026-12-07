import { Pipe, PipeTransform } from '@angular/core';
import { HEALTH_LEVEL_LABELS, HealthLevel } from '../models';

/** `'medium'` → «Medio». */
@Pipe({ name: 'healthLevelLabel' })
export class HealthLevelLabelPipe implements PipeTransform {
  transform(value: HealthLevel | null | undefined): string {
    return value ? HEALTH_LEVEL_LABELS[value] : '';
  }
}

import { Pipe, PipeTransform } from '@angular/core';
import { GOAL_STATUS_LABELS, GoalStatus } from '../models';
import { BadgeVariant } from '../ui/badge/badge-variant';

const VARIANTS: Record<GoalStatus, BadgeVariant> = {
  in_progress: 'primary-subtle',
  completed: 'success',
  expired: 'secondary-subtle',
};

/** `'expired'` → «Vencida». */
@Pipe({ name: 'goalStatusLabel' })
export class GoalStatusLabelPipe implements PipeTransform {
  transform(value: GoalStatus | null | undefined): string {
    return value ? GOAL_STATUS_LABELS[value] : '';
  }
}

/** `'expired'` → `'secondary-subtle'` (badge color). */
@Pipe({ name: 'goalStatusVariant' })
export class GoalStatusVariantPipe implements PipeTransform {
  transform(value: GoalStatus | null | undefined): BadgeVariant {
    return value ? VARIANTS[value] : 'secondary-subtle';
  }
}

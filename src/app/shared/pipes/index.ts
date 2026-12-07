import { GoalStatusLabelPipe, GoalStatusVariantPipe } from './goal-status.pipes';
import { HealthLevelLabelPipe } from './health-level-label.pipe';
import { IntensityLabelPipe, IntensityVariantPipe } from './intensity.pipes';
import { MinutesPipe } from './minutes.pipe';
import { RoleLabelPipe } from './role-label.pipe';
import { WeekdayLabelPipe } from './weekday-label.pipe';

export * from './goal-status.pipes';
export * from './health-level-label.pipe';
export * from './intensity.pipes';
export * from './minutes.pipe';
export * from './role-label.pipe';
export * from './weekday-label.pipe';

/** All label pipes, to import in one go: `imports: [...LABEL_PIPES]`. */
export const LABEL_PIPES = [
  IntensityLabelPipe,
  IntensityVariantPipe,
  GoalStatusLabelPipe,
  GoalStatusVariantPipe,
  WeekdayLabelPipe,
  HealthLevelLabelPipe,
  RoleLabelPipe,
  MinutesPipe,
] as const;

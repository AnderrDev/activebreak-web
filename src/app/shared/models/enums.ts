export type HealthLevel = 'low' | 'medium' | 'high';
export type Intensity = 'low' | 'medium' | 'high';
export type Weekday =
  'monday' | 'tuesday' | 'wednesday' | 'thursday' | 'friday' | 'saturday' | 'sunday';
export type GoalStatus = 'in_progress' | 'completed' | 'expired';
export type VideoMimeType = 'video/mp4' | 'video/webm';

export const HEALTH_LEVELS: readonly HealthLevel[] = ['low', 'medium', 'high'];
export const INTENSITIES: readonly Intensity[] = ['low', 'medium', 'high'];
export const GOAL_STATUSES: readonly GoalStatus[] = ['in_progress', 'completed', 'expired'];
export const WEEKDAYS: readonly Weekday[] = [
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
  'sunday',
];

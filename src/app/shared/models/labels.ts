import { GoalStatus, HealthLevel, Intensity, Weekday } from './enums';

// Spanish labels for the enums (guide §13.3).
export const HEALTH_LEVEL_LABELS: Record<HealthLevel, string> = {
  low: 'Bajo',
  medium: 'Medio',
  high: 'Alto',
};

export const INTENSITY_LABELS: Record<Intensity, string> = {
  low: 'Baja',
  medium: 'Media',
  high: 'Alta',
};

export const GOAL_STATUS_LABELS: Record<GoalStatus, string> = {
  in_progress: 'En curso',
  completed: 'Cumplida',
  expired: 'Vencida',
};

export const WEEKDAY_LABELS: Record<Weekday, string> = {
  monday: 'Lunes',
  tuesday: 'Martes',
  wednesday: 'Miércoles',
  thursday: 'Jueves',
  friday: 'Viernes',
  saturday: 'Sábado',
  sunday: 'Domingo',
};

/** One-letter labels of the day toggles (Miércoles is «X» to avoid clashing with Martes). */
export const WEEKDAY_SHORT_LABELS: Record<Weekday, string> = {
  monday: 'L',
  tuesday: 'M',
  wednesday: 'X',
  thursday: 'J',
  friday: 'V',
  saturday: 'S',
  sunday: 'D',
};

export const ROLE_LABELS: Record<string, string> = { user: 'Usuario', admin: 'Administrador' };

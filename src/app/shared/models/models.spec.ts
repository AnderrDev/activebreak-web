import { apiErrorMessages, asApiError, isApiError } from './api-error';
import { VALIDATION } from './validation';
import { WEEKDAYS } from './enums';
import {
  GOAL_STATUS_LABELS,
  HEALTH_LEVEL_LABELS,
  INTENSITY_LABELS,
  ROLE_LABELS,
  WEEKDAY_LABELS,
  WEEKDAY_SHORT_LABELS,
} from './labels';

describe('api-error helpers', () => {
  it('isApiError recognizes the normalized shape only', () => {
    expect(isApiError({ status: 400, message: 'x', errors: [] })).toBe(true);
    expect(isApiError({ success: false, message: 'x', errors: [] })).toBe(false);
    expect(isApiError(null)).toBe(false);
    expect(isApiError('error')).toBe(false);
  });

  it('apiErrorMessages lists errors when present, otherwise the message', () => {
    expect(
      apiErrorMessages({ status: 400, message: 'Datos inválidos', errors: ['a', 'b'] }),
    ).toEqual(['a', 'b']);
    expect(apiErrorMessages({ status: 409, message: 'Ya existe', errors: [] })).toEqual([
      'Ya existe',
    ]);
  });

  it('asApiError passes ApiErrors through and wraps the rest', () => {
    const apiError = { status: 429, message: 'Espera', errors: [] };
    expect(asApiError(apiError)).toBe(apiError);
    expect(asApiError(new Error('x')).status).toBe(500);
  });
});

describe('labels and constants (guide §13)', () => {
  it('has a Spanish label for every enum value', () => {
    expect(HEALTH_LEVEL_LABELS).toEqual({ low: 'Bajo', medium: 'Medio', high: 'Alto' });
    expect(INTENSITY_LABELS).toEqual({ low: 'Baja', medium: 'Media', high: 'Alta' });
    expect(GOAL_STATUS_LABELS).toEqual({
      in_progress: 'En curso',
      completed: 'Cumplida',
      expired: 'Vencida',
    });
    expect(ROLE_LABELS).toEqual({ user: 'Usuario', admin: 'Administrador' });
    expect(Object.keys(WEEKDAY_LABELS)).toEqual([...WEEKDAYS]);
    expect(Object.keys(WEEKDAY_SHORT_LABELS)).toEqual([...WEEKDAYS]);
    expect(WEEKDAYS).toHaveLength(7);
  });

  it('VALIDATION keeps the API limits', () => {
    expect(VALIDATION.user.password.min).toBe(8);
    expect(VALIDATION.breakVideo.maxBytes).toBe(52_428_800);
    expect(VALIDATION.reminder.maxActivePerUser).toBe(3);
    expect(VALIDATION.goal.maxDays).toBe(7);
    expect(VALIDATION.activityHistory.marginOverBreakDuration).toBe(5);
    expect(VALIDATION.reminder.time.test('08:00')).toBe(true);
    expect(VALIDATION.reminder.time.test('24:00')).toBe(false);
    expect(VALIDATION.goal.date.test('2026-12-05')).toBe(true);
  });
});

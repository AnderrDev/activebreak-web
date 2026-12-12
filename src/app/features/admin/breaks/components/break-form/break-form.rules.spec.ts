import { FormControl } from '@angular/forms';
import { ActiveBreak } from '@shared/models';
import {
  breakChanges,
  breakDescriptionValidators,
  breakDurationValidators,
  breakNameValidators,
  toCreateRequest,
} from './break-form.rules';

const item: ActiveBreak = {
  id: 1,
  name: 'Estiramiento cervical',
  description: 'Gira el cuello',
  durationMinutes: 5,
  intensity: 'low',
  categoryId: 2,
  active: true,
  hasVideo: false,
};
const value = {
  name: 'Estiramiento cervical',
  description: 'Gira el cuello',
  durationMinutes: 5,
  intensity: 'low' as const,
  categoryId: 2,
  active: true,
};

function firstError(control: FormControl): string | null {
  const errors = control.errors;
  if (!errors) return null;
  const first = Object.values(errors)[0] as { message?: string } | boolean;
  return typeof first === 'object' ? (first.message ?? 'x') : 'required';
}

describe('break form rules', () => {
  it('validates the name (3-100, letters, numbers and . , ( ) -)', () => {
    const check = (text: string) => firstError(new FormControl(text, breakNameValidators()));
    expect(check('')).toBe('required');
    expect(check('Regla 20-20-20')).toBeNull();
    expect(check('Estiramiento (brazos)')).toBeNull();
    expect(check('Ab')).toBe('El nombre debe tener entre 3 y 100 caracteres.');
    expect(check('a'.repeat(101))).toBe('El nombre debe tener entre 3 y 100 caracteres.');
    expect(check('Salto #1')).toContain('solo admite');
  });

  it('validates the duration as a whole number from 1 to 30', () => {
    const check = (n: number | null) => firstError(new FormControl(n, breakDurationValidators()));
    expect(check(null)).toBe('required');
    expect(check(1)).toBeNull();
    expect(check(30)).toBeNull();
    expect(check(0)).toBe('La duración debe ser un número entero entre 1 y 30.');
    expect(check(31)).toBe('La duración debe ser un número entero entre 1 y 30.');
    expect(check(2.5)).toBe('La duración debe ser un número entero entre 1 y 30.');
  });

  it('limits the description to 1000 characters', () => {
    expect(new FormControl('a'.repeat(1000), breakDescriptionValidators()).valid).toBe(true);
    expect(new FormControl('a'.repeat(1001), breakDescriptionValidators()).invalid).toBe(true);
  });

  it('builds the create body', () => {
    expect(toCreateRequest({ ...value, name: ' Giro ', description: '' })).toEqual({
      name: 'Giro',
      durationMinutes: 5,
      intensity: 'low',
      categoryId: 2,
      active: true,
    });
  });

  it('sends only what changed on update', () => {
    expect(breakChanges(item, value)).toEqual({});
    expect(breakChanges(item, { ...value, durationMinutes: 8, intensity: 'high' })).toEqual({
      durationMinutes: 8,
      intensity: 'high',
    });
    expect(breakChanges(item, { ...value, categoryId: 3, active: false })).toEqual({
      categoryId: 3,
      active: false,
    });
  });
});

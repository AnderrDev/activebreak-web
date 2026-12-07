import { FormControl } from '@angular/forms';
import { BreakCategory } from '@shared/models';
import {
  categoryChanges,
  categoryDescriptionValidators,
  categoryNameValidators,
  toCreateRequest,
} from './category-form.rules';

const category: BreakCategory = {
  id: 1,
  name: 'Cuello',
  description: 'Zona cervical',
  active: true,
};

function nameError(value: string): string | null {
  const control = new FormControl(value, categoryNameValidators());
  const errors = control.errors;
  if (!errors) return null;
  const first = Object.values(errors)[0] as { message?: string } | boolean;
  return typeof first === 'object' ? (first.message ?? 'x') : 'required';
}

describe('category form rules', () => {
  it('requires the name', () => {
    expect(nameError('')).toBe('required');
  });

  it('accepts letters, spaces and hyphens (3-60)', () => {
    expect(nameError('Muñecas')).toBeNull();
    expect(nameError('Parte-superior')).toBeNull();
    expect(nameError('Parte superior')).toBeNull();
  });

  it('rejects too short, too long and invalid characters', () => {
    expect(nameError('Ab')).toBe('El nombre debe tener entre 3 y 60 caracteres.');
    expect(nameError('a'.repeat(61))).toBe('El nombre debe tener entre 3 y 60 caracteres.');
    expect(nameError('Cuello 2')).toBe('El nombre solo admite letras, espacios y guiones.');
    expect(nameError('Cuello  doble')).toBe('El nombre solo admite letras, espacios y guiones.');
  });

  it('limits the description to 500 characters', () => {
    const ok = new FormControl('a'.repeat(500), categoryDescriptionValidators());
    const long = new FormControl('a'.repeat(501), categoryDescriptionValidators());
    expect(ok.valid).toBe(true);
    expect(long.errors).toHaveProperty('maxlength');
  });

  it('builds the create body without an empty description', () => {
    expect(toCreateRequest({ name: ' Espalda ', description: '  ', active: true })).toEqual({
      name: 'Espalda',
      active: true,
    });
    expect(toCreateRequest({ name: 'Espalda', description: 'Lumbar', active: false })).toEqual({
      name: 'Espalda',
      description: 'Lumbar',
      active: false,
    });
  });

  it('sends only the fields that changed on update', () => {
    const same = { name: 'Cuello', description: 'Zona cervical', active: true };
    expect(categoryChanges(category, same)).toEqual({});
    expect(categoryChanges(category, { ...same, name: 'Cuello alto' })).toEqual({
      name: 'Cuello alto',
    });
    expect(categoryChanges(category, { ...same, description: '', active: false })).toEqual({
      description: '',
      active: false,
    });
  });
});

import { AbstractControl, ValidationErrors, ValidatorFn, Validators } from '@angular/forms';
import { textValidator } from '@shared/forms';
import {
  ActiveBreak,
  ActiveBreakCreateRequest,
  ActiveBreakUpdateRequest,
  Intensity,
  VALIDATION,
} from '@shared/models';

export interface BreakFormValue {
  name: string;
  description: string;
  durationMinutes: number | null;
  intensity: Intensity;
  categoryId: number | null;
  active: boolean;
}

/** Name rules of the API (guide §13.1): 3-100, letters, numbers, spaces and `. , ( ) -`. */
export function breakNameValidators(): ValidatorFn[] {
  return [
    Validators.required,
    textValidator(
      'name',
      VALIDATION.activeBreak.name,
      'El nombre',
      'El nombre solo admite letras, números, espacios y los signos . , ( ) -',
    ),
  ];
}

export function breakDescriptionValidators(): ValidatorFn[] {
  return [Validators.maxLength(VALIDATION.activeBreak.description.max)];
}

/** Whole number from 1 to 30 (empty is left to `Validators.required`). */
export function durationValidator(): ValidatorFn {
  const { min, max } = VALIDATION.activeBreak.durationMinutes;
  return (control: AbstractControl): ValidationErrors | null => {
    const value = control.value as unknown;
    if (value === null || value === undefined || value === '') return null;
    const minutes = Number(value);
    return Number.isInteger(minutes) && minutes >= min && minutes <= max
      ? null
      : { duration: { message: `La duración debe ser un número entero entre ${min} y ${max}.` } };
  };
}

export function breakDurationValidators(): ValidatorFn[] {
  return [Validators.required, durationValidator()];
}

/** Body of POST /active-breaks. The value is already validated, so the nulls are impossible. */
export function toCreateRequest(value: BreakFormValue): ActiveBreakCreateRequest {
  const description = value.description.trim();
  return {
    name: value.name.trim(),
    ...(description ? { description } : {}),
    durationMinutes: Number(value.durationMinutes),
    intensity: value.intensity,
    categoryId: Number(value.categoryId),
    active: value.active,
  };
}

/** Body of PUT /active-breaks/:id with only the fields that changed (empty = nothing to save). */
export function breakChanges(
  original: ActiveBreak,
  value: BreakFormValue,
): ActiveBreakUpdateRequest {
  const changes: ActiveBreakUpdateRequest = {};
  const request = toCreateRequest(value);
  if (request.name !== original.name) changes.name = request.name;
  if ((request.description ?? '') !== (original.description ?? '')) {
    changes.description = request.description ?? '';
  }
  if (request.durationMinutes !== original.durationMinutes) {
    changes.durationMinutes = request.durationMinutes;
  }
  if (request.intensity !== original.intensity) changes.intensity = request.intensity;
  if (request.categoryId !== original.categoryId) changes.categoryId = request.categoryId;
  if (request.active !== original.active) changes.active = request.active;
  return changes;
}

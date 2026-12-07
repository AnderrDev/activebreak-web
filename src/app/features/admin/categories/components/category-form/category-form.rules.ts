import { ValidatorFn, Validators } from '@angular/forms';
import { textValidator } from '@shared/forms';
import {
  BreakCategory,
  BreakCategoryCreateRequest,
  BreakCategoryUpdateRequest,
  VALIDATION,
} from '@shared/models';

export interface CategoryFormValue {
  name: string;
  description: string;
  active: boolean;
}

/** Name rules of the API (guide §13.1): 3-60, letters, spaces and hyphens. */
export function categoryNameValidators(): ValidatorFn[] {
  return [
    Validators.required,
    textValidator(
      'name',
      VALIDATION.breakCategory.name,
      'El nombre',
      'El nombre solo admite letras, espacios y guiones.',
    ),
  ];
}

export function categoryDescriptionValidators(): ValidatorFn[] {
  return [Validators.maxLength(VALIDATION.breakCategory.description.max)];
}

/** Body of POST /break-categories (an empty description is not sent). */
export function toCreateRequest(value: CategoryFormValue): BreakCategoryCreateRequest {
  const description = value.description.trim();
  return {
    name: value.name.trim(),
    ...(description ? { description } : {}),
    active: value.active,
  };
}

/** Body of PUT /break-categories/:id with only the fields that changed (empty = nothing to save). */
export function categoryChanges(
  original: BreakCategory,
  value: CategoryFormValue,
): BreakCategoryUpdateRequest {
  const changes: BreakCategoryUpdateRequest = {};
  const name = value.name.trim();
  const description = value.description.trim();
  if (name !== original.name) changes.name = name;
  if (description !== (original.description ?? '')) changes.description = description;
  if (value.active !== original.active) changes.active = value.active;
  return changes;
}

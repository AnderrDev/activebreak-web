import { AbstractControl, FormGroup } from '@angular/forms';
import { ApiError, apiErrorMessages } from '../models';

/** Control name (or dotted path) → regular expression that identifies its API messages. */
export type ServerErrorMatchers = Record<string, RegExp>;

/**
 * The API returns `errors[]` as sentences, not as field → message pairs. Each message that matches
 * the regex of a control is set on it (`{ server: message }`, shown by `ab-form-field`). Whatever
 * is left is returned as an `ApiError` for `ab-api-alert`, or null when everything was placed.
 * The server error disappears when the user edits the control (its validators run again).
 *
 * Example: `applyServerErrors(form, error, { email: /correo/i, password: /contraseña/i })`.
 */
export function applyServerErrors(
  form: FormGroup,
  error: ApiError,
  matchers: ServerErrorMatchers,
): ApiError | null {
  const perControl = new Map<AbstractControl, string[]>();
  const rest: string[] = [];

  for (const message of apiErrorMessages(error)) {
    const control = Object.entries(matchers)
      .filter(([, pattern]) => pattern.test(message))
      .map(([path]) => form.get(path))
      .find((candidate): candidate is AbstractControl => candidate !== null);
    if (control) {
      perControl.set(control, [...(perControl.get(control) ?? []), message]);
    } else {
      rest.push(message);
    }
  }

  for (const [control, messages] of perControl) {
    control.setErrors({ ...control.errors, server: messages.join(' ') });
    control.markAsTouched();
  }

  if (rest.length === 0) return null;
  // Business-rule errors carry only `message`; keep that shape when nothing was matched.
  return perControl.size === 0 && error.errors.length === 0
    ? error
    : { status: error.status, message: error.message, errors: rest };
}

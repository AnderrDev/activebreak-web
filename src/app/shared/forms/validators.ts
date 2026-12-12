import { AbstractControl, ValidationErrors, ValidatorFn } from '@angular/forms';
import { VALIDATION } from '../models';
import { validateFile } from './file-rules';
import { isValidNit } from './nit';

// Every validator returns `{ <key>: { message } }`; `ab-form-field` shows that Spanish message.

const isEmpty = (value: unknown): boolean => value === null || value === undefined || value === '';

interface TextRule {
  min: number;
  max: number;
  pattern: RegExp;
}

/**
 * Text with length and pattern rules as the API checks them (trimmed first). Empty values are
 * left to `Validators.required`.
 */
export function textValidator(
  key: string,
  rule: TextRule,
  label: string,
  patternMessage: string,
): ValidatorFn {
  return (control) => {
    if (isEmpty(control.value)) return null;
    const value = String(control.value).trim();
    if (value.length < rule.min || value.length > rule.max) {
      return {
        [key]: { message: `${label} debe tener entre ${rule.min} y ${rule.max} caracteres.` },
      };
    }
    return rule.pattern.test(value) ? null : { [key]: { message: patternMessage } };
  };
}

/** User name: 5-150, letters and single spaces only. */
export function nameValidator(): ValidatorFn {
  return textValidator(
    'name',
    VALIDATION.user.name,
    'El nombre',
    'El nombre solo admite letras y espacios simples.',
  );
}

/** Password: 8-64, at least one letter and one number, no spaces. */
export function passwordValidator(): ValidatorFn {
  const { min, max, pattern } = VALIDATION.user.password;
  return (control) => {
    const value = control.value as unknown;
    if (isEmpty(value)) return null;
    const text = String(value);
    if (text.length < min || text.length > max) {
      return {
        password: { message: `La contraseña debe tener entre ${min} y ${max} caracteres.` },
      };
    }
    return pattern.test(text)
      ? null
      : {
          password: { message: 'La contraseña debe incluir una letra y un número, sin espacios.' },
        };
  };
}

/**
 * Cross-field validators sit on the dependent control, so they must run again when the control
 * they compare against changes. The first run happens before the control has a parent, so the link
 * is made on the next microtask (the form is built by then) or on the first parent-aware run.
 */
const links = new WeakMap<AbstractControl, WeakSet<AbstractControl>>();

function link(target: AbstractControl, siblingName: string): boolean {
  const sibling = target.parent?.get(siblingName);
  if (!sibling) return false;
  const linkedTargets = links.get(sibling) ?? new WeakSet<AbstractControl>();
  links.set(sibling, linkedTargets);
  if (linkedTargets.has(target)) return true;
  linkedTargets.add(target);
  sibling.valueChanges.subscribe(() => {
    if (!isEmpty(target.value) || target.touched) target.updateValueAndValidity();
  });
  return true;
}

function revalidateWhenSiblingChanges(target: AbstractControl, siblingName: string): void {
  if (!link(target, siblingName)) queueMicrotask(() => link(target, siblingName));
}

/** Put it on the confirmation control: its value must equal the value of control `otherName`. */
export function matchValidator(
  otherName: string,
  message = 'Las contraseñas no coinciden.',
): ValidatorFn {
  return (control) => {
    revalidateWhenSiblingChanges(control, otherName);
    const other = control.parent?.get(otherName);
    if (!other || isEmpty(control.value)) return null;
    return control.value === other.value ? null : { mismatch: { message } };
  };
}

/** NIT `#########-#` with a correct check digit (DIAN). */
export function taxIdValidator(): ValidatorFn {
  return (control) => {
    const value = control.value as unknown;
    if (isEmpty(value)) return null;
    const taxId = String(value).trim();
    if (!VALIDATION.organization.taxId.pattern.test(taxId)) {
      return { taxId: { message: 'El NIT debe tener el formato 900123456-8.' } };
    }
    return isValidNit(taxId)
      ? null
      : { taxId: { message: 'El dígito de verificación del NIT no es correcto.' } };
  };
}

const toMinutes = (time: string): number => {
  const [hours = 0, minutes = 0] = time.split(':').map(Number);
  return hours * 60 + minutes;
};

/**
 * Put it on the end-time control: `HH:mm` format and strictly later than control `startName`
 * (ranges that cross midnight are not allowed).
 */
export function timeRangeValidator(startName: string): ValidatorFn {
  return (control) => {
    revalidateWhenSiblingChanges(control, startName);
    if (isEmpty(control.value)) return null;
    const end = String(control.value);
    if (!VALIDATION.reminder.time.test(end)) {
      return { timeRange: { message: 'Usa el formato HH:mm de 24 horas.' } };
    }
    const start = control.parent?.get(startName)?.value as unknown;
    if (isEmpty(start) || !VALIDATION.reminder.time.test(String(start))) return null;
    return toMinutes(end) > toMinutes(String(start))
      ? null
      : { timeRange: { message: 'La hora de fin debe ser posterior a la hora de inicio.' } };
  };
}

const DAY_MS = 24 * 60 * 60 * 1000;
const dayNumber = (date: string): number => Date.parse(`${date}T00:00:00Z`) / DAY_MS;

/**
 * Put it on the end-date control (`YYYY-MM-DD`): not before control `startName`, at most 7 days
 * counting both ends, and not in the past. `today` returns today's date in Bogotá (pass
 * `() => todayInBogota(clock.now())`), so shared code does not depend on `core`.
 */
export function goalDatesValidator(startName: string, today: () => string): ValidatorFn {
  return (control) => {
    revalidateWhenSiblingChanges(control, startName);
    if (isEmpty(control.value)) return null;
    const end = String(control.value);
    if (!VALIDATION.goal.date.test(end)) {
      return { goalDates: { message: 'Usa una fecha válida (AAAA-MM-DD).' } };
    }
    if (end < today()) {
      return { goalDates: { message: 'La meta no puede terminar en una fecha pasada.' } };
    }
    const start = control.parent?.get(startName)?.value as unknown;
    if (isEmpty(start) || !VALIDATION.goal.date.test(String(start))) return null;
    const days = dayNumber(end) - dayNumber(String(start)) + 1;
    if (days < 1) {
      return {
        goalDates: { message: 'La fecha de fin debe ser igual o posterior a la fecha de inicio.' },
      };
    }
    return days <= VALIDATION.goal.maxDays
      ? null
      : { goalDates: { message: 'Una meta semanal dura como máximo 7 días.' } };
  };
}

/** Control holding a `File | null`: MP4 or WebM, at most 50 MB. */
export function videoFileValidator(): ValidatorFn {
  return (control: AbstractControl): ValidationErrors | null => {
    const file = control.value as File | null | undefined;
    if (!file) return null;
    const message = validateFile(
      file,
      VALIDATION.breakVideo.mimeTypes,
      VALIDATION.breakVideo.maxBytes,
    );
    return message ? { videoFile: { message } } : null;
  };
}

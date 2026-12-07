import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { AbstractControl, FormGroupDirective, ValidationErrors } from '@angular/forms';
import { map, of, startWith, switchMap } from 'rxjs';
import { uniqueId } from '../../utils/unique-id';

const DEFAULT_MESSAGES: Record<string, (error: unknown) => string> = {
  required: () => 'Este campo es obligatorio.',
  email: () => 'Escribe un correo electrónico válido.',
  minlength: (e) =>
    `Debe tener al menos ${(e as { requiredLength: number }).requiredLength} caracteres.`,
  maxlength: (e) =>
    `Debe tener como máximo ${(e as { requiredLength: number }).requiredLength} caracteres.`,
  min: (e) => `El valor mínimo es ${(e as { min: number }).min}.`,
  max: (e) => `El valor máximo es ${(e as { max: number }).max}.`,
  pattern: () => 'El formato no es válido.',
};

/** Spanish text of the first error: the custom `message`, the server string, or a default. */
export function errorMessage(errors: ValidationErrors | null): string | null {
  if (!errors) return null;
  const [key, value] = Object.entries(errors)[0] ?? [];
  if (!key) return null;
  if (typeof value === 'string') return value;
  if (typeof value === 'object' && value !== null && 'message' in value) {
    return String((value as { message: unknown }).message);
  }
  return DEFAULT_MESSAGES[key]?.(value) ?? 'El valor no es válido.';
}

/**
 * `BS/Form Field`: label, projected input, hint and the control's first error.
 * The error shows only once the user changed the control and left it (dirty + touched), after a
 * submit attempt of the parent `<form [formGroup]>`, or for a server error. Never on the blur of an
 * untouched, empty field (G10 / M-06).
 * Put `abFieldControl` on the projected input so it gets the id, `aria-describedby` and `.is-invalid`:
 *
 * `<ab-form-field label="Correo" [control]="form.controls.email"><input abFieldControl class="form-control" formControlName="email" /></ab-form-field>`
 */
@Component({
  selector: 'ab-form-field',
  template: `
    <div class="mb-3">
      <label class="form-label" [for]="controlId">{{ label() }}</label>
      <ng-content />
      @if (error(); as message) {
        <div class="invalid-feedback d-block" [id]="errorId">{{ message }}</div>
      } @else if (hint()) {
        <div class="form-text" [id]="hintId">{{ hint() }}</div>
      }
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FormField {
  readonly label = input.required<string>();
  readonly hint = input<string>();
  readonly control = input.required<AbstractControl>();

  readonly controlId = uniqueId('ab-field');
  readonly errorId = `${this.controlId}-error`;
  readonly hintId = `${this.controlId}-hint`;

  // Controls are not signals: re-evaluate whenever the control emits a status/touched/value event.
  readonly #events = toSignal(
    toObservable(this.control).pipe(switchMap((control) => control.events.pipe(startWith(null)))),
    { initialValue: null },
  );

  readonly #form = inject(FormGroupDirective, { optional: true });

  /** Counts submit attempts of the parent form (the `submitted` flag alone is not a signal). */
  readonly #submits = toSignal(
    this.#form
      ? this.#form.ngSubmit.pipe(
          map(() => 1),
          startWith(0),
        )
      : of(0),
    { initialValue: 0 },
  );

  /** Error text to show, or null while the control is valid or has not earned feedback yet. */
  readonly error = computed(() => {
    this.#events();
    this.#submits();
    const control = this.control();
    if (!control.invalid || !control.touched) return null;
    const earned = control.dirty || this.#form?.submitted === true || !!control.errors?.['server'];
    return earned ? errorMessage(control.errors) : null;
  });

  readonly invalid = computed(() => this.error() !== null);

  /** Id of the element that describes the control (the error, otherwise the hint). */
  readonly describedBy = computed(() => {
    if (this.error() !== null) return this.errorId;
    return this.hint() ? this.hintId : null;
  });
}

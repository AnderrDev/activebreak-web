import { NgTemplateOutlet } from '@angular/common';
import {
  booleanAttribute,
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { goalDatesValidator, applyServerErrors } from '@shared/forms';
import { ApiError, Goal, VALIDATION } from '@shared/models';
import { ApiAlert, FieldControl, FormField } from '@shared/ui';

export interface GoalFormValue {
  targetBreaks: number;
  startDate: string;
  endDate: string;
}

/**
 * Create / edit form of a weekly goal. Presentational: the page decides what to do with
 * `submitted` and passes the error of the last save so a 409 (overlap) shows next to the form.
 */
@Component({
  selector: 'ab-goal-form',
  imports: [NgTemplateOutlet, ReactiveFormsModule, ApiAlert, FormField, FieldControl],
  templateUrl: './goal-form.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GoalForm {
  /** Goal being edited; null creates a new one. */
  readonly goal = input<Goal | null>(null);
  /** Suggested range for a new goal (the current week). */
  readonly defaults = input.required<{ startDate: string; endDate: string }>();
  /** Today in Bogotá, 'YYYY-MM-DD' (an end date in the past is not allowed). */
  readonly today = input.required<string>();
  readonly saving = input(false);
  readonly error = input<ApiError | null>(null);
  /** Inside a bottom sheet: no card and no buttons; the page supplies the sticky footer. */
  readonly sheet = input(false, { transform: booleanAttribute });
  /** `id` of the `<form>`, so a button outside it can submit it. */
  readonly formId = input<string | null>(null);

  readonly submitted = output<GoalFormValue>();
  readonly cancelled = output<void>();

  protected readonly limits = VALIDATION.goal;
  protected readonly editing = computed(() => this.goal() !== null);
  protected readonly alertError = signal<ApiError | null>(null);

  protected readonly form = new FormGroup({
    targetBreaks: new FormControl<number | null>(null, {
      validators: [
        Validators.required,
        Validators.min(VALIDATION.goal.targetBreaks.min),
        Validators.max(VALIDATION.goal.targetBreaks.max),
        Validators.pattern(/^\d+$/),
      ],
    }),
    startDate: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.pattern(VALIDATION.goal.date)],
    }),
    endDate: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, goalDatesValidator('startDate', () => this.today())],
    }),
  });

  constructor() {
    // Fill the form when it opens or switches between «new» and a goal to edit.
    effect(() => {
      const goal = this.goal();
      const defaults = this.defaults();
      untracked(() => {
        this.alertError.set(null);
        this.form.reset({
          targetBreaks: goal?.targetBreaks ?? 10,
          startDate: goal?.startDate ?? defaults.startDate,
          endDate: goal?.endDate ?? defaults.endDate,
        });
      });
    });

    // Place the field-level messages of the API on their controls; the rest goes to the alert.
    effect(() => {
      const error = this.error();
      untracked(() => {
        this.alertError.set(
          error
            ? applyServerErrors(this.form, error, {
                targetBreaks: /targetBreaks/i,
                startDate: /startDate|fecha de inicio/i,
                endDate: /endDate|fecha de fin|terminar/i,
              })
            : null,
        );
      });
    });
  }

  protected submit(): void {
    if (this.saving()) return;
    this.form.markAllAsTouched();
    if (this.form.invalid) return;
    const { targetBreaks, startDate, endDate } = this.form.getRawValue();
    this.submitted.emit({ targetBreaks: Number(targetBreaks), startDate, endDate });
  }
}

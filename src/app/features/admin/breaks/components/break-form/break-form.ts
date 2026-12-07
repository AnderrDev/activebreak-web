import {
  ChangeDetectionStrategy,
  Component,
  effect,
  ElementRef,
  input,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { applyServerErrors } from '@shared/forms';
import {
  ActiveBreak,
  ApiError,
  BreakCategory,
  INTENSITIES,
  INTENSITY_LABELS,
  Intensity,
} from '@shared/models';
import { ApiAlert, FieldControl, FormField } from '@shared/ui';
import { uniqueId } from '@shared/utils/unique-id';
import {
  BreakFormValue,
  breakDescriptionValidators,
  breakDurationValidators,
  breakNameValidators,
} from './break-form.rules';

/**
 * Create / edit form of an active break (design 15.4.15). Presentational: the page saves. It
 * renders only the fields (`<form id="break-form">`): the page puts the save and cancel buttons in
 * the footer of the dialog that hosts it (`form="break-form"`) and the video zone next to it.
 */
@Component({
  selector: 'ab-break-form',
  imports: [ReactiveFormsModule, FormField, FieldControl, ApiAlert],
  templateUrl: './break-form.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BreakForm {
  /** Break to edit; null shows the «Nueva pausa» form. */
  readonly item = input<ActiveBreak | null>(null);
  /** ACTIVE categories only. */
  readonly categories = input<BreakCategory[]>([]);
  readonly error = input<ApiError | null>(null);

  readonly submitted = output<BreakFormValue>();

  protected readonly intensities: { value: Intensity; label: string }[] = INTENSITIES.map(
    (value) => ({ value, label: INTENSITY_LABELS[value] }),
  );
  protected readonly activeId = uniqueId('ab-break-active');
  protected readonly alert = signal<ApiError | null>(null);
  protected readonly form = new FormGroup({
    name: new FormControl('', { nonNullable: true, validators: breakNameValidators() }),
    description: new FormControl('', {
      nonNullable: true,
      validators: breakDescriptionValidators(),
    }),
    categoryId: new FormControl<number | null>(null, { validators: [Validators.required] }),
    durationMinutes: new FormControl<number | null>(null, {
      validators: breakDurationValidators(),
    }),
    intensity: new FormControl<Intensity>('low', { nonNullable: true }),
    active: new FormControl(true, { nonNullable: true }),
  });

  constructor() {
    effect(() => {
      const item = this.item();
      untracked(() => this.fill(item));
    });
    effect(() => {
      const error = this.error();
      untracked(() => {
        const rest =
          error && error.status === 400
            ? applyServerErrors(this.form, error, {
                name: /nombre/i,
                description: /descripción/i,
                durationMinutes: /duración/i,
                intensity: /intensidad/i,
                categoryId: /categoría/i,
              })
            : error;
        this.alert.set(rest);
      });
    });
  }

  private readonly nameInput = viewChild<ElementRef<HTMLInputElement>>('nameInput');

  /** Moves the keyboard focus to the first field (when the dialog opens). */
  focusName(): void {
    this.nameInput()?.nativeElement.focus();
  }

  /** True while the user changed something that was not saved yet. */
  isDirty(): boolean {
    return this.form.dirty;
  }

  /** Back to an empty «new break» form. */
  reset(): void {
    this.fill(null);
  }

  protected submit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.submitted.emit(this.form.getRawValue());
  }

  private fill(item: ActiveBreak | null): void {
    this.form.reset({
      name: item?.name ?? '',
      description: item?.description ?? '',
      categoryId: item?.categoryId ?? null,
      durationMinutes: item?.durationMinutes ?? null,
      intensity: item?.intensity ?? 'low',
      active: item?.active ?? true,
    });
  }
}

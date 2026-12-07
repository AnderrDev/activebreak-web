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
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { applyServerErrors } from '@shared/forms';
import { ApiError, BreakCategory } from '@shared/models';
import { ApiAlert, FieldControl, FormField } from '@shared/ui';
import { uniqueId } from '@shared/utils/unique-id';
import {
  categoryDescriptionValidators,
  categoryNameValidators,
  CategoryFormValue,
} from './category-form.rules';

/**
 * Create / edit form of a break category (design 15.4.14). Presentational: the page saves. It
 * renders only the fields (`<form id="category-form">`): the page puts the save and cancel buttons
 * in the footer of the dialog that hosts it (`form="category-form"`).
 */
@Component({
  selector: 'ab-category-form',
  imports: [ReactiveFormsModule, FormField, FieldControl, ApiAlert],
  templateUrl: './category-form.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CategoryForm {
  /** Category to edit; null shows the «Nueva categoría» form. */
  readonly category = input<BreakCategory | null>(null);
  /** Error of the last submit. 400s are placed on the fields; the rest goes to the alert. */
  readonly error = input<ApiError | null>(null);

  readonly submitted = output<CategoryFormValue>();

  protected readonly activeId = uniqueId('ab-category-active');
  protected readonly alert = signal<ApiError | null>(null);
  protected readonly form = new FormGroup({
    name: new FormControl('', { nonNullable: true, validators: categoryNameValidators() }),
    description: new FormControl('', {
      nonNullable: true,
      validators: categoryDescriptionValidators(),
    }),
    active: new FormControl(true, { nonNullable: true }),
  });

  constructor() {
    effect(() => {
      const category = this.category();
      untracked(() => this.fill(category));
    });
    effect(() => {
      const error = this.error();
      untracked(() => {
        // 409 (duplicate name, category with active breaks) is shown unchanged in the alert.
        const rest =
          error && error.status === 400
            ? applyServerErrors(this.form, error, { name: /nombre/i, description: /descripción/i })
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

  /** Back to an empty «new category» form. */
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

  private fill(category: BreakCategory | null): void {
    this.form.reset({
      name: category?.name ?? '',
      description: category?.description ?? '',
      active: category?.active ?? true,
    });
  }
}

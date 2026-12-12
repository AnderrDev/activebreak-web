import { Directive, inject } from '@angular/core';
import { FormField } from './form-field';

/** Links a projected `input`/`select`/`textarea` with its `ab-form-field` (id, a11y and error style). */
@Directive({
  selector: '[abFieldControl]',
  host: {
    '[id]': 'field.controlId',
    '[attr.aria-describedby]': 'field.describedBy()',
    '[attr.aria-invalid]': "field.invalid() ? 'true' : null",
    '[class.is-invalid]': 'field.invalid()',
  },
})
export class FieldControl {
  protected readonly field = inject(FormField);
}

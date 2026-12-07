import { ChangeDetectionStrategy, Component, input, model } from '@angular/core';

export interface SegmentedOption<T> {
  value: T;
  label: string;
}

/** Pill filter (`.nav-pills`) for intensity, goal status, history range... Two-way: `[(value)]`. */
@Component({
  selector: 'ab-segmented',
  template: `
    <div class="nav nav-pills gap-1" role="group" [attr.aria-label]="ariaLabel()">
      @for (option of options(); track option.value) {
        <button
          type="button"
          class="nav-link"
          [class.active]="option.value === value()"
          [attr.aria-pressed]="option.value === value()"
          (click)="value.set(option.value)"
        >
          {{ option.label }}
        </button>
      }
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Segmented<T extends string | number = string> {
  readonly options = input.required<readonly SegmentedOption<T>[]>();
  readonly value = model<T>();
  /** Accessible name of the group (e.g. «Intensidad»). */
  readonly ariaLabel = input('Filtro');
}

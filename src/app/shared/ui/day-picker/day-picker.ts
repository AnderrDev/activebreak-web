import {
  ChangeDetectionStrategy,
  Component,
  computed,
  forwardRef,
  input,
  signal,
} from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';
import { WeekdayLabelPipe } from '../../pipes/weekday-label.pipe';
import { Weekday, WEEKDAYS } from '../../models';
import { uniqueId } from '../../utils/unique-id';

/**
 * `BS/Day Toggle`: seven `btn-check` toggles (L M X J V S D) bound to a `Weekday[]` with
 * `formControlName`/`ngModel`. Each toggle is announced with the full day name.
 */
@Component({
  selector: 'ab-day-picker',
  imports: [WeekdayLabelPipe],
  templateUrl: './day-picker.html',
  providers: [
    { provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => DayPicker), multi: true },
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DayPicker implements ControlValueAccessor {
  /** Accessible name of the group. */
  readonly label = input('Días de la semana');

  protected readonly days = WEEKDAYS;
  protected readonly id = uniqueId('ab-days');
  protected readonly disabled = signal(false);
  readonly #selected = signal<readonly Weekday[]>([]);
  protected readonly selectedSet = computed(() => new Set(this.#selected()));

  #onChange: (value: Weekday[]) => void = () => undefined;
  #onTouched: () => void = () => undefined;

  writeValue(value: Weekday[] | null): void {
    this.#selected.set(value ?? []);
  }

  registerOnChange(fn: (value: Weekday[]) => void): void {
    this.#onChange = fn;
  }

  registerOnTouched(fn: () => void): void {
    this.#onTouched = fn;
  }

  setDisabledState(isDisabled: boolean): void {
    this.disabled.set(isDisabled);
  }

  protected toggle(day: Weekday): void {
    const next = new Set(this.#selected());
    if (!next.delete(day)) next.add(day);
    // Always in week order, never repeated.
    const ordered = WEEKDAYS.filter((weekday) => next.has(weekday));
    this.#selected.set(ordered);
    this.#onChange(ordered);
  }

  protected touched(): void {
    this.#onTouched();
  }
}

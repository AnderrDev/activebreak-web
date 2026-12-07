import {
  booleanAttribute,
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  OnInit,
  output,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { startWith } from 'rxjs';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { timeRangeValidator } from '@shared/forms';
import { VALIDATION } from '@shared/models';
import type { ApiError, Weekday } from '@shared/models';
import { ApiAlert, DayPicker, FieldControl, FormField } from '@shared/ui';
import { uniqueId } from '@shared/utils/unique-id';
import type { ReminderFormValue, ReminderItem } from '../../data-access/reminders.store';

/** Frequencies offered in the select (all inside 15–240). */
export const FREQUENCY_OPTIONS: readonly number[] = [15, 30, 45, 60, 90, 120, 180, 240];

const DEFAULT_VALUE: ReminderFormValue = {
  frequencyMinutes: 60,
  startTime: '08:00',
  endTime: '17:00',
  weekdays: ['monday', 'tuesday', 'wednesday', 'thursday', 'friday'],
  active: true,
};

/** `BS/Reminder Form`: frequency, «Desde», «Hasta», weekdays and the «Activo» switch. */
@Component({
  selector: 'ab-reminder-form',
  imports: [ReactiveFormsModule, FormField, FieldControl, DayPicker, ApiAlert],
  styles: `
    // Inside the bottom sheet (phones): 44 px day circles and a «Activo» row with the switch on the right.
    .ab-sheet-form ab-day-picker ::ng-deep .d-flex {
      flex-wrap: nowrap !important;
      justify-content: space-between;
      gap: 0.25rem !important;
    }

    .ab-sheet-form ab-day-picker ::ng-deep label.btn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 2.75rem;
      height: 2.75rem;
      padding: 0;
      border-radius: 50%;
    }

    .ab-sheet-form .form-switch {
      display: flex;
      align-items: center;
      justify-content: space-between;
      min-height: 2.75rem;
      padding-left: 0;
    }

    .ab-sheet-form .form-switch .form-check-input {
      float: none;
      order: 2;
      width: 3.25rem;
      height: 1.75rem;
      margin: 0;
    }
  `,
  template: `
    <form
      [formGroup]="form"
      [attr.id]="formId()"
      [class.ab-sheet-form]="sheet()"
      (ngSubmit)="submit()"
      novalidate
    >
      <ab-api-alert [error]="error()" />

      <ab-form-field
        label="Frecuencia"
        hint="Entre 15 y 240 minutos."
        [control]="form.controls.frequencyMinutes"
      >
        <select abFieldControl class="form-select" formControlName="frequencyMinutes">
          @for (option of frequencies(); track option) {
            <option [ngValue]="option">Cada {{ option }} minutos</option>
          }
        </select>
      </ab-form-field>

      <div class="row g-3">
        <div class="col-6">
          <ab-form-field label="Desde" [control]="form.controls.startTime">
            <input abFieldControl class="form-control" type="time" formControlName="startTime" />
          </ab-form-field>
        </div>
        <div class="col-6">
          <ab-form-field label="Hasta" [control]="form.controls.endTime">
            <input abFieldControl class="form-control" type="time" formControlName="endTime" />
          </ab-form-field>
        </div>
      </div>

      <fieldset class="mb-3">
        <legend class="form-label fs-6">Días de la semana</legend>
        <ab-day-picker class="d-block" formControlName="weekdays" />
        @if (daysInvalid()) {
          <div class="invalid-feedback d-block" [id]="daysErrorId">Elige al menos un día.</div>
        } @else {
          <div class="form-text" aria-live="polite">{{ daysHint() }}</div>
        }
      </fieldset>

      <div class="form-check form-switch mb-3">
        <input
          class="form-check-input"
          type="checkbox"
          role="switch"
          formControlName="active"
          [id]="activeId"
        />
        <label class="form-check-label" [for]="activeId">Activo</label>
      </div>

      @if (!sheet()) {
        <div class="d-grid gap-2">
          <button type="submit" class="btn btn-primary" [disabled]="saving()">
            @if (saving()) {
              <span class="spinner-border spinner-border-sm me-2" aria-hidden="true"></span>
            }
            Guardar recordatorio
          </button>
          @if (reminder()) {
            <button type="button" class="btn btn-outline-secondary" (click)="cancelled.emit()">
              Cancelar
            </button>
          }
        </div>
      }
    </form>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ReminderForm implements OnInit {
  /** Reminder being edited; null creates a new one. Read once: the page recreates the form. */
  readonly reminder = input<ReminderItem | null>(null);
  readonly saving = input(false);
  readonly error = input<ApiError | null>(null);
  /** Inside a bottom sheet: the page supplies the sticky footer (submit with `form="formId"`). */
  readonly sheet = input(false, { transform: booleanAttribute });
  /** `id` of the `<form>`, so a button outside it can submit it. */
  readonly formId = input<string | null>(null);

  readonly submitted = output<ReminderFormValue>();
  readonly cancelled = output<void>();

  protected readonly activeId = uniqueId('ab-reminder-form-active');
  protected readonly daysErrorId = uniqueId('ab-reminder-form-days-error');

  protected readonly form = new FormGroup({
    frequencyMinutes: new FormControl(DEFAULT_VALUE.frequencyMinutes, {
      nonNullable: true,
      validators: [
        Validators.required,
        Validators.min(VALIDATION.reminder.frequencyMinutes.min),
        Validators.max(VALIDATION.reminder.frequencyMinutes.max),
      ],
    }),
    startTime: new FormControl(DEFAULT_VALUE.startTime, {
      nonNullable: true,
      validators: [Validators.required, Validators.pattern(VALIDATION.reminder.time)],
    }),
    endTime: new FormControl(DEFAULT_VALUE.endTime, {
      nonNullable: true,
      validators: [Validators.required, timeRangeValidator('startTime')],
    }),
    weekdays: new FormControl<Weekday[]>(DEFAULT_VALUE.weekdays, {
      nonNullable: true,
      validators: [Validators.required],
    }),
    active: new FormControl(DEFAULT_VALUE.active, { nonNullable: true }),
  });

  /** Offered frequencies, plus the saved one when it is not in the list (created from the API). */
  protected readonly frequencies = computed(() => {
    const saved = this.reminder()?.reminder.frequencyMinutes;
    return saved === undefined || FREQUENCY_OPTIONS.includes(saved)
      ? FREQUENCY_OPTIONS
      : [...FREQUENCY_OPTIONS, saved].sort((a, b) => a - b);
  });

  ngOnInit(): void {
    this.load(this.reminder());
  }

  /** Starts the form over: the given reminder's values, or the defaults for a new one. */
  load(item: ReminderItem | null): void {
    this.form.reset();
    if (!item) return;
    const { reminder, days } = item;
    this.form.setValue({
      frequencyMinutes: reminder.frequencyMinutes,
      startTime: reminder.startTime,
      endTime: reminder.endTime,
      weekdays: days.map((day) => day.weekday),
      active: reminder.active,
    });
  }

  // Controls are not signals: re-evaluate on every value/touched/status event of the days.
  readonly #daysEvents = toSignal(this.form.controls.weekdays.events.pipe(startWith(null)));

  protected readonly daysInvalid = computed(() => {
    this.#daysEvents();
    const control = this.form.controls.weekdays;
    return control.invalid && control.touched;
  });

  protected readonly daysHint = computed(() => {
    this.#daysEvents();
    const count = this.form.controls.weekdays.value.length;
    return count === 1 ? '1 día seleccionado' : `${count} días seleccionados`;
  });

  protected submit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.submitted.emit(this.form.getRawValue());
  }
}

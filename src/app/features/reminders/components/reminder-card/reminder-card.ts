import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { WEEKDAYS, WEEKDAY_SHORT_LABELS } from '@shared/models';
import { RowMenu, RowMenuAction } from '@shared/ui';
import { uniqueId } from '@shared/utils/unique-id';
import type { ReminderItem } from '../../data-access/reminders.store';
import { describeDays } from './describe-days';

/**
 * One reminder of the list: schedule, days, «Activo» switch and the edit/delete actions.
 * Phones (< 576 px) show «Cada 15 min» / «00:00 – 23:30 · L M X», a 44 px switch and the «⋯» menu;
 * larger screens keep the icon, the day description and the two buttons.
 */
@Component({
  selector: 'ab-reminder-card',
  imports: [RowMenu],
  styles: `
    .min-w-0 {
      min-width: 0;
    }

    .ab-reminder-switch {
      display: flex;
      align-items: center;
      justify-content: center;
      min-width: 2.75rem;
      min-height: 2.75rem;
    }

    @media (max-width: 575.98px) {
      .ab-reminder-switch .form-check-input {
        width: 3.25rem;
        height: 1.75rem;
        margin: 0;
      }

      // The state is announced by the switch name; the visible label is for larger screens.
      .ab-reminder-switch .form-check-label {
        position: absolute;
        width: 1px;
        height: 1px;
        overflow: hidden;
        clip: rect(0, 0, 0, 0);
        white-space: nowrap;
      }
    }
  `,
  template: `
    <article class="card" [class.border-primary]="selected()" [attr.aria-label]="title()">
      <div class="card-body d-flex flex-wrap align-items-center gap-3">
        <span
          class="card-icon flex-shrink-0 d-none d-sm-inline-flex"
          [class.text-body-secondary]="!item().reminder.active"
        >
          <i class="bi bi-bell" aria-hidden="true"></i>
        </span>
        <div class="flex-grow-1 min-w-0">
          <h3 class="h6 mb-1">
            {{ frequency() }}<span class="d-none d-sm-inline"> · {{ schedule() }}</span>
          </h3>
          <p class="small text-body-secondary mb-0 d-sm-none">{{ schedule() }} · {{ letters() }}</p>
          <p class="small text-body-secondary mb-0 d-none d-sm-block">{{ days() }}</p>
        </div>
        <div class="form-check form-switch ab-reminder-switch mb-0">
          <input
            class="form-check-input"
            type="checkbox"
            role="switch"
            [id]="switchId"
            [checked]="item().reminder.active"
            [disabled]="busy()"
            (change)="toggle($event)"
          />
          <label class="form-check-label" [for]="switchId">
            {{ item().reminder.active ? 'Activo' : 'Inactivo' }}
          </label>
        </div>
        <div class="d-sm-none">
          <ab-row-menu [actions]="menuActions()" [label]="'Más acciones de ' + frequency()" />
        </div>
        <div class="d-none d-sm-flex gap-2 w-100 justify-content-end">
          <button
            type="button"
            class="btn btn-sm btn-outline-secondary"
            [disabled]="busy()"
            (click)="edit.emit()"
          >
            Editar
          </button>
          @if (item().reminder.active) {
            <button
              type="button"
              class="btn btn-sm btn-outline-danger"
              [disabled]="busy()"
              (click)="remove.emit()"
            >
              Eliminar
            </button>
          }
        </div>
      </div>
    </article>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ReminderCard {
  readonly item = input.required<ReminderItem>();
  /** The reminder loaded in the form. */
  readonly selected = input(false);
  /** Disables the controls while a request is running. */
  readonly busy = input(false);

  readonly edit = output<void>();
  readonly remove = output<void>();
  readonly activeChange = output<boolean>();

  protected toggle(event: Event): void {
    this.activeChange.emit((event.target as HTMLInputElement).checked);
  }

  protected readonly switchId = uniqueId('ab-reminder-active');
  protected readonly frequency = computed(
    () => `Cada ${this.item().reminder.frequencyMinutes} min`,
  );
  protected readonly schedule = computed(() => {
    const { startTime, endTime } = this.item().reminder;
    return `${startTime} – ${endTime}`;
  });
  protected readonly title = computed(() => `${this.frequency()} · ${this.schedule()}`);
  protected readonly days = computed(() => describeDays(this.item().days.map((d) => d.weekday)));
  /** «L M X J V S D», only the chosen days, in week order. */
  protected readonly letters = computed(() => {
    const chosen = new Set(this.item().days.map((d) => d.weekday));
    const text = WEEKDAYS.filter((day) => chosen.has(day))
      .map((day) => WEEKDAY_SHORT_LABELS[day])
      .join(' ');
    return text || 'Sin días';
  });

  protected readonly menuActions = computed<RowMenuAction[]>(() => [
    { label: 'Editar', handler: () => this.edit.emit() },
    ...(this.item().reminder.active
      ? [{ label: 'Eliminar', danger: true, handler: () => this.remove.emit() }]
      : []),
  ]);
}

import { computed, inject, Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { ConfirmDialog } from '@core/feedback/confirm-dialog';
import { SessionStore } from '@core/auth/session.store';
import { ToastService } from '@core/feedback/toast.service';
import { ReminderScheduler } from '@core/notifications/reminder-scheduler';
import { asApiError, VALIDATION } from '@shared/models';
import type {
  ApiError,
  Reminder,
  ReminderDay,
  ReminderUpdateRequest,
  Weekday,
} from '@shared/models';
import { RequestStatus, Store } from '@shared/utils/store';
import { diffReminderDays, sortDays } from './reminder-days-diff';
import { RemindersApi } from './reminders.api';

/** A reminder with its saved weekdays (sorted by week order). */
export interface ReminderItem {
  reminder: Reminder;
  days: ReminderDay[];
}

/** What the form edits. */
export interface ReminderFormValue {
  frequencyMinutes: number;
  startTime: string;
  endTime: string;
  weekdays: Weekday[];
  active: boolean;
}

/** `createdId` is set when the reminder was created but a later step (its days) failed. */
export type SaveResult = { saved: true } | { saved: false; createdId?: number };

interface RemindersState {
  items: ReminderItem[];
  status: RequestStatus;
  /** Failure of the list request. */
  loadError: ApiError | null;
  /** Failure of the last save, switch or delete (409 = fourth active reminder). */
  error: ApiError | null;
  saving: boolean;
}

/** Only the fields that differ: `PUT /reminders/:id` is partial and `active: true` counts for the limit. */
function changedFields(current: Reminder, value: ReminderFormValue): ReminderUpdateRequest {
  const changes: ReminderUpdateRequest = {};
  if (current.frequencyMinutes !== value.frequencyMinutes) {
    changes.frequencyMinutes = value.frequencyMinutes;
  }
  if (current.startTime !== value.startTime) changes.startTime = value.startTime;
  if (current.endTime !== value.endTime) changes.endTime = value.endTime;
  if (current.active !== value.active) changes.active = value.active;
  return changes;
}

/** State of the reminders screen: the user's reminders with their days. Provided by the route. */
@Injectable()
export class RemindersStore extends Store<RemindersState> {
  readonly #api = inject(RemindersApi);
  readonly #session = inject(SessionStore);
  readonly #toast = inject(ToastService);
  readonly #confirm = inject(ConfirmDialog);
  readonly #scheduler = inject(ReminderScheduler);

  readonly items = this.select((state) => state.items);
  readonly loading = this.select((state) => state.status === 'loading');
  readonly loadError = this.select((state) => state.loadError);
  readonly error = this.select((state) => state.error);
  readonly saving = this.select((state) => state.saving);
  readonly maxActive = VALIDATION.reminder.maxActivePerUser;
  readonly activeCount = computed(() => this.items().filter((item) => item.reminder.active).length);

  constructor() {
    super({ items: [], status: 'idle', loadError: null, error: null, saving: false });
  }

  async load(): Promise<void> {
    this.patch({ status: 'loading', loadError: null });
    await this.#reload();
  }

  clearError(): void {
    this.patch({ error: null });
  }

  /**
   * Creates or updates the reminder and then syncs its days (guide §12.3). Without `editing` it
   * creates; with it, only the changed fields are sent and the days are diffed against the saved ones.
   */
  async save(value: ReminderFormValue, editing: ReminderItem | null = null): Promise<SaveResult> {
    const userId = this.#session.userId();
    if (userId === null) return { saved: false };
    this.patch({ saving: true, error: null });
    // Right away (still inside the click) so browsers accept the permission prompt.
    if (value.active) void this.#scheduler.requestPermission();

    let createdId: number | undefined;
    try {
      let reminderId: number;
      let message: string | undefined;
      let savedDays: readonly ReminderDay[] = [];
      if (editing) {
        reminderId = editing.reminder.id;
        savedDays = editing.days;
        const changes = changedFields(editing.reminder, value);
        if (Object.keys(changes).length > 0) {
          message = (await firstValueFrom(this.#api.update(reminderId, changes))).message;
        }
      } else {
        const created = await firstValueFrom(
          this.#api.create({
            userId,
            frequencyMinutes: value.frequencyMinutes,
            startTime: value.startTime,
            endTime: value.endTime,
            active: value.active,
          }),
        );
        reminderId = createdId = created.data.id;
        message = created.message;
      }

      const { toRemove, toAdd } = diffReminderDays(savedDays, value.weekdays);
      // Deletes first, then one bulk POST (a repeated day would be a 409).
      await Promise.all(toRemove.map((day) => firstValueFrom(this.#api.removeDay(day.id))));
      if (toAdd.length > 0) {
        message = (await firstValueFrom(this.#api.addDays({ reminderId, weekdays: toAdd })))
          .message;
      }

      this.#toast.success(message ?? 'Recordatorio actualizado correctamente');
      await this.#reload();
      void this.#scheduler.refresh();
      return { saved: true };
    } catch (error) {
      // Partial results are real (the reminder may exist without days): show what the API has.
      this.patch({ error: asApiError(error) });
      await this.#reload();
      void this.#scheduler.refresh();
      return { saved: false, createdId };
    } finally {
      this.patch({ saving: false });
    }
  }

  /** Switch «Activo» of a card: `PUT { active }`. Turning on a fourth one is a 409. */
  async setActive(item: ReminderItem, active: boolean): Promise<void> {
    this.patch({ error: null });
    try {
      const response = await firstValueFrom(this.#api.update(item.reminder.id, { active }));
      this.#toast.success(response.message);
    } catch (error) {
      this.patch({ error: asApiError(error) });
    }
    await this.#reload();
    void this.#scheduler.refresh();
  }

  /** Asks for confirmation and then `DELETE /reminders/:id` (logical: it stays as inactive). */
  async deactivate(item: ReminderItem): Promise<boolean> {
    const confirmed = await this.#confirm.confirm({
      title: '¿Eliminar este recordatorio?',
      body: 'Dejará de avisarte. Podrás volver a activarlo cuando quieras.',
      confirmLabel: 'Eliminar',
      danger: true,
    });
    if (!confirmed) return false;
    this.patch({ error: null });
    try {
      const response = await firstValueFrom(this.#api.deactivate(item.reminder.id));
      this.#toast.success(response.message);
    } catch (error) {
      this.#toast.error(asApiError(error).message);
    }
    await this.#reload();
    void this.#scheduler.refresh();
    return true;
  }

  /** Loads the reminders and the days of each one (the API is the source of truth). */
  async #reload(): Promise<void> {
    const userId = this.#session.userId();
    if (userId === null) return;
    try {
      const reminders = await firstValueFrom(this.#api.listByUser(userId));
      const items = await Promise.all(
        reminders.map(async (reminder) => ({
          reminder,
          days: sortDays(await firstValueFrom(this.#api.days(reminder.id))),
        })),
      );
      this.patch({ items, status: 'success', loadError: null });
    } catch (error) {
      this.patch({ status: 'error', loadError: asApiError(error) });
    }
  }
}

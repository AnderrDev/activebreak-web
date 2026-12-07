import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { ReminderScheduler } from '@core/notifications/reminder-scheduler';
import { PlatformService } from '@core/platform/platform.service';
import { ApiAlert, BottomSheet, EmptyState, Loading } from '@shared/ui';
import { ReminderCard } from '../../components/reminder-card/reminder-card';
import { ReminderForm } from '../../components/reminder-form/reminder-form';
import { ReminderFormValue, ReminderItem, RemindersStore } from '../../data-access/reminders.store';

/** Width from which the form sits next to the list; below it opens as a bottom sheet. */
const WIDE_QUERY = '(min-width: 992px)';

/** Reminders screen (guide §15.4.7): list with «N de 3 activos» and the create/edit form. */
@Component({
  selector: 'ab-reminders-page',
  imports: [ApiAlert, BottomSheet, EmptyState, Loading, ReminderCard, ReminderForm],
  templateUrl: './reminders-page.html',
  styles: `
    .min-w-0 {
      min-width: 0;
    }

    @media (max-width: 575.98px) {
      .ab-new-btn {
        min-height: 2.75rem;
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class RemindersPage {
  protected readonly store = inject(RemindersStore);
  readonly #scheduler = inject(ReminderScheduler);
  protected readonly native = inject(PlatformService).isNative();
  /** The native app asked for permission and the user refused: alerts cannot be shown. */
  protected readonly permissionDenied = computed(
    () => this.native && this.#scheduler.permission() === 'denied',
  );

  /** Reminder loaded in the form; null = new one. */
  protected readonly editing = signal<ReminderItem | null>(null);
  protected readonly sheetOpen = signal(false);
  protected readonly wide = signal(true);
  /** The explanatory notice was closed (until the page is opened again). */
  protected readonly noticeDismissed = signal(false);
  protected readonly sheetFormId = 'ab-reminder-sheet-form';
  /** At the limit the «Nuevo» button is off where the form is a sheet (phones, tablets). */
  protected readonly limitReached = computed(
    () => !this.wide() && this.store.activeCount() >= this.store.maxActive,
  );

  private readonly form = viewChild(ReminderForm);

  constructor() {
    void this.store.load();

    if (typeof matchMedia === 'function') {
      const query = matchMedia(WIDE_QUERY);
      this.wide.set(query.matches);
      const onChange = (event: MediaQueryListEvent): void => this.wide.set(event.matches);
      query.addEventListener('change', onChange);
      inject(DestroyRef).onDestroy(() => query.removeEventListener('change', onChange));
    }
  }

  protected startNew(): void {
    this.#load(null);
  }

  protected edit(item: ReminderItem): void {
    this.#load(item);
  }

  protected async save(value: ReminderFormValue): Promise<void> {
    const target = this.editing();
    const result = await this.store.save(value, target);
    // The list reloads before this resumes: a quick «Editar» may already have loaded another
    // reminder, and the reset must not override it.
    if (this.editing() !== target) return;
    if (result.saved) {
      this.editing.set(null);
      this.form()?.load(null);
      this.sheetOpen.set(false);
    } else if (result.createdId !== undefined) {
      // The reminder exists but its days failed: the next try only has to add the days.
      const created = this.store.items().find((item) => item.reminder.id === result.createdId);
      if (created) this.editing.set(created);
    }
  }

  protected cancel(): void {
    this.editing.set(null);
    this.form()?.load(null);
    this.sheetOpen.set(false);
  }

  #load(item: ReminderItem | null): void {
    this.store.clearError();
    this.editing.set(item);
    this.form()?.load(item);
    if (!this.wide()) this.sheetOpen.set(true);
  }
}

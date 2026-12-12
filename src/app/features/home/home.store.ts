import { computed, inject, Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { SessionStore } from '@core/auth/session.store';
import { toApiError } from '@core/http/api-error';
import { todayInBogota } from '@core/time/bogota-time';
import { Clock } from '@core/time/clock';
import { CatalogApi } from '@shared/data-access/catalog.api';
import { ActiveBreak, ActivityRecord, ApiError, Goal, Reminder, ReminderDay } from '@shared/models';
import { RequestStatus, Store } from '@shared/utils/store';
import { HomeApi } from './data-access/home.api';
import {
  pickCurrentGoal,
  pickNextReminder,
  recentActivity,
  todayTotals,
} from './utils/home-summary';

interface HomeState {
  goals: Goal[];
  reminders: Reminder[];
  daysByReminder: Record<number, ReminderDay[]>;
  history: ActivityRecord[];
  /** Every break, inactive ones included, to name old records. */
  breaks: ActiveBreak[];
  status: RequestStatus;
  /** First failure while loading; the cards that did load still show their data. */
  error: ApiError | null;
}

/** Read-only summary of the logged-in user's day. Each source loads on its own. */
@Injectable()
export class HomeStore extends Store<HomeState> {
  readonly #api = inject(HomeApi);
  readonly #catalog = inject(CatalogApi);
  readonly #session = inject(SessionStore);
  readonly #clock = inject(Clock);

  readonly status = this.select((s) => s.status);
  readonly loading = this.select((s) => s.status === 'loading');
  readonly error = this.select((s) => s.error);

  readonly currentGoal = computed(() =>
    pickCurrentGoal(this.state().goals, todayInBogota(this.#clock.now())),
  );
  readonly nextReminder = computed(() =>
    pickNextReminder(
      this.state().reminders.filter((reminder) => reminder.active),
      this.state().daysByReminder,
      this.#clock.now(),
    ),
  );
  readonly today = computed(() =>
    todayTotals(this.state().history, todayInBogota(this.#clock.now())),
  );
  readonly recent = computed(() => {
    const names = new Map(this.state().breaks.map((item) => [item.id, item.name]));
    return recentActivity(this.state().history, names, this.#clock.now());
  });

  constructor() {
    super({
      goals: [],
      reminders: [],
      daysByReminder: {},
      history: [],
      breaks: [],
      status: 'idle',
      error: null,
    });
  }

  async load(): Promise<void> {
    const userId = this.#session.userId();
    if (userId === null) return;
    this.patch({ status: 'loading', error: null });

    const errors: ApiError[] = [];
    const attempt = async <T>(request: Promise<T>, fallback: T): Promise<T> => {
      try {
        return await request;
      } catch (error) {
        errors.push(toApiError(error));
        return fallback;
      }
    };

    const [goals, remindersAndDays, history, breaks] = await Promise.all([
      attempt(firstValueFrom(this.#api.goals(userId)), []),
      attempt(this.#loadReminders(userId), { reminders: [], daysByReminder: {} }),
      attempt(firstValueFrom(this.#api.history(userId)), []),
      attempt(firstValueFrom(this.#catalog.allBreaks()), []),
    ]);

    this.patch({
      goals,
      ...remindersAndDays,
      history,
      breaks,
      status: errors.length > 0 ? 'error' : 'success',
      error: errors[0] ?? null,
    });
  }

  async #loadReminders(
    userId: number,
  ): Promise<{ reminders: Reminder[]; daysByReminder: Record<number, ReminderDay[]> }> {
    const reminders = await firstValueFrom(this.#api.reminders(userId));
    const active = reminders.filter((reminder) => reminder.active);
    const days = await Promise.all(
      active.map((reminder) => firstValueFrom(this.#api.reminderDays(reminder.id))),
    );
    const daysByReminder: Record<number, ReminderDay[]> = {};
    active.forEach((reminder, index) => (daysByReminder[reminder.id] = days[index] ?? []));
    return { reminders, daysByReminder };
  }
}

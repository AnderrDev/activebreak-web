import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom, forkJoin, map, Observable, of, switchMap } from 'rxjs';
import type { ApiSuccess, Reminder, ReminderDay } from '@shared/models';

/** A reminder together with the weekdays it applies to. */
export interface ScheduledReminder {
  reminder: Reminder;
  days: ReminderDay[];
}

/**
 * HTTP only: the active reminders of a user with their days. It lives in `core` so the scheduler can
 * work in the whole app (not only on the reminders screen) without importing a feature.
 */
@Injectable({ providedIn: 'root' })
export class RemindersFeed {
  readonly #http = inject(HttpClient);

  /** `GET /reminders/user/:id` (active ones) + `GET /reminder-days/reminder/:id` for each. */
  load(userId: number): Promise<ScheduledReminder[]> {
    return firstValueFrom(this.#loadActive(userId));
  }

  #loadActive(userId: number): Observable<ScheduledReminder[]> {
    return this.#http.get<ApiSuccess<Reminder[]>>(`/reminders/user/${userId}`).pipe(
      map((response) => response.data.filter((reminder) => reminder.active)),
      switchMap((active) =>
        active.length === 0
          ? of([])
          : forkJoin(
              active.map((reminder) =>
                this.#http
                  .get<ApiSuccess<ReminderDay[]>>(`/reminder-days/reminder/${reminder.id}`)
                  .pipe(map((response) => ({ reminder, days: response.data }))),
              ),
            ),
      ),
    );
  }
}

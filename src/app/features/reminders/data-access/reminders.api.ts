import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';
import type {
  ApiSuccess,
  Reminder,
  ReminderCreateRequest,
  ReminderDay,
  ReminderDaysCreateRequest,
  ReminderUpdateRequest,
} from '@shared/models';
import { ownErrorState } from '@shared/utils/skip-error-toast';

/** HTTP only: `/reminders` and `/reminder-days`. Routes are relative; `apiUrlInterceptor` adds `/api`. */
@Injectable()
export class RemindersApi {
  readonly #http = inject(HttpClient);

  /** Every reminder of the user, inactive ones included (`id` ascending). */
  listByUser(userId: number): Observable<Reminder[]> {
    return this.#http
      .get<ApiSuccess<Reminder[]>>(`/reminders/user/${userId}`, { context: ownErrorState() })
      .pipe(map((response) => response.data));
  }

  create(body: ReminderCreateRequest): Observable<ApiSuccess<Reminder>> {
    return this.#http.post<ApiSuccess<Reminder>>('/reminders', body, { context: ownErrorState() });
  }

  /** Partial update: send only what changed. */
  update(id: number, body: ReminderUpdateRequest): Observable<ApiSuccess<Reminder>> {
    return this.#http.put<ApiSuccess<Reminder>>(`/reminders/${id}`, body, {
      context: ownErrorState(),
    });
  }

  /** Logical delete (the reminder stays with `active: false`). */
  deactivate(id: number): Observable<ApiSuccess<null>> {
    return this.#http.delete<ApiSuccess<null>>(`/reminders/${id}`, { context: ownErrorState() });
  }

  days(reminderId: number): Observable<ReminderDay[]> {
    return this.#http
      .get<ApiSuccess<ReminderDay[]>>(`/reminder-days/reminder/${reminderId}`, {
        context: ownErrorState(),
      })
      .pipe(map((response) => response.data));
  }

  /** Adds several weekdays in one request (409 if one already exists: none is created). */
  addDays(body: ReminderDaysCreateRequest): Observable<ApiSuccess<ReminderDay[]>> {
    return this.#http.post<ApiSuccess<ReminderDay[]>>('/reminder-days', body, {
      context: ownErrorState(),
    });
  }

  /** Physical delete of one day. */
  removeDay(dayId: number): Observable<ApiSuccess<null>> {
    return this.#http.delete<ApiSuccess<null>>(`/reminder-days/${dayId}`, {
      context: ownErrorState(),
    });
  }
}

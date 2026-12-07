import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';
import { ActivityRecord, ApiSuccess, Goal, Reminder, ReminderDay } from '@shared/models';
import { ownErrorState } from '@shared/utils/skip-error-toast';

/** HTTP only, read-only: everything the home summary needs about the logged-in user. */
@Injectable()
export class HomeApi {
  readonly #http = inject(HttpClient);

  goals(userId: number): Observable<Goal[]> {
    return this.#get<Goal[]>(`/goals/user/${userId}`);
  }

  reminders(userId: number): Observable<Reminder[]> {
    return this.#get<Reminder[]>(`/reminders/user/${userId}`);
  }

  reminderDays(reminderId: number): Observable<ReminderDay[]> {
    return this.#get<ReminderDay[]>(`/reminder-days/reminder/${reminderId}`);
  }

  history(userId: number): Observable<ActivityRecord[]> {
    return this.#get<ActivityRecord[]>(`/activity-history/user/${userId}`);
  }

  #get<T>(url: string): Observable<T> {
    return this.#http
      .get<ApiSuccess<T>>(url, { context: ownErrorState() })
      .pipe(map((response) => response.data));
  }
}

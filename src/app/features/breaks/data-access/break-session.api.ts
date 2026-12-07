import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';
import { ActivityRecord, ActivityRecordCreateRequest, ApiSuccess, Goal } from '@shared/models';
import { ownErrorState } from '@shared/utils/skip-error-toast';

/** HTTP only: registers a performed break in the activity history and reads the user's goals. */
@Injectable({ providedIn: 'root' })
export class BreakSessionApi {
  readonly #http = inject(HttpClient);

  register(body: ActivityRecordCreateRequest): Observable<ActivityRecord> {
    return this.#http
      .post<ApiSuccess<ActivityRecord>>('/activity-history', body, { context: ownErrorState() })
      .pipe(map((response) => response.data));
  }

  /** Goals of a user (the success screen shows the weekly progress). Failures are not toasted. */
  goals(userId: number): Observable<Goal[]> {
    return this.#http
      .get<ApiSuccess<Goal[]>>(`/goals/user/${userId}`, { context: ownErrorState() })
      .pipe(map((response) => response.data));
  }
}

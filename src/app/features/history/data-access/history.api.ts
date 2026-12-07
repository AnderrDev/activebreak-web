import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';
import { ActivityRecord, ApiSuccess } from '@shared/models';
import { ownErrorState } from '@shared/utils/skip-error-toast';

/** HTTP only: activity history of a user. Routes are relative; `apiUrlInterceptor` adds `/api`. */
@Injectable()
export class HistoryApi {
  readonly #http = inject(HttpClient);

  /** Whole history of a user (no filters, no pagination), newest first. */
  listByUser(userId: number): Observable<ActivityRecord[]> {
    return this.#http
      .get<ApiSuccess<ActivityRecord[]>>(`/activity-history/user/${userId}`, {
        context: ownErrorState(),
      })
      .pipe(map((response) => response.data));
  }

  /** Physical delete: the goals of the user are recalculated by the API. */
  remove(id: number): Observable<ApiSuccess<null>> {
    return this.#http.delete<ApiSuccess<null>>(`/activity-history/${id}`, {
      context: ownErrorState(),
    });
  }
}

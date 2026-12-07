import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';
import { ApiSuccess, Goal, GoalCreateRequest, GoalUpdateRequest } from '@shared/models';
import { ownErrorState } from '@shared/utils/skip-error-toast';

/** HTTP only: weekly goals of a user. Routes are relative; `apiUrlInterceptor` adds `/api`. */
@Injectable()
export class GoalsApi {
  readonly #http = inject(HttpClient);

  /** Goals of a user, newest first. Deleted goals (`active: false`) are included. */
  listByUser(userId: number): Observable<Goal[]> {
    return this.#http
      .get<ApiSuccess<Goal[]>>(`/goals/user/${userId}`, { context: ownErrorState() })
      .pipe(map((response) => response.data));
  }

  create(body: GoalCreateRequest): Observable<ApiSuccess<Goal>> {
    return this.#http.post<ApiSuccess<Goal>>('/goals', body, { context: ownErrorState() });
  }

  /** Partial update (at least one field). Only goals in progress can be changed (409 otherwise). */
  update(id: number, changes: GoalUpdateRequest): Observable<ApiSuccess<Goal>> {
    return this.#http.put<ApiSuccess<Goal>>(`/goals/${id}`, changes, { context: ownErrorState() });
  }

  /** Logical delete (`active: false`). */
  remove(id: number): Observable<ApiSuccess<null>> {
    return this.#http.delete<ApiSuccess<null>>(`/goals/${id}`, { context: ownErrorState() });
  }
}

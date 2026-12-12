import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';
import { ApiSuccess, User, UserUpdateRequest } from '@shared/models';
import { ownErrorState } from '@shared/utils/skip-error-toast';

/** HTTP only: a single user (owner or admin). Listing users is an admin feature. */
@Injectable({ providedIn: 'root' })
export class UsersApi {
  readonly #http = inject(HttpClient);

  /**
   * `ownError`: the caller renders the failure itself (profile page), so the generic 5xx toast
   * is skipped. The session bootstrap leaves it off: nothing else would tell the user.
   */
  get(id: number, ownError = false): Observable<User> {
    return this.#http
      .get<ApiSuccess<User>>(`/users/${id}`, ownError ? { context: ownErrorState() } : {})
      .pipe(map((response) => response.data));
  }

  /** Partial update: send only the fields that changed (at least one). */
  update(id: number, changes: UserUpdateRequest): Observable<User> {
    return this.#http
      .put<ApiSuccess<User>>(`/users/${id}`, changes, { context: ownErrorState() })
      .pipe(map((response) => response.data));
  }

  /** Logical delete: the user is deactivated (`active: false`). */
  delete(id: number): Observable<void> {
    return this.#http
      .delete<ApiSuccess<null>>(`/users/${id}`, { context: ownErrorState() })
      .pipe(map(() => undefined));
  }
}

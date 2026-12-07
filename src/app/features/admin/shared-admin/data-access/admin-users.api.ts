import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';
import { ApiSuccess, User } from '@shared/models';
import { ownErrorState } from '@shared/utils/skip-error-toast';

/** HTTP only: the admin-only listing of users. Updates go through `UsersApi` (`@core/auth`). */
@Injectable({ providedIn: 'root' })
export class AdminUsersApi {
  readonly #http = inject(HttpClient);

  /** Every user, inactive ones included. */
  list(): Observable<User[]> {
    return this.#http
      .get<ApiSuccess<User[]>>('/users', { context: ownErrorState() })
      .pipe(map((response) => response.data));
  }
}

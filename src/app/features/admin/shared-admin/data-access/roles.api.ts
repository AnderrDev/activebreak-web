import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';
import { ApiSuccess, Role, RoleCreateRequest, RoleUpdateRequest } from '@shared/models';
import { ownErrorState } from '@shared/utils/skip-error-toast';

/** HTTP only: roles (admin only). */
@Injectable({ providedIn: 'root' })
export class RolesApi {
  readonly #http = inject(HttpClient);

  /** Every role, inactive ones included. */
  list(): Observable<Role[]> {
    return this.#http
      .get<ApiSuccess<Role[]>>('/roles', { context: ownErrorState() })
      .pipe(map((response) => response.data));
  }

  create(body: RoleCreateRequest): Observable<Role> {
    return this.#http
      .post<ApiSuccess<Role>>('/roles', body, { context: ownErrorState() })
      .pipe(map((response) => response.data));
  }

  /** Partial update: send only the fields that changed (at least one). */
  update(id: number, changes: RoleUpdateRequest): Observable<Role> {
    return this.#http
      .put<ApiSuccess<Role>>(`/roles/${id}`, changes, { context: ownErrorState() })
      .pipe(map((response) => response.data));
  }

  /** Logical delete (`active: false`). */
  delete(id: number): Observable<void> {
    return this.#http
      .delete<ApiSuccess<null>>(`/roles/${id}`, { context: ownErrorState() })
      .pipe(map(() => undefined));
  }
}

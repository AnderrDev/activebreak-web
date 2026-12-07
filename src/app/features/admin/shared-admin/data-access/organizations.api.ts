import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';
import {
  ApiSuccess,
  Organization,
  OrganizationCreateRequest,
  OrganizationUpdateRequest,
} from '@shared/models';
import { ownErrorState } from '@shared/utils/skip-error-toast';

/** HTTP only: organizations (admin only). */
@Injectable({ providedIn: 'root' })
export class OrganizationsApi {
  readonly #http = inject(HttpClient);

  /** Every organization, inactive ones included. */
  list(): Observable<Organization[]> {
    return this.#http
      .get<ApiSuccess<Organization[]>>('/organizations', { context: ownErrorState() })
      .pipe(map((response) => response.data));
  }

  create(body: OrganizationCreateRequest): Observable<Organization> {
    return this.#http
      .post<ApiSuccess<Organization>>('/organizations', body, { context: ownErrorState() })
      .pipe(map((response) => response.data));
  }

  /** Partial update: send only the fields that changed (at least one). */
  update(id: number, changes: OrganizationUpdateRequest): Observable<Organization> {
    return this.#http
      .put<ApiSuccess<Organization>>(`/organizations/${id}`, changes, { context: ownErrorState() })
      .pipe(map((response) => response.data));
  }

  /** Logical delete (`active: false`). */
  delete(id: number): Observable<void> {
    return this.#http
      .delete<ApiSuccess<null>>(`/organizations/${id}`, { context: ownErrorState() })
      .pipe(map(() => undefined));
  }
}

import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import {
  ApiSuccess,
  BreakCategory,
  BreakCategoryCreateRequest,
  BreakCategoryUpdateRequest,
} from '@shared/models';
import { ownErrorState } from '@shared/utils/skip-error-toast';

/** HTTP only: admin writes on `/break-categories` (reads come from `CatalogApi`). */
@Injectable({ providedIn: 'root' })
export class CategoriesApi {
  readonly #http = inject(HttpClient);

  create(body: BreakCategoryCreateRequest): Observable<ApiSuccess<BreakCategory>> {
    return this.#http.post<ApiSuccess<BreakCategory>>('/break-categories', body, {
      context: ownErrorState(),
    });
  }

  update(id: number, body: BreakCategoryUpdateRequest): Observable<ApiSuccess<BreakCategory>> {
    return this.#http.put<ApiSuccess<BreakCategory>>(`/break-categories/${id}`, body, {
      context: ownErrorState(),
    });
  }

  /** Logical delete (`active = false`). */
  deactivate(id: number): Observable<ApiSuccess<null>> {
    return this.#http.delete<ApiSuccess<null>>(`/break-categories/${id}`, {
      context: ownErrorState(),
    });
  }
}

import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';
import { ActiveBreak, ApiSuccess, BreakCategory, CatalogFilters } from '../models';
import { ownErrorState } from '../utils/skip-error-toast';

/** HTTP only: catalog of breaks and categories. Routes are relative; `apiUrlInterceptor` adds `/api`. */
@Injectable({ providedIn: 'root' })
export class CatalogApi {
  readonly #http = inject(HttpClient);

  /** Active breaks (what the user sees). Only filters with a value are sent: `?intensity=` is a 400. */
  activeBreaks(filters: CatalogFilters = {}): Observable<ActiveBreak[]> {
    let params = new HttpParams();
    for (const [key, value] of Object.entries(filters)) {
      if (value !== undefined && value !== null && value !== '') {
        params = params.set(key, String(value));
      }
    }
    return this.#http
      .get<ApiSuccess<ActiveBreak[]>>('/active-breaks/active', { params, context: ownErrorState() })
      .pipe(map((response) => response.data));
  }

  /** Every break, inactive ones included (admin and history name lookup). */
  allBreaks(): Observable<ActiveBreak[]> {
    return this.#http
      .get<ApiSuccess<ActiveBreak[]>>('/active-breaks', { context: ownErrorState() })
      .pipe(map((response) => response.data));
  }

  breakById(id: number): Observable<ActiveBreak> {
    return this.#http
      .get<ApiSuccess<ActiveBreak>>(`/active-breaks/${id}`, { context: ownErrorState() })
      .pipe(map((response) => response.data));
  }

  /** Every category, inactive ones included. */
  categories(): Observable<BreakCategory[]> {
    return this.#http
      .get<ApiSuccess<BreakCategory[]>>('/break-categories', { context: ownErrorState() })
      .pipe(map((response) => response.data));
  }

  activeCategories(): Observable<BreakCategory[]> {
    return this.#http
      .get<ApiSuccess<BreakCategory[]>>('/break-categories/active', { context: ownErrorState() })
      .pipe(map((response) => response.data));
  }
}

import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';
import { ApiSuccess, BreakVideo } from '../models';
import { ownErrorState } from '../utils/skip-error-toast';

/** HTTP only: demo video of a break. */
@Injectable({ providedIn: 'root' })
export class BreakVideoApi {
  readonly #http = inject(HttpClient);

  /**
   * Video with a fresh signed URL (valid 1 h, compare `expiresAt`). Call it only when the user opens
   * the detail and `hasVideo` is true. 404 = no video, 503 = storage not configured.
   */
  get(breakId: number): Observable<BreakVideo> {
    return this.#http
      .get<ApiSuccess<BreakVideo>>(`/active-breaks/${breakId}/video`, { context: ownErrorState() })
      .pipe(map((response) => response.data));
  }
}

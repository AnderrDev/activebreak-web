import { HttpClient, HttpEvent } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import {
  ActiveBreak,
  ActiveBreakCreateRequest,
  ActiveBreakUpdateRequest,
  ApiSuccess,
  BreakVideo,
} from '@shared/models';
import { ownErrorState } from '@shared/utils/skip-error-toast';

/** HTTP only: admin writes on `/active-breaks` and on their video. Reads come from `CatalogApi`. */
@Injectable({ providedIn: 'root' })
export class BreaksAdminApi {
  readonly #http = inject(HttpClient);

  create(body: ActiveBreakCreateRequest): Observable<ApiSuccess<ActiveBreak>> {
    return this.#http.post<ApiSuccess<ActiveBreak>>('/active-breaks', body, {
      context: ownErrorState(),
    });
  }

  update(id: number, body: ActiveBreakUpdateRequest): Observable<ApiSuccess<ActiveBreak>> {
    return this.#http.put<ApiSuccess<ActiveBreak>>(`/active-breaks/${id}`, body, {
      context: ownErrorState(),
    });
  }

  /** Logical delete (`active = false`). */
  deactivate(id: number): Observable<ApiSuccess<null>> {
    return this.#http.delete<ApiSuccess<null>>(`/active-breaks/${id}`, {
      context: ownErrorState(),
    });
  }

  /**
   * Uploads or replaces the video: the file is the raw body (not multipart) with its own
   * `Content-Type`. Emits upload progress events; the last one is the response.
   */
  uploadVideo(breakId: number, file: File): Observable<HttpEvent<ApiSuccess<BreakVideo>>> {
    return this.#http.put<ApiSuccess<BreakVideo>>(`/active-breaks/${breakId}/video`, file, {
      headers: { 'Content-Type': file.type },
      reportProgress: true,
      observe: 'events',
      context: ownErrorState(),
    });
  }

  /** Retires the active video (the break stays in the catalog with `hasVideo: false`). */
  retireVideo(breakId: number): Observable<ApiSuccess<null>> {
    return this.#http.delete<ApiSuccess<null>>(`/active-breaks/${breakId}/video`, {
      context: ownErrorState(),
    });
  }
}

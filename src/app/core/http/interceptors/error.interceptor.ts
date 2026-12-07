import { HttpErrorResponse, HttpInterceptorFn, HttpResponse } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, tap, throwError } from 'rxjs';
import { ToastService } from '../../feedback/toast.service';
import { SKIP_ERROR_TOAST } from '@shared/utils/skip-error-toast';
import { toApiError } from '../api-error';
import { NetworkStatus } from '../network-status';
import { isPublicRoute } from '../public-routes';
import { UNAUTHORIZED_HANDLER } from '../unauthorized-handler';

const SERVER_TOAST = 'Algo salió mal. Inténtalo de nuevo en unos segundos.';

/**
 * Turns every failure into an `ApiError { status, message, errors }` and applies the global part
 * of the status table (architecture §15.2):
 * - 401 on a protected route → UNAUTHORIZED_HANDLER (SessionStore.expire()).
 * - 0 → NetworkStatus goes offline (banner «Sin conexión»).
 * - 5xx (except 503, which only the video screen handles) → generic toast.
 * The toast is skipped when the request sets `SKIP_ERROR_TOAST` (the screen shows the failure itself).
 * 403, 404, 409, 429 and the rest are left to the screen. The decision is by status code, never by text.
 */
export const errorInterceptor: HttpInterceptorFn = (req, next) => {
  const toasts = inject(ToastService);
  const network = inject(NetworkStatus);
  const onUnauthorized = inject(UNAUTHORIZED_HANDLER);

  return next(req).pipe(
    tap((event) => {
      if (event instanceof HttpResponse) network.markOnline();
    }),
    catchError((error: unknown) => {
      const apiError = toApiError(error);
      if (error instanceof HttpErrorResponse) {
        if (apiError.status === 0) {
          network.markOffline();
        } else {
          network.markOnline();
          if (apiError.status === 401 && !isPublicRoute(req.method, req.url)) {
            onUnauthorized(apiError, req.url);
          } else if (
            apiError.status >= 500 &&
            apiError.status !== 503 &&
            !req.context.get(SKIP_ERROR_TOAST)
          ) {
            toasts.error(SERVER_TOAST);
          }
        }
      }
      return throwError(() => apiError);
    }),
  );
};

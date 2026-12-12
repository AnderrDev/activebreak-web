import { ErrorHandler, Injectable, isDevMode } from '@angular/core';
import { isApiError } from '@shared/models/api-error';

/**
 * Logs unhandled errors. `ApiError`s were already reported to the user by the interceptor or the
 * store, so outside development they are not logged again. A monitoring service can plug in here.
 */
@Injectable()
export class GlobalErrorHandler implements ErrorHandler {
  handleError(error: unknown): void {
    if (isApiError(error) && !isDevMode()) return;
    console.error(error);
  }
}

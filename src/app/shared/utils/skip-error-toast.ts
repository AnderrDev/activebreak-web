import { HttpContext, HttpContextToken } from '@angular/common/http';

/**
 * When `true`, `errorInterceptor` does not show the generic 5xx toast: the caller renders the
 * failure itself (an `ab-api-alert`, an error state with «Reintentar» or its own toast).
 * It lives in `shared` because both `core` and the `shared` data-access need it.
 */
export const SKIP_ERROR_TOAST = new HttpContextToken<boolean>(() => false);

/** Request `context` for calls whose screen already shows the failure. */
export function ownErrorState(): HttpContext {
  return new HttpContext().set(SKIP_ERROR_TOAST, true);
}

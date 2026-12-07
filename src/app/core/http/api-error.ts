import { HttpErrorResponse } from '@angular/common/http';
import { ApiError, GENERIC_ERROR_MESSAGE, isApiError } from '@shared/models/api-error';

export type { ApiError } from '@shared/models/api-error';

export const OFFLINE_MESSAGE = 'No se pudo conectar con el servidor. Revisa tu conexión.';
export const SERVER_ERROR_MESSAGE = 'Ocurrió un error en el servidor. Inténtalo más tarde.';

/** True when `body` has the `{ success: false, message, errors }` shape of the API. */
function isApiFailureBody(body: unknown): body is { message: string; errors?: unknown } {
  if (typeof body !== 'object' || body === null) return false;
  const candidate = body as Record<string, unknown>;
  return candidate['success'] === false && typeof candidate['message'] === 'string';
}

/**
 * Normalizes anything thrown by the HTTP layer into an `ApiError`.
 * - Body in API format → its `message` and `errors`.
 * - Status 0 → «sin conexión» message. Also a 504 without an API body: when the network is down
 *   the Angular service worker answers `504 Gateway Timeout` instead of failing the request.
 * - Any other body → generic Spanish message (server one for 5xx).
 */
export function toApiError(error: unknown): ApiError {
  if (isApiError(error)) return error;

  if (error instanceof HttpErrorResponse) {
    if (error.status === 0 || (error.status === 504 && !isApiFailureBody(error.error))) {
      return { status: 0, message: OFFLINE_MESSAGE, errors: [] };
    }
    if (isApiFailureBody(error.error)) {
      const errors = Array.isArray(error.error.errors)
        ? error.error.errors.filter((item): item is string => typeof item === 'string')
        : [];
      return { status: error.status, message: error.error.message, errors };
    }
    return {
      status: error.status,
      message: error.status >= 500 ? SERVER_ERROR_MESSAGE : GENERIC_ERROR_MESSAGE,
      errors: [],
    };
  }

  return { status: 500, message: GENERIC_ERROR_MESSAGE, errors: [] };
}

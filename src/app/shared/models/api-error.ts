/**
 * Error already normalized for the UI. Do not confuse it with `ApiFailure`, which is the raw
 * `{ success: false, message, errors }` body sent by the API.
 */
export interface ApiError {
  /** HTTP status; 0 means the server could not be reached. */
  status: number;
  /** `message` from the API, or a generic Spanish text when the body is not in the API format. */
  message: string;
  /** `errors[]` from the API (one phrase per invalid field). Empty for business-rule errors. */
  errors: string[];
}

/** Type guard for values already normalized by the error interceptor. */
export function isApiError(value: unknown): value is ApiError {
  if (typeof value !== 'object' || value === null) return false;
  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate['status'] === 'number' &&
    typeof candidate['message'] === 'string' &&
    Array.isArray(candidate['errors'])
  );
}

/** Messages to show: the list when `errors` has items, otherwise `message` (guide §4 rule). */
export function apiErrorMessages(error: ApiError): string[] {
  return error.errors.length > 0 ? error.errors : [error.message];
}

export const GENERIC_ERROR_MESSAGE = 'Ocurrió un error inesperado. Inténtalo de nuevo.';

/** Returns `error` when it is already an `ApiError`, otherwise a generic one (status 500). */
export function asApiError(error: unknown): ApiError {
  return isApiError(error) ? error : { status: 500, message: GENERIC_ERROR_MESSAGE, errors: [] };
}
